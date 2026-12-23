// Puppeteer layout & scroll verification across required screen sizes, themes, and pages.
// Fails with non-zero exit code if:
// 1. Body or document horizontally overflows (bodyHOverflow).
// 2. Visible elements overflow the viewport horizontally without an ancestor clip.
// 3. Nested scroll containers scroll in the same direction as the page / ancestor.
// 4. The room page scrolls as a whole (instead of individual panes).
// 5. A jump inside a page (sub-nav, #hash link) scrolls the window, body or app root, or moves the bar off the top.
// 6. A scroller scrolls past its own content into blank space.
// 7. A page is hidden or does not paint frames while it is checked.
// PORT sets the port; when it is unset the script picks a free port from 4750 to 4799 (not 4780).
// LAYOUT_WORKERS sets how many browsers load pages at the same time in the sweep (default 4). The follow-up checks
// run in one more browser at the same time. The results print in a fixed order, whatever the number of workers.

import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launchChrome, requireChrome } from "../lib/chrome.mjs";
import { pickFreePort } from "../lib/freePort.mjs";
import { copyStudyKit } from "../lib/tempStudy.mjs";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = process.env.PORT ? Number(process.env.PORT) : await pickFreePort();
const BASE = `http://127.0.0.1:${PORT}`;
const WORKERS = Math.max(1, Number.parseInt(process.env.LAYOUT_WORKERS ?? "4", 10) || 4);
requireChrome();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
];

const THEMES = ["light", "dark"];

// Runs inside the page. Returns the list of layout errors.
function checkLayout(isRoomTarget) {
  const doc = document.documentElement;
  const body = document.body;
  const root = document.querySelector("#root");
  const errors = [];

  // 1. Horizontal overflow of body or document
  const hOverflow = doc.scrollWidth > window.innerWidth || body.scrollWidth > window.innerWidth;
  if (hOverflow) {
    errors.push(`Horizontal overflow: doc.scrollWidth=${doc.scrollWidth}, body.scrollWidth=${body.scrollWidth}, innerWidth=${window.innerWidth}`);
  }

  // 2. Room page must never scroll as a whole; only panes scroll
  if (isRoomTarget) {
    if (doc.scrollHeight > window.innerHeight) {
      errors.push(`Room page doc scrolls: doc.scrollHeight=${doc.scrollHeight} > innerHeight=${window.innerHeight}`);
    }
    if (body.scrollHeight > window.innerHeight) {
      errors.push(`Room page body scrolls: body.scrollHeight=${body.scrollHeight} > innerHeight=${window.innerHeight}`);
    }
    if (root && root.scrollHeight > root.clientHeight) {
      errors.push(`Room page #root scrolls: root.scrollHeight=${root.scrollHeight} > clientHeight=${root.clientHeight}`);
    }
    const roomView = document.querySelector("main")?.closest(".flex.h-full");
    if (roomView && roomView.scrollHeight > roomView.clientHeight + 1) {
      errors.push(`Room view root scrolls as a whole: scrollHeight=${roomView.scrollHeight} > clientHeight=${roomView.clientHeight}`);
    }
  }

  // 3. Nested scroll containers scrolling in same direction
  const allEls = Array.from(document.querySelectorAll("*"));
  const vScrollers = [];
  for (const el of allEls) {
    if (el.closest("[inert]") || el.closest(".pane-hidden") || el.classList.contains("sr-only")) continue;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") continue;

    const hasVScroll = (style.overflowY === "auto" || style.overflowY === "scroll") && el.scrollHeight > el.clientHeight + 1;
    if (hasVScroll) {
      vScrollers.push({ el, tag: el.tagName, cls: el.className, scrollH: el.scrollHeight, clientH: el.clientHeight });
    }
  }

  // Check if any v-scroller has an ancestor that also has active v-scroll. A block marked data-nested-scroll
  // (the debrief's coach chat on a phone) scrolls inside a scrolling page on purpose.
  for (const sc of vScrollers) {
    if (sc.el.closest("[data-nested-scroll]")) continue;
    let parent = sc.el.parentElement;
    while (parent) {
      const pStyle = window.getComputedStyle(parent);
      if ((pStyle.overflowY === "auto" || pStyle.overflowY === "scroll") && parent.scrollHeight > parent.clientHeight + 1) {
        errors.push(`Nested vertical scroll container: <${sc.tag} class="${sc.cls}"> inside <${parent.tagName} class="${parent.className}">`);
        break;
      }
      parent = parent.parentElement;
    }
  }

  // 4. A scroller must not scroll past its own content. An absolutely positioned descendant whose containing
  // block lies outside an inner scroller (screen-reader text is the usual one) can stretch an outer scroller
  // into blank space, which nothing else here would notice.
  for (const sc of vScrollers) {
    const el = sc.el;
    const top = el.getBoundingClientRect().top + el.clientTop - el.scrollTop;
    let contentBottom = 0;
    for (const child of el.children) {
      const cs = window.getComputedStyle(child);
      if (cs.position === "absolute" || cs.position === "fixed" || cs.display === "none") continue;
      contentBottom = Math.max(contentBottom, child.getBoundingClientRect().bottom - top + parseFloat(cs.marginBottom || "0"));
    }
    const extra = el.scrollHeight - (contentBottom + parseFloat(window.getComputedStyle(el).paddingBottom || "0"));
    if (extra > 4) {
      errors.push(`Scroller scrolls ${Math.round(extra)}px past its content: <${el.tagName} class="${el.className}">`);
    }
  }

  // 5. Elements overflowing the viewport
  function isClipped(el) {
    let p = el.parentElement;
    while (p && p !== body && p !== doc) {
      const st = window.getComputedStyle(p);
      const clips =
        st.overflow === "hidden" ||
        st.overflowX === "hidden" ||
        st.overflow === "clip" ||
        st.overflowX === "clip" ||
        st.overflow === "auto" ||
        st.overflowX === "auto" ||
        st.overflow === "scroll" ||
        st.overflowX === "scroll";
      if (clips) {
        const pr = p.getBoundingClientRect();
        if (pr.right <= window.innerWidth + 1) return true;
      }
      p = p.parentElement;
    }
    return false;
  }

  for (const el of allEls) {
    if (el.closest("[inert]") || el.closest(".pane-hidden") || el.classList.contains("sr-only")) continue;
    const st = window.getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden") continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.right > window.innerWidth + 1) {
      if (!isClipped(el)) {
        errors.push(`Element overflows viewport horizontally: <${el.tagName} class="${el.className}"> right=${r.right} > innerWidth=${window.innerWidth}`);
      }
    }
  }

  return errors;
}

// A tab that is not in front reports "hidden" and stalls requestAnimationFrame, so every check on it would run against
// a frozen layout and could pass without proof. Each worker therefore has its own browser. This check fails the load
// if a page is hidden or paints no frame anyway.
const FRAME_TIMEOUT_MS = 2000;
const livenessError = (page) =>
  page.evaluate(async (limit) => {
    const painted = await Promise.race([
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
      new Promise((r) => setTimeout(() => r(false), limit)),
    ]);
    if (document.visibilityState !== "visible") return `page is ${document.visibilityState}, not visible`;
    if (!painted) return "requestAnimationFrame did not run";
    return "";
  }, FRAME_TIMEOUT_MS);

// Collects the lines of one unit of work, so that the output can print in a fixed order.
function newReport() {
  return {
    lines: [],
    failures: 0,
    log(text) {
      this.lines.push({ stream: "log", text });
    },
    error(text) {
      this.lines.push({ stream: "error", text });
    },
    fail(message) {
      this.failures += 1;
      this.error(`FAIL: ${message}`);
    },
  };
}
const printReport = (report) => {
  for (const { stream, text } of report.lines) console[stream](text);
};

const work = await mkdtemp(join(tmpdir(), "ir-layout-check-"));
const study = join(work, "data", "study");
await mkdir(join(study, "lld"), { recursive: true });
await copyStudyKit(study);

const server = spawn(join(APP, "node_modules", ".bin", "tsx"), ["src/server/index.ts"], {
  cwd: APP,
  env: { ...process.env, PORT: String(PORT), DATA_DIR: join(work, "data"), SPARMATE_FAKE_AGENT: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});

let serverLog = "";
server.stdout.on("data", (d) => (serverLog += d));
server.stderr.on("data", (d) => (serverLog += d));
for (let i = 0; i < 60 && !serverLog.includes("running at"); i++) await sleep(200);

if (!serverLog.includes("running at")) {
  console.error("Server failed to start:", serverLog);
  server.kill();
  await rm(work, { recursive: true, force: true });
  process.exit(1);
}

const browsers = [];
const launchBrowser = async () => {
  const browser = await launchChrome();
  browsers.push(browser);
  return browser;
};

let totalFailures = 0;

try {
  const [followUpBrowser, ...sweepBrowsers] = await Promise.all(Array.from({ length: WORKERS + 1 }, launchBrowser));
  const followUpPage = await followUpBrowser.newPage();
  const sweepPages = await Promise.all(sweepBrowsers.map((browser) => browser.newPage()));

  // Create a real session on the server for the real round test
  await followUpPage.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const token = await followUpPage.evaluate(async () => (await (await fetch("/api/bootstrap")).json()).csrfToken);
  const realSessionRes = await followUpPage.evaluate(
    async (t) =>
      (
        await (
          await fetch("/api/sessions", {
            method: "POST",
            headers: { "content-type": "application/json", "x-csrf-token": t },
            body: JSON.stringify({ problemId: "c2-url-shortener", mode: "interview" }),
          })
        ).json()
      ).sessionId,
    token,
  );

  const TARGET_PAGES = [
    { name: "today (with unfinished)", url: (theme) => `/?fixture=home&theme=${theme}` },
    { name: "today (without unfinished)", url: (theme) => `/?fixture=home&unfinished=0&theme=${theme}` },
    { name: "library", url: (theme) => `/?fixture=library&theme=${theme}` },
    { name: "library (new question)", url: (theme) => `/?fixture=library-new&theme=${theme}` },
    { name: "progress", url: (theme) => `/?fixture=progress&theme=${theme}` },
    { name: "history", url: (theme) => `/?fixture=history&theme=${theme}` },
    { name: "settings", url: (theme) => `/?fixture=settings&theme=${theme}` },
    { name: "gym", url: (theme) => `/?fixture=gym&theme=${theme}` },
    { name: "dsa", url: (theme) => `/?fixture=dsa&theme=${theme}` },
    { name: "drill dialogue", url: (theme) => `/?fixture=drill-dialogue&theme=${theme}` },
    { name: "room-hld", url: (theme) => `/?fixture=room-hld&theme=${theme}` },
    { name: "room-lld", url: (theme) => `/?fixture=room-lld&theme=${theme}` },
    { name: "debrief-hld", url: (theme) => `/?fixture=debrief-hld&theme=${theme}` },
    { name: "debrief-hld (coach full screen)", url: (theme) => `/?fixture=debrief-hld&focus=coach&theme=${theme}` },
    { name: "debrief-hld (coach tab)", url: (theme) => `/?fixture=debrief-hld&side=coach&theme=${theme}` },
    { name: "debrief-lld", url: (theme) => `/?fixture=debrief-lld&theme=${theme}` },
    // The session is live state on the server, so its loads run one after another on one page.
    { name: "real fake-model round", url: (theme) => `/session/${realSessionRes}?theme=${theme}`, serial: true },
    { name: "usage", url: (theme) => `/usage?theme=${theme}` },
  ];

  const loads = [];
  const units = [];
  for (const target of TARGET_PAGES) {
    const unit = [];
    for (const theme of THEMES) {
      for (const vp of VIEWPORTS) {
        unit.push(loads.length);
        loads.push({ target, theme, vp });
      }
    }
    if (target.serial) units.push(unit);
    else for (const index of unit) units.push([index]);
  }
  // The long unit starts first, so that it does not end up alone at the end of the sweep.
  const queue = units.toSorted((a, b) => b.length - a.length);

  const runLoad = async (page, { target, theme, vp }) => {
    await page.setViewport(vp);
    const url = `${BASE}${target.url(theme)}`;
    await page.goto(url, { waitUntil: "networkidle0" });
    await sleep(350);

    const dead = await livenessError(page);
    const checkResult = await page.evaluate(checkLayout, target.name.includes("room") || target.name.includes("round"));
    if (dead) checkResult.unshift(dead);

    const report = newReport();
    if (checkResult.length > 0) {
      report.failures += checkResult.length;
      report.error(`FAIL: ${target.name} [${theme}] @ ${vp.width}x${vp.height}:`);
      for (const err of checkResult) report.error(`  - ${err}`);
    } else {
      report.log(`PASS: ${target.name} [${theme}] @ ${vp.width}x${vp.height}`);
    }
    return report;
  };

  // The results print in the order of the loads, as soon as every earlier load is done.
  const reports = new Array(loads.length);
  let nextToPrint = 0;
  const printReady = () => {
    while (reports[nextToPrint]) {
      printReport(reports[nextToPrint]);
      totalFailures += reports[nextToPrint].failures;
      nextToPrint += 1;
    }
  };

  let aborted = false;
  const runWorker = async (page) => {
    try {
      while (!aborted) {
        const unit = queue.shift();
        if (!unit) return;
        for (const index of unit) {
          reports[index] = await runLoad(page, loads[index]);
          printReady();
        }
      }
    } catch (error) {
      aborted = true;
      throw error;
    }
  };

  // The checks after the sweep depend on the order of their steps, so they run one after another on one page.
  const runFollowUps = async (page) => {
    const out = newReport();
    const open = async (url) => {
      await page.goto(url, { waitUntil: "networkidle0" });
      const dead = await livenessError(page);
      if (dead) out.fail(`${url}: ${dead}`);
    };

    // A jump to a section must scroll only the page's own scroller. A short last section cannot reach the top, and
    // `scrollIntoView` then moves the app frame instead, which pushes the bar out of the window.
    const frameOffsets = () =>
      page.evaluate(() => ({
        window: document.scrollingElement?.scrollTop ?? 0,
        body: document.body.scrollTop,
        root: document.querySelector("#root")?.scrollTop ?? 0,
        headerTop: document.querySelector("header")?.getBoundingClientRect().top ?? 0,
      }));
    const checkFrame = async (label) => {
      const o = await frameOffsets();
      if (o.window !== 0 || o.body !== 0 || o.root !== 0 || o.headerTop !== 0) {
        out.fail(`${label}: window=${o.window} body=${o.body} root=${o.root} headerTop=${o.headerTop}`);
      } else {
        out.log(`PASS: ${label}`);
      }
    };
    // The 390 run is a smoke check: on a phone the last section can reach the top, so the old bug does not show there.
    // The 1280 run also makes a raw `scrollIntoView` call that skips the helper, which proves the frame itself cannot scroll.
    for (const vp of [VIEWPORTS[0], { width: 390, height: 844 }]) {
      await page.setViewport(vp);
      const at = `@ ${vp.width}x${vp.height}`;
      await open(`${BASE}/?fixture=progress&theme=dark`);
      await sleep(350);
      for (const label of ["This week", "Skills", "History"]) {
        await page.evaluate((l) => [...document.querySelectorAll(".progress-subnav a")].find((a) => a.textContent === l)?.click(), label);
        await sleep(1200);
        await checkFrame(`progress sub-nav "${label}" ${at}`);
      }
      const current = await page.evaluate(() => document.querySelector('.progress-subnav a[aria-current="true"]')?.textContent);
      if (current !== "History") {
        out.fail(`progress ${at}: "${current}" is current after a click on "History"`);
      }
      if (vp.width === VIEWPORTS[0].width) {
        await page.evaluate(() => document.getElementById("history")?.scrollIntoView());
        await sleep(300);
        await checkFrame(`progress raw scrollIntoView on #history ${at}`);
      }
      await open(`${BASE}/?fixture=progress&theme=dark#history`);
      await sleep(800);
      await checkFrame(`progress#history ${at}`);
      await open(`${BASE}/?fixture=settings&theme=dark#folder`);
      await sleep(1200);
      await checkFrame(`settings#folder ${at}`);
    }

    // On a phone the board or code shows above a chat strip, and the "chat" option of the Room view gives the chat the screen.
    const logHeightNow = () => page.evaluate(() => document.querySelector('[role="log"]')?.getBoundingClientRect().height ?? 0);
    for (const name of ["room-hld", "room-lld"]) {
      await page.setViewport({ width: 390, height: 844 });
      await open(`${BASE}/?fixture=${name}&theme=dark`);
      await sleep(350);
      const stripHeight = await logHeightNow();
      if (stripHeight < 80) {
        out.fail(`${name} @ 390x844: the chat strip under the work area is ${Math.round(stripHeight)}px tall, under 80px`);
      } else {
        out.log(`PASS: ${name} @ 390x844: chat strip ${Math.round(stripHeight)}px tall`);
      }
      await page.evaluate(() => [...document.querySelectorAll('[role="radio"]')].find((el) => /chat$/.test(el.textContent ?? ""))?.click());
      await sleep(350);
      const logHeight = await logHeightNow();
      if (logHeight < 120) {
        out.fail(`${name} @ 390x844: the message list is ${Math.round(logHeight)}px tall, under 120px`);
      } else {
        out.log(`PASS: ${name} @ 390x844: message list ${Math.round(logHeight)}px tall`);
      }
    }

    // The symptoms the phone and tablet widths showed: a header box over a tab, a clipped week, one-letter plan cells, cut skill names.
    const fail = (message) => out.fail(message);
    // The skip link is screen-reader text until it takes focus; then its own top and left place it, not the pin that
    // keeps hidden text inside its box.
    await page.setViewport({ width: 1280, height: 800 });
    await open(`${BASE}/?theme=dark`);
    await sleep(350);
    const skip = await page.evaluate(() => {
      const a = [...document.querySelectorAll("a")].find((el) => /Skip to main content/.test(el.textContent ?? ""));
      if (!a) return null;
      a.focus();
      const r = a.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width };
    });
    if (!skip || skip.left !== 12 || skip.top !== 12 || skip.width < 40) fail(`skip link on focus sits at ${JSON.stringify(skip)}, not 12px in`);
    else out.log("PASS: the skip link shows 12px in from the corner on focus");

    for (const width of [640, 768, 1024]) {
      await page.setViewport({ width, height: 900 });
      await open(`${BASE}/?fixture=home&theme=dark`);
      await sleep(350);
      const overlap = await page.evaluate(() => {
        const jump = [...document.querySelectorAll("header button")].find((b) => /Jump to/.test(b.textContent ?? ""))?.getBoundingClientRect();
        if (!jump) return "no Jump box";
        for (const a of document.querySelectorAll('header nav[aria-label="Main"] a')) {
          const r = a.getBoundingClientRect();
          if (r.right > jump.left && r.left < jump.right) return `"${a.textContent}" runs under the Jump box`;
        }
        return "";
      });
      if (overlap) fail(`header @ ${width}px: ${overlap}`);
      else out.log(`PASS: header tabs clear of the Jump box @ ${width}px`);
    }

    await page.setViewport({ width: 390, height: 844 });
    await open(`${BASE}/?fixture=home&theme=dark`);
    await sleep(350);
    const week = await page.evaluate(() =>
      [...document.querySelectorAll('ol[aria-label="This week\'s plan"] > li')].map((li) => {
        const r = li.getBoundingClientRect();
        return { left: r.left, right: r.right };
      }),
    );
    if (week.length !== 7 || week.some((c) => c.left < 0 || c.right > 390)) fail(`today @ 390px: the week strip shows ${week.length} cells and some leave the screen`);
    else out.log("PASS: today @ 390px: the whole week fits the screen");

    await open(`${BASE}/?fixture=settings&theme=dark`);
    await sleep(350);
    const planWidths = await page.evaluate(() =>
      [...([...document.querySelectorAll("span")].find((el) => el.textContent === "Mon")?.parentElement?.parentElement?.children ?? [])].map(
        (el) => el.getBoundingClientRect().width,
      ),
    );
    if (planWidths.length !== 7 || planWidths.some((w) => w < 90))
      fail(`settings @ 390px: the weekly plan has ${planWidths.length} cells, ${planWidths.map(Math.round).join(", ")}px wide, under 90px`);
    else out.log("PASS: settings @ 390px: the weekly plan is readable");

    for (const width of [390, 768, 1024]) {
      await page.setViewport({ width, height: 900 });
      await open(`${BASE}/?fixture=debrief-hld&theme=dark`);
      await sleep(500);
      const cut = await page.evaluate(() =>
        [...document.querySelectorAll('[role="group"][aria-label="Scores by dimension"] button > span:first-child')]
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.textContent),
      );
      if (cut.length > 0) fail(`debrief @ ${width}px: skill names are cut: ${cut.join(", ")}`);
      else out.log(`PASS: debrief @ ${width}px: skill names are whole`);
    }

    // The result, the card, the gaps and every step row of an interview debrief fit one laptop screen.
    await page.setViewport({ width: 1280, height: 930 });
    await open(`${BASE}/?fixture=debrief-hld&theme=dark`);
    await sleep(800);
    const below = await page.evaluate(() => {
      const bottom = document.querySelector("main").getBoundingClientRect().bottom;
      const parts = [...document.querySelectorAll("#verdict, #gaps li, #steps li, main .wash")];
      return { count: parts.length, cut: parts.filter((el) => el.getBoundingClientRect().bottom > bottom + 1).map((el) => el.id || el.textContent?.slice(0, 40)) };
    });
    if (below.count < 9 || below.cut.length > 0) fail(`debrief @ 1280x930: ${below.count} parts, below the fold: ${below.cut.join(", ")}`);
    else out.log("PASS: debrief @ 1280x930: result, card, gaps and steps show without scrolling");

    // The chat stays mounted behind the scores, so a switch there and back keeps the draft and the place in the chat.
    const press = (id) => page.evaluate((i) => document.getElementById(i).click(), id);
    const chatState = () =>
      page.evaluate(() => ({ draft: document.querySelector('section[aria-label="Coach"] textarea').value, top: document.querySelector('[role="log"]').scrollTop }));
    await press("side-coach-tab");
    await sleep(350);
    await page.type('section[aria-label="Coach"] textarea', "half a thought");
    await page.evaluate(() => {
      const log = document.querySelector('[role="log"]');
      log.dispatchEvent(new WheelEvent("wheel", { deltaY: -200, bubbles: true }));
      log.scrollTop = 40;
    });
    await sleep(200);
    const before = await chatState();
    await press("side-scores-tab");
    await sleep(350);
    await press("side-coach-tab");
    await sleep(350);
    const after = await chatState();
    if (before.top === 0 || after.draft !== before.draft || after.top !== before.top)
      fail(`debrief: Scores and back changed the chat from ${JSON.stringify(before)} to ${JSON.stringify(after)}`);
    else out.log("PASS: debrief: the chat keeps its draft and place across the tabs");

    // Every row, opened, stays inside its column. A wide table scrolls inside its own box.
    for (const fixture of ["debrief-hld", "debrief-lld"]) {
      for (const width of [390, 768, 1024, 1280]) {
        await page.setViewport({ width, height: 900 });
        await open(`${BASE}/?fixture=${fixture}&theme=dark`);
        await sleep(500);
        const outside = await page.evaluate(async () => {
          const rows = [...document.querySelectorAll('main button[aria-expanded="false"], [aria-label="Scores by dimension"] button[aria-expanded="false"]')].filter(
            (el) => !el.hasAttribute("aria-haspopup"),
          );
          for (const row of rows) row.click();
          await new Promise((r) => setTimeout(r, 400));
          const bad = [];
          for (const column of [document.querySelector("main"), document.querySelector('[aria-label="Scores by dimension"]')]) {
            const edge = column.getBoundingClientRect().right;
            for (const el of column.querySelectorAll("*")) {
              if (el.closest(".overflow-x-auto, .sr-only, .step-thumb")) continue;
              const r = el.getBoundingClientRect();
              if (r.width > 0 && r.right > edge + 1) bad.push(`<${el.tagName} class="${el.getAttribute("class")}">`);
            }
          }
          return { rows: rows.length, bad: bad.slice(0, 3) };
        });
        if (outside.rows < 5 || outside.bad.length > 0) fail(`${fixture} @ ${width}px: ${outside.rows} rows opened, outside the column: ${outside.bad.join(", ")}`);
        else out.log(`PASS: ${fixture} @ ${width}px: ${outside.rows} opened rows stay inside the column`);
      }
    }
    return out;
  };

  const followUps = runFollowUps(followUpPage);
  // A failed sweep must not leave the follow-up run behind with an unhandled rejection.
  followUps.catch(() => {});
  await Promise.all(sweepPages.map(runWorker));
  printReady();
  const followUpReport = await followUps;
  printReport(followUpReport);
  totalFailures += followUpReport.failures;
} finally {
  await Promise.allSettled(browsers.map((browser) => browser.close()));
  server.kill();
  await rm(work, { recursive: true, force: true });
}

if (totalFailures > 0) {
  console.error(`Layout check failed with ${totalFailures} error(s).`);
  process.exit(1);
} else {
  console.log("All layout and scroll checks passed successfully.");
  process.exit(0);
}
