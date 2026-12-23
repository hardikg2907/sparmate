import { useEffect, useMemo, useState, type ReactNode } from "react";
import { topicFocus, type DsaResponse, type DsaSolve } from "../../shared/dsa";
import { WEEKDAYS, planIndex, weekStart } from "../../shared/week";
import { ExternalIcon } from "../components/icons";
import { SidePanel } from "../components/SidePanel";
import { StandingPill } from "../components/StandingPill";
import { InfoTip } from "../components/study";
import { Button, Card, SectionTitle, Skeleton, cn } from "../components/ui";
import { dayMonth, shortDay, weekday } from "../lib/dates";
import { failureText, waitText } from "../lib/dsaText";
import { useNow } from "../lib/useNow";
import type { DsaData } from "../lib/useDsa";
import { Link } from "../router";
import type { PageContext } from "./context";
import { PaneHeading } from "./Library";

const LEETCODE_URL = "https://leetcode.com/problemset/";
/** The most untouched topics named before the line says how many more there are. */
const SHOWN_UNTOUCHED = 8;
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

/** Whole seconds until `iso`, counted down each second. A fixed `now` stops the clock, for fixtures. */
function useSecondsUntil(iso: string | null, fixed?: Date): number {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (!iso || fixed) return;
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [iso, fixed]);
  if (!iso) return 0;
  return Math.max(0, Math.ceil((Date.parse(iso) - (fixed ? fixed.getTime() : tick)) / 1000));
}

/** "Read again" that waits out the server's minimum gap and says how long is left. */
function ReadAgain({
  res,
  data,
  now,
  size = "sm",
  variant = "ghost",
}: {
  res: DsaResponse | null;
  data: DsaData;
  now?: Date;
  size?: "sm" | "lg";
  variant?: "ghost" | "secondary";
}) {
  const seconds = useSecondsUntil(res?.nextReadAt ?? null, now);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button variant={variant} size={size} className={size === "sm" ? "max-sm:h-10" : undefined} busy={data.refreshing} disabled={seconds > 0} onClick={data.refresh}>
        Read again
      </Button>
      {seconds > 0 ? <span className="text-ui text-muted-foreground">Try again in {waitText(seconds)}</span> : null}
    </span>
  );
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "today at 08:10", or "Sat 7 Nov at 08:10" for an older read. */
function readLabel(iso: string, now: Date): string {
  const at = new Date(iso);
  return `${sameDay(at, now) ? "today" : shortDay(at)} at ${TIME.format(at)}`;
}

function countLabel(n: number): string {
  return `${n} ${n === 1 ? "problem" : "problems"}`;
}

function OpenLeetcode({ variant = "default", size = "lg" }: { variant?: "default" | "ghost"; size?: "lg" | "default" }) {
  return (
    <Button asChild size={size} variant={variant}>
      <a href={LEETCODE_URL} target="_blank" rel="noopener noreferrer">
        <ExternalIcon size={16} />
        Open LeetCode
      </a>
    </Button>
  );
}

/** The one tinted panel of the page: the week's goal, or what stands in the way of the numbers. */
function Panel({ kicker, title, children, actions }: { kicker?: string; title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <Card variant="wash" className="flex flex-wrap items-center justify-between gap-4 px-[22px] py-5">
      <div className="min-w-[15rem] flex-1">
        {kicker ? <p className="text-meta text-muted-foreground">{kicker}</p> : null}
        <h3 className="text-[22px] font-semibold leading-7 tracking-[-0.03em]">{title}</h3>
        <p className="max-w-[56ch] text-ui text-muted-foreground">{children}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">{actions}</div>
    </Card>
  );
}

const SETTINGS_BUTTON = (
  <Button asChild size="lg" variant="default">
    <Link href="/settings">Open Settings</Link>
  </Button>
);

const SCOPE_TIP = "These numbers count the practice you do on LeetCode. They do not say whether you are ready.";

/** The LeetCode numbers of the response when it has any to show. */
function numbersOf(res: DsaResponse | null): DsaResponse | null {
  return res !== null && (res.status === "ok" || res.status === "stale") ? res : null;
}

/** DSA as a part of Practice: a log of what was solved on LeetCode, with no scored round. */
export function DsaPane({ ctx, data, now }: { ctx: PageContext; data: DsaData; now?: Date }) {
  const shown = ctx.settings.leetcodeUsername === undefined ? null : numbersOf(data.response);
  return (
    <div>
      <PaneHeading
        title={
          <span className="flex items-center gap-2">
            DSA
            <InfoTip label="About these numbers">{SCOPE_TIP}</InfoTip>
          </span>
        }
        aside={shown ? `${shown.week.mediums} of ${shown.weeklyGoal} this week` : null}
      />
      <div className="mt-4">
        <DsaBody ctx={ctx} data={data} now={now} />
      </div>
    </div>
  );
}

/** The same content as a section of another page. */
export function DsaSection({ ctx, data, now }: { ctx: PageContext; data: DsaData; now?: Date }) {
  return (
    <section id="dsa" aria-labelledby="dsa-title" className="scroll-mt-[calc(var(--header-h)+4rem)]">
      <SectionTitle id="dsa-title">
        <span className="flex items-center gap-2">
          DSA
          <InfoTip label="About these numbers">{SCOPE_TIP}</InfoTip>
        </span>
      </SectionTitle>
      <DsaBody ctx={ctx} data={data} now={now} />
    </section>
  );
}

function DsaBody({ ctx, data, now: fixedNow }: { ctx: PageContext; data: DsaData; now?: Date }) {
  const liveNow = useNow();
  const now = fixedNow ?? liveNow;
  const [panelOpen, setPanelOpen] = useState(false);
  const named = ctx.settings.leetcodeUsername !== undefined;
  const res = data.response;
  const status = !named ? "no_username" : (res?.status ?? null);
  const shown = named ? numbersOf(res) : null;

  if (data.loading && named) {
    return (
      <div className="space-y-8" role="status">
        <span className="sr-only">Reading your LeetCode progress…</span>
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }
  if (status === "no_username") {
    return (
      <Panel
        title="Add your LeetCode username in Settings"
        actions={
          <>
            {SETTINGS_BUTTON}
            <OpenLeetcode variant="ghost" />
          </>
        }
      >
        Your weekly goal and the topics you have not touched yet will show here once the page can read your public profile.
      </Panel>
    );
  }
  if (status === "not_found") {
    return (
      <Panel
        title={`No public LeetCode profile named ${res?.username ?? ctx.settings.leetcodeUsername ?? ""}`}
        actions={
          <>
            {SETTINGS_BUTTON}
            <OpenLeetcode variant="ghost" />
          </>
        }
      >
        Check the name in Settings. The profile must be public for Sparmate to read it.
      </Panel>
    );
  }
  if (!shown) {
    return (
      <Panel
        title="LeetCode could not be read"
        actions={
          <>
            <ReadAgain res={res} data={data} now={fixedNow} size="lg" variant="secondary" />
            <OpenLeetcode variant="ghost" />
          </>
        }
      >
        {data.unreachable
          ? "Sparmate could not load these numbers. Reload the page in a moment."
          : "LeetCode did not answer, so there are no numbers yet. Nothing is lost. Try again in a few minutes."}
      </Panel>
    );
  }

  const left = Math.max(0, shown.weeklyGoal - shown.week.mediums);
  return (
    <div className="space-y-8">
      {shown.status === "stale" ? <StaleNote res={shown} data={data} now={fixedNow} /> : null}
      <Panel kicker="This week" title={left === 0 ? "Goal met for this week" : `${left} more ${left === 1 ? "medium" : "mediums"} by Sunday`} actions={<OpenLeetcode />}>
        Solve it on LeetCode. Sparmate reads it from your public profile.
      </Panel>
      <Logged res={shown} now={now} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-11 gap-y-8 md:grid-cols-[minmax(0,1fr)_272px]">
        <Topics res={shown} onOpen={() => setPanelOpen(true)} />
        <Days res={shown} ctx={ctx} now={now} />
      </div>
      {shown.fetchedAt ? (
        <p className="flex items-center gap-1.5 text-meta text-muted-foreground">
          From LeetCode, read {readLabel(shown.fetchedAt, now)}
          <InfoTip label="About this read">
            Read from your public profile. If a read fails, this page keeps the last numbers and shows their date. Sparmate never asks for your LeetCode login.
          </InfoTip>
        </p>
      ) : null}
      {panelOpen ? <PassPanel res={shown} onClose={() => setPanelOpen(false)} /> : null}
    </div>
  );
}

function StaleNote({ res, data, now }: { res: DsaResponse; data: DsaData; now?: Date }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-ui text-muted-foreground" role="status">
      <span>
        {failureText(res.failure?.reason)} These numbers are from {res.fetchedAt ? shortDay(new Date(res.fetchedAt)) : "an earlier read"}.
      </span>
      <ReadAgain res={res} data={data} now={now} />
    </p>
  );
}

function Logged({ res, now }: { res: DsaResponse; now: Date }) {
  const from = weekStart(now);
  const solves = res.recent.filter((solve) => new Date(solve.solvedAt) >= from);
  // The server lists only the newest solves, so a busy week can count more than it lists.
  const more = res.week.solved - solves.length;
  return (
    <section aria-labelledby="logged-title">
      <h3 id="logged-title" className="mb-1.5 text-body font-semibold">
        Logged this week
      </h3>
      {solves.length === 0 ? <p className="text-ui text-muted-foreground">Nothing solved yet this week. A new solve shows up here after the next read.</p> : null}
      <ul className="divide-y divide-border">
        {solves.map((solve) => (
          <li
            key={`${solve.slug}-${solve.solvedAt}`}
            className="grid min-h-[39px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_4.5rem_7.375rem]"
          >
            <span className="min-w-0 text-ui">
              <a href={`https://leetcode.com/problems/${solve.slug}/`} target="_blank" rel="noopener noreferrer" className="block truncate rounded py-2.5 hover:underline sm:py-1">
                {solve.title}
              </a>
            </span>
            <span className="text-ui text-muted-foreground max-sm:hidden">{solve.difficulty}</span>
            <span className="justify-self-end">
              <StandingPill standing={{ kind: "passed", label: weekday(new Date(solve.solvedAt)) }} />
            </span>
          </li>
        ))}
      </ul>
      {more > 0 ? <p className="mt-2 text-meta text-muted-foreground">And {countLabel(more)} more this week.</p> : null}
    </section>
  );
}

function Days({ res, ctx, now }: { res: DsaResponse; ctx: PageContext; now: Date }) {
  const today = planIndex(now);
  return (
    <section aria-labelledby="days-title">
      <h3 id="days-title" className="mb-1.5 text-body font-semibold">
        By day
      </h3>
      <p className="text-meta text-muted-foreground">{countLabel(res.week.solved)} this week</p>
      <ol aria-label="Problems solved each day this week" className="mt-2 grid max-w-[272px] grid-cols-7 gap-1.5 text-center">
        {WEEKDAYS.map((name, index) => {
          const count = res.week.perDay[index] ?? 0;
          const planned = ctx.settings.weeklyPlan[index] === "dsa";
          return (
            <li key={name} aria-current={index === today ? "date" : undefined}>
              <span className={cn("block text-meta", index === today ? "font-semibold text-foreground" : "text-muted-foreground")} aria-hidden="true">
                {name.slice(0, 1)}
              </span>
              <span
                className={cn(
                  "mx-auto mt-1 grid size-7 place-items-center rounded-md text-meta font-semibold tabular-nums",
                  count > 0 ? "bg-success-soft text-success" : "bg-muted",
                  planned && "ring-1 ring-inset ring-border-strong",
                )}
              >
                {count > 0 ? count : null}
                <span className="sr-only">
                  {name}, {count} solved{planned ? ", a DSA day" : ""}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 flex items-center gap-2 text-meta text-muted-foreground">
        <span aria-hidden="true" className="inline-block size-3 rounded-[4px] ring-1 ring-inset ring-border-strong" />
        DSA day in your plan
      </p>
    </section>
  );
}

function TopicBar({ name, solved, max }: { name: string; solved: number; max: number }) {
  const width = solved === 0 ? 0 : Math.max(4, (solved / Math.max(1, max)) * 100);
  return (
    <li className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_1.75rem] items-center gap-x-3.5 py-2">
      <span className="truncate text-ui">{name}</span>
      <span className="block h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span className="block h-full rounded-full bg-success-fill" style={{ width: `${width}%` }} />
      </span>
      <span className="text-right text-ui font-semibold tabular-nums">{solved}</span>
    </li>
  );
}

function Topics({ res, onOpen }: { res: DsaResponse; onOpen: () => void }) {
  const focus = useMemo(() => topicFocus(res.topics), [res.topics]);
  const since = res.countFrom ? ` since ${dayMonth(res.countFrom)}` : "";
  const max = Math.max(1, ...focus.topics.map((t) => t.solved), ...res.topics.map((t) => t.solved));
  const rest = focus.topics.length - SHOWN_UNTOUCHED;
  return (
    <section aria-labelledby="topics-title" className="min-w-0">
      <h3 id="topics-title" className="mb-1.5 text-body font-semibold">
        By topic
      </h3>
      <p className="text-meta text-muted-foreground">
        {countLabel(res.pass.solved)}
        {since}
      </p>
      {res.pass.solved === 0 ? <p className="mt-2 text-ui text-muted-foreground">Nothing solved yet. A new solve shows up here after the next read.</p> : null}
      {focus.untouched ? (
        <p className="mt-2 text-ui">
          <span className="text-muted-foreground">Not touched yet: </span>
          {focus.topics
            .slice(0, SHOWN_UNTOUCHED)
            .map((t) => t.name)
            .join(", ")}
          {rest > 0 ? <span className="text-muted-foreground"> and {rest} more</span> : null}
        </p>
      ) : (
        <>
          <h4 className="mt-3 text-meta text-muted-foreground">Fewest solved</h4>
          <ul className="divide-y divide-border">
            {focus.topics.map((t) => (
              <TopicBar key={t.slug} name={t.name} solved={t.solved} max={max} />
            ))}
          </ul>
        </>
      )}
      <Button variant="ghost" size="sm" className="-ml-3 mt-2 max-sm:h-10" onClick={onOpen}>
        All topics and problems
      </Button>
    </section>
  );
}

function PassPanel({ res, onClose }: { res: DsaResponse; onClose: () => void }) {
  const max = Math.max(1, ...res.topics.map((t) => t.solved));
  const levels: { label: string; value: number }[] = [
    { label: "Easy", value: res.pass.easy },
    { label: "Medium", value: res.pass.medium },
    { label: "Hard", value: res.pass.hard },
  ];
  return (
    <SidePanel
      title="This pass"
      kicker={`${countLabel(res.pass.solved)}${res.countFrom ? ` since ${dayMonth(res.countFrom)}` : ""}`}
      onClose={onClose}
      footer={
        res.lifetimeSolved !== null ? <p className="text-meta text-muted-foreground">Lifetime on LeetCode: {res.lifetimeSolved} solved, includes earlier years</p> : undefined
      }
    >
      <dl className="grid grid-cols-3 gap-3">
        {levels.map((level) => (
          <div key={level.label} className="flex flex-col-reverse rounded-lg bg-sunken px-3 py-2.5">
            <dt className="text-ui text-muted-foreground">{level.label}</dt>
            <dd className="text-title font-bold tabular-nums">{level.value}</dd>
          </div>
        ))}
      </dl>
      {res.pass.unread > 0 ? <p className="mt-2 text-meta text-muted-foreground">{res.pass.unread} not read yet</p> : null}
      <h3 className="mt-7 text-lead font-semibold">Topics</h3>
      {res.topics.length === 0 ? (
        <p className="mt-2 text-ui text-muted-foreground">No topic yet. Topics appear once a solve has been read.</p>
      ) : (
        <ul className="mt-1 divide-y divide-border">
          {res.topics.map((t) => (
            <TopicBar key={t.slug} name={t.name} solved={t.solved} max={max} />
          ))}
        </ul>
      )}
      <h3 className="mt-7 text-lead font-semibold">Recent solves</h3>
      {res.recent.length === 0 ? (
        <p className="mt-2 text-ui text-muted-foreground">No solves since this day yet.</p>
      ) : (
        <ul className="mt-1 divide-y divide-border">
          {res.recent.map((solve) => (
            <RecentRow key={`${solve.slug}-${solve.solvedAt}`} solve={solve} />
          ))}
        </ul>
      )}
    </SidePanel>
  );
}

function RecentRow({ solve }: { solve: DsaSolve }) {
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <span className="min-w-0">
        <a href={`https://leetcode.com/problems/${solve.slug}/`} target="_blank" rel="noopener noreferrer" className="block truncate text-body font-semibold hover:underline">
          {solve.title}
        </a>
        <span className="mt-0.5 block text-meta text-muted-foreground">{solve.difficulty ?? "Level not read yet"}</span>
      </span>
      <span className="shrink-0 text-ui text-muted-foreground">{shortDay(new Date(solve.solvedAt))}</span>
    </li>
  );
}
