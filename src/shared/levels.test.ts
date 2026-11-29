import { describe, expect, it } from "vitest";
import { DEFAULT_LEVEL, isLevelId, LEVEL_IDS, LEVEL_LIST, levelConfig, LEVELS } from "./levels";

describe("levels", () => {
  it("defines four ordered tiers with Mid-level as the default", () => {
    expect(LEVEL_IDS).toEqual(["junior", "mid", "senior", "staff"]);
    expect(DEFAULT_LEVEL).toBe("mid");
    expect(LEVEL_LIST.map((l) => l.id)).toEqual(LEVEL_IDS);
  });

  it("omits a lower level only for Junior and chains adjacent tiers cleanly", () => {
    expect(LEVELS.junior.belowLabel).toBeNull();
    expect(LEVELS.junior.stretchLabel).toBe("Mid-level");
    expect(LEVELS.mid.belowLabel).toBe("Junior");
    expect(LEVELS.mid.stretchLabel).toBe("Senior");
    expect(LEVELS.senior.belowLabel).toBe("Mid-level");
    expect(LEVELS.senior.stretchLabel).toBe("Staff+");
    expect(LEVELS.staff.belowLabel).toBe("Senior");
    expect(LEVELS.staff.stretchLabel).toBe("Principal");
  });

  it("tightens guided check limits and pass floors monotonically from Junior to Staff+", () => {
    expect(LEVELS.junior.namedChecks).toBeGreaterThanOrEqual(LEVELS.mid.namedChecks);
    expect(LEVELS.mid.namedChecks).toBeGreaterThanOrEqual(LEVELS.senior.namedChecks);
    expect(LEVELS.senior.namedChecks).toBeGreaterThanOrEqual(LEVELS.staff.namedChecks);
    expect(LEVELS.junior.passFloor).toBeLessThanOrEqual(LEVELS.mid.passFloor);
    expect(LEVELS.mid.passFloor).toBeLessThan(LEVELS.senior.passFloor);
    expect(LEVELS.senior.passFloor).toBeLessThan(LEVELS.staff.passFloor);
  });

  it("resolves known ids and falls back to Mid-level otherwise", () => {
    expect(isLevelId("senior")).toBe(true);
    expect(isLevelId("sde2")).toBe(false);
    expect(levelConfig("staff")).toBe(LEVELS.staff);
    expect(levelConfig(undefined)).toBe(LEVELS.mid);
    expect(levelConfig(null)).toBe(LEVELS.mid);
    expect(levelConfig("unknown")).toBe(LEVELS.mid);
  });
});
