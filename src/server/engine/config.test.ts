import { existsSync, statSync } from "node:fs";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const fakeHome = vi.hoisted(() => ({ dir: "" }));

vi.mock("node:os", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:os")>();
  return { ...actual, homedir: () => fakeHome.dir || actual.homedir() };
});

import { defaultDataDir, ignoredSettingWarning, loadConfig } from "./config";

const made: string[] = [];
async function scratch(prefix: string): Promise<string> {
  const dir = await realpath(await mkdtemp(join(tmpdir(), prefix)));
  made.push(dir);
  return dir;
}

afterEach(async () => {
  fakeHome.dir = "";
  for (const dir of made.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe("data and study folders", () => {
  it("defaults the data folder to .sparmate in the home folder", async () => {
    fakeHome.dir = await scratch("ir-home-");
    expect(defaultDataDir()).toBe(join(fakeHome.dir, ".sparmate"));
    const config = await loadConfig({ PORT: "4790" });
    expect(config.dataDir).toBe(join(fakeHome.dir, ".sparmate"));
    expect(config.studyDir).toBe(join(fakeHome.dir, ".sparmate", "study"));
  });

  it("lets DATA_DIR override the default and puts the study folder inside it", async () => {
    fakeHome.dir = await scratch("ir-home-");
    const data = join(await scratch("ir-data-"), "app");
    const config = await loadConfig({ PORT: "4790", DATA_DIR: data });
    expect(config.dataDir).toBe(data);
    expect(config.studyDir).toBe(join(data, "study"));
    expect(existsSync(join(fakeHome.dir, ".sparmate"))).toBe(false);
  });

  it("creates the study folder with owner-only access", async () => {
    const data = await scratch("ir-data-");
    const config = await loadConfig({ PORT: "4790", DATA_DIR: data });
    expect(statSync(config.studyDir).isDirectory()).toBe(true);
    expect(statSync(config.studyDir).mode & 0o777).toBe(0o700);
  });

  it("has no studyRoot field", async () => {
    const config = await loadConfig({ PORT: "4790", DATA_DIR: await scratch("ir-data-") });
    expect(Object.keys(config)).not.toContain("studyRoot");
  });
});

describe("STUDY_ROOT", () => {
  it("is never read, created or used", async () => {
    const data = await scratch("ir-data-");
    const decoy = join(await scratch("ir-decoy-"), "study-decoy");
    const config = await loadConfig({ PORT: "4790", DATA_DIR: data, STUDY_ROOT: decoy });
    expect(config.studyDir).toBe(join(data, "study"));
    expect(existsSync(decoy)).toBe(false);
  });

  it("produces one warning when set and none when unset", () => {
    expect(ignoredSettingWarning({ STUDY_ROOT: "/somewhere" })).toMatch(/STUDY_ROOT is set but ignored/);
    expect(ignoredSettingWarning({})).toBeNull();
    expect(ignoredSettingWarning({ STUDY_ROOT: "" })).toBeNull();
  });
});
