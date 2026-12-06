import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { LEVEL_IDS } from "../../shared/levels";

const reads = vi.hoisted(() => ({ paths: [] as string[] }));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...actual,
    readFile: ((path: Parameters<typeof actual.readFile>[0], ...rest: unknown[]) => {
      reads.paths.push(String(path));
      return (actual.readFile as (...args: unknown[]) => unknown)(path, ...rest);
    }) as typeof actual.readFile,
  };
});

import { APP_ROOT } from "./config";
import { PROMPT_VARS, PromptLoader, commonVars, type PromptName } from "./prompts";

const input = { date: "2026-01-01", problemTitle: "Cache", track: "hld", mode: "interview", durationMin: 45 } as const;

async function renderEverything(loader: PromptLoader, level: (typeof LEVEL_IDS)[number]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const vars = commonVars({ ...input, level });
  for (const name of Object.keys(PROMPT_VARS) as PromptName[]) {
    const extra: Record<string, string> = Object.fromEntries(PROMPT_VARS[name].map((k) => [k, "x"]));
    if (name === "judge-hld") extra.rubric = await loader.rubric("hld");
    if (name === "judge-lld") extra.rubric = await loader.rubric("lld");
    if (name === "coach" || name === "scribe") extra.teaching_md = await loader.teachingMd();
    out.set(`${level}:${name}`, await loader.render(name, { ...vars, ...extra }));
  }
  return out;
}

describe("prompts ship with the app", () => {
  let scratch = "";
  beforeAll(async () => {
    scratch = await mkdtemp(join(tmpdir(), "ir-content-"));
  });
  afterAll(async () => {
    await rm(scratch, { recursive: true, force: true });
  });

  it("reads only files inside the content folder, for every prompt at every level", async () => {
    const contentDir = join(APP_ROOT, "content");
    const loader = new PromptLoader(contentDir);
    reads.paths.length = 0;
    for (const level of LEVEL_IDS) await renderEverything(loader, level);
    await loader.notesTemplate();
    expect(reads.paths.length).toBeGreaterThan(0);
    for (const path of reads.paths) expect(resolve(path).startsWith(contentDir + sep), path).toBe(true);
  });

  it("renders from a bare copy of the content folder with nothing else around", async () => {
    const copy = join(scratch, "content");
    await cp(join(APP_ROOT, "content"), copy, { recursive: true });
    const loader = new PromptLoader(copy);
    reads.paths.length = 0;
    const rendered = await renderEverything(loader, "mid");
    expect(rendered.size).toBe(Object.keys(PROMPT_VARS).length);
    expect(await loader.teachingMd()).toContain("Teaching Contract");
    expect(await loader.notesTemplate()).toContain("<Topic ID>");
    for (const path of reads.paths) expect(resolve(path).startsWith(copy + sep), path).toBe(true);
  });

  it("ships the teaching contract and the notes template as content files", async () => {
    const files = await readdir(join(APP_ROOT, "content"));
    expect(files).toEqual(expect.arrayContaining(["teaching.md", "notes-template.md"]));
    expect(files).not.toContain("candidate.example.md");
  });

  it("names no fixed target role in any prompt at the junior level", async () => {
    const loader = new PromptLoader(join(APP_ROOT, "content"));
    const rendered = await renderEverything(loader, "junior");
    rendered.set("teaching", await loader.teachingMd());
    rendered.set("notes-template", await loader.notesTemplate());
    for (const [name, text] of rendered) {
      // The judge's output key is fixed for old saved rounds, so it is the one allowed mention.
      const withoutKey = text.replaceAll("verdict.sde2", "");
      expect(withoutKey, name).not.toMatch(/SDE[\s-]?2/i);
    }
  });
});
