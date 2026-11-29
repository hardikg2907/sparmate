import { mkdtemp, rm, writeFile } from "node:fs/promises";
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

  it("saves and reloads a non-default target level", async () => {
    const file = await tempFile();
    const store = new SettingsStore(file, memoryLogger());
    await store.save({ ...DEFAULT_SETTINGS, level: "staff" });

    const reloaded = new SettingsStore(file, memoryLogger());
    expect((await reloaded.load()).level).toBe("staff");
  });
});
