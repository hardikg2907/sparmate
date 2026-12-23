// Validates problem files: frontmatter, required sections, tracker bullet present in TRACKER.md, id matches file name,
// an "Expect:" in every numbered Curveballs or Extensions entry not marked "(already seen)", and at least two
// checklist items in every step whose items come from the brief, no hire-bar item that restates an Extra, and at most
// 3 core functional and 4 core non-functional requirements in a system design brief.
// Usage: npx tsx scripts/check-problems.ts [file ...]   (no arguments: every file under content/problems)
// Bullets are checked against study-kit/TRACKER.md.
import { readFile, readdir } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseProblem } from "../src/server/engine/problems";
import { BRIEF_STEPS, deriveChecklist, MIN_BRIEF_STEP_ITEMS } from "../src/shared/checklist";
import { findBullet } from "../src/server/study/tracker";
import { extrasHireBarClashes, hldCoreLimitIssues } from "../src/server/engine/problem-lint";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const trackerDir = join(appRoot, "study-kit");

async function listProblemFiles(): Promise<string[]> {
  const out: string[] = [];
  for (const track of ["hld", "lld"]) {
    const dir = join(appRoot, "content", "problems", track);
    for (const name of await readdir(dir)) if (name.endsWith(".md")) out.push(join(dir, name));
  }
  return out.sort();
}

const NUMBERED = /^ {0,3}(\d{1,3})[.)] /;
const EXPECT = /(^|[^A-Za-z0-9])Expect:/;

/**
 * Numbers of the entries that lack "Expect:". A drill shows the candidate only the text before it, so an entry
 * without it would never be offered. An entry the candidate has already seen is never offered either.
 */
function entriesWithoutExpect(section: string): string[] {
  const entries: { num: string; text: string }[] = [];
  let last: { num: string; text: string } | undefined;
  for (const line of section.split("\n")) {
    const m = NUMBERED.exec(line);
    if (m?.[1]) {
      last = { num: m[1], text: line };
      entries.push(last);
    } else if (last) {
      last.text += `\n${line}`;
    }
  }
  return entries.filter((e) => !e.text.toLowerCase().includes("already seen") && !EXPECT.test(e.text)).map((e) => e.num);
}

const files = process.argv.length > 2 ? process.argv.slice(2).map((f) => resolve(f)) : await listProblemFiles();
const tracker = await readFile(join(trackerDir, "TRACKER.md"), "utf8");
let failures = 0;
const taken = new Map<string, string>();
// Every built-in is read, so a run on one file still sees an order another file already uses.
for (const file of await listProblemFiles()) {
  if (files.includes(file)) continue;
  try {
    const { meta } = parseProblem(await readFile(file, "utf8"), file, false);
    taken.set(`${meta.track}:${meta.order}`, basename(file));
  } catch {
    // Its own run reports why it does not parse.
  }
}

for (const file of files) {
  const problems: string[] = [];
  try {
    const p = parseProblem(await readFile(file, "utf8"), file, false);
    if (basename(file, ".md") !== p.meta.id) problems.push(`file name does not match id "${p.meta.id}"`);
    if (!file.includes(`/problems/${p.meta.track}/`)) problems.push(`file is not under problems/${p.meta.track}/`);
    const slot = `${p.meta.track}:${p.meta.order}`;
    const other = taken.get(slot);
    if (p.meta.order === undefined) problems.push("no order");
    else if (other) problems.push(`order ${p.meta.order} is already used by ${other}`);
    else taken.set(slot, basename(file));
    if (p.meta.tracker && !findBullet(tracker, p.meta.tracker.section, p.meta.tracker.bullet)) {
      problems.push(`tracker bullet "${p.meta.tracker.bullet}" not found under "${p.meta.tracker.section}"`);
    }
    if (p.meta.track === "lld" && !p.meta.lldFolder) problems.push("LLD problem has no lldFolder");
    const words = p.body.split(/\s+/).length;
    if (words < 900) problems.push(`body is thin (${words} words); the fixtures run 1,600 to 2,000`);
    for (const [heading, text] of Object.entries(p.sections)) {
      if (text.trim().length < 40) problems.push(`section "${heading}" is nearly empty`);
    }
    const changes = p.meta.track === "lld" ? "Extensions" : "Curveballs";
    for (const num of entriesWithoutExpect(p.sections[changes] ?? "")) problems.push(`${changes} entry ${num} has no "Expect:"`);
    for (const c of extrasHireBarClashes(p.sections)) {
      problems.push(`hire-bar item "${c.hire.slice(0, 60)}..." restates the Extra "${c.extra.slice(0, 60)}...": move the Extra into Core or word the item "when asked"`);
    }
    if (p.meta.track === "hld") for (const issue of hldCoreLimitIssues(p.sections)) problems.push(issue);
    const checklist = deriveChecklist(p.meta.track, p.sections);
    for (const step of BRIEF_STEPS[p.meta.track]) {
      const items = checklist[step]?.length ?? 0;
      if (items < MIN_BRIEF_STEP_ITEMS) problems.push(`step "${step}" has ${items} checklist item${items === 1 ? "" : "s"}; it needs ${MIN_BRIEF_STEP_ITEMS} or more`);
    }
  } catch (err) {
    problems.push((err as Error).message);
  }
  if (problems.length) {
    failures++;
    console.log(`FAIL ${basename(file)}\n  - ${problems.join("\n  - ")}`);
  } else {
    console.log(`ok   ${basename(file)}`);
  }
}
process.exit(failures ? 1 : 0);
