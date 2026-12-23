import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Problem } from "../../shared/problem";
import { memoryLogger } from "../engine/log";
import { loadEarlierMarks } from "./earlierMarks";

const SECTION = "### C2. Classic HLD Problems";

function problem(id: string, bullet: string, custom = false): Problem {
  return {
    meta: { id, track: "hld", title: bullet, difficulty: "easy", tags: [], tracker: { section: SECTION, bullet } },
    sections: {},
    body: "",
    file: `/x/${id}.md`,
    custom,
  };
}

const problems = [problem("c2-url", "URL Shortener"), problem("c2-rate", "Rate Limiter"), problem("c2-chat", "Chat"), problem("custom-x", "Pastebin", true)];

const TRACKER = `${SECTION} (status)
- [~] URL Shortener → notes/a.md · 2026-10-19 · 2026-10-25
  - [x] Chat
- [x] Rate Limiter
- [ ] Chat
- [x] Pastebin
`;

describe("loadEarlierMarks", () => {
  let dataDir: string;
  let studyDir: string;
  let log = memoryLogger();
  const stored = () => readFile(join(dataDir, "earlier-marks.json"), "utf8");
  const load = () => loadEarlierMarks(dataDir, studyDir, problems, log);

  beforeEach(async () => {
    const root = await mkdtemp(join(tmpdir(), "ir-marks-"));
    dataDir = root;
    studyDir = join(root, "study");
    await mkdir(studyDir);
    log = memoryLogger();
  });
  afterEach(() => rm(dataDir, { recursive: true, force: true }));

  it("takes the marks of the built-in problems once and leaves the tracker as it is", async () => {
    await writeFile(join(studyDir, "TRACKER.md"), TRACKER);
    const marks = await load();
    expect(Object.fromEntries(marks)).toEqual({ "c2-url": { progress: "partly", date: "2026-10-25" }, "c2-rate": { progress: "done", date: null } });
    expect(JSON.parse(await stored())).toEqual({ version: 1, marks: Object.fromEntries(marks) });
    expect(await readFile(join(studyDir, "TRACKER.md"), "utf8")).toBe(TRACKER);
  });

  it("does not read the tracker again", async () => {
    await writeFile(join(studyDir, "TRACKER.md"), TRACKER);
    const first = await load();
    await writeFile(join(studyDir, "TRACKER.md"), TRACKER.replace("- [ ] Chat", "- [x] Chat"));
    expect(await load()).toEqual(first);
  });

  it("writes nothing when no problem is loaded, so a later start can still import", async () => {
    await writeFile(join(studyDir, "TRACKER.md"), TRACKER);
    expect((await loadEarlierMarks(dataDir, studyDir, [], log)).size).toBe(0);
    await expect(stored()).rejects.toThrow();
    expect((await load()).size).toBe(2);
  });

  it("writes nothing when there is no tracker", async () => {
    expect((await load()).size).toBe(0);
    await expect(stored()).rejects.toThrow();
    expect(log.lines).toEqual([]);
  });

  it("treats an unreadable marks file as no marks and does not replace it", async () => {
    await writeFile(join(studyDir, "TRACKER.md"), TRACKER);
    await writeFile(join(dataDir, "earlier-marks.json"), "{");
    expect((await load()).size).toBe(0);
    expect(await stored()).toBe("{");
    expect(log.lines).toHaveLength(1);
  });

  it("treats an unreadable tracker as no marks", async () => {
    await mkdir(join(studyDir, "TRACKER.md"));
    expect((await load()).size).toBe(0);
    await expect(stored()).rejects.toThrow();
    expect(log.lines).toHaveLength(1);
  });
});
