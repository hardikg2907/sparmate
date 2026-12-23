import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../../shared/types";
import { memoryLogger } from "./log";
import { SettingsStore } from "./settings";

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

async function tempFile(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "sparmate-settings-"));
  dirs.push(dir);
  return join(dir, "settings.json");
}

describe("SettingsStore", () => {
  it("loads a legacy settings.json without level using Mid-level as the default", async () => {
    const file = await tempFile();
    const { level: _level, ...legacy } = DEFAULT_SETTINGS;
    await writeFile(file, JSON.stringify(legacy), "utf8");

    const store = new SettingsStore(file, memoryLogger());
    const loaded = await store.load();
    expect(loaded.level).toBe("mid");
  });

  it("moves replaced model IDs to their successors and keeps every other setting", async () => {
    const file = await tempFile();
    const kept = { ...DEFAULT_SETTINGS, theme: "light" as const, level: "staff" as const, weeklyPlan: [...DEFAULT_SETTINGS.weeklyPlan].reverse(), leetcodeUsername: "someone" };
    const opus = "claude-opus-5-5";
    const sonnet = "claude-sonnet-5-5";
    const saved = JSON.stringify({ ...kept, models: { interviewer: sonnet, judge: opus, coach: sonnet, scribe: opus, grader: sonnet } });
    await writeFile(file, saved, "utf8");

    const loaded = await new SettingsStore(file, memoryLogger()).load();
    const next = { interviewer: "claude-sonnet-5-6", judge: "claude-opus-5-6", coach: "claude-sonnet-5-6", scribe: "claude-opus-5-6", grader: "claude-sonnet-5-6" };
    expect(loaded).toEqual({ ...kept, models: next });
    expect(await readFile(file, "utf8")).toBe(saved);
  });

  it("saves and reloads a non-default target level", async () => {
    const file = await tempFile();
    const store = new SettingsStore(file, memoryLogger());
    await store.save({ ...DEFAULT_SETTINGS, level: "staff" });

    const reloaded = new SettingsStore(file, memoryLogger());
    expect((await reloaded.load()).level).toBe("staff");
  });
});
