import { describe, expect, it } from "vitest";
import type { Scorecard } from "../../../shared/types";
import { highestLevelPassed, levelNames } from "./Verdict";

type V = Scorecard["verdict"];
const verdict = (over: Partial<V>): V => ({ sde2: "lean_no_hire", senior: "no_hire", confidence: "medium", summary: "s", ...over });

describe("levelNames", () => {
  it("falls back to the session's level when verdict labels are absent or blank", () => {
    expect(levelNames(verdict({}))).toEqual({ target: "Mid-level", stretch: "Senior", below: "Junior" });
    expect(levelNames(verdict({ targetLevel: "  ", stretchLevel: "" }), "senior")).toEqual({ target: "Senior", stretch: "Staff+", below: "Mid-level" });
    expect(levelNames(verdict({}), "junior")).toEqual({ target: "Junior", stretch: "Mid-level", below: "" });
  });

  it("keeps explicit non-empty verdict labels", () => {
    expect(levelNames(verdict({ targetLevel: "Staff+", stretchLevel: "Principal", belowLevel: "Senior" }), "mid")).toEqual({
      target: "Staff+",
      stretch: "Principal",
      below: "Senior",
    });
  });
});

describe("highestLevelPassed", () => {
  it("names the highest level with a passing call", () => {
    expect(highestLevelPassed(verdict({ below: "strong_hire", sde2: "hire", senior: "hire", stretchLevel: "Staff+" }))).toBe("Staff+");
    expect(highestLevelPassed(verdict({ below: "strong_hire", sde2: "hire" }))).toBe("Mid-level");
    expect(highestLevelPassed(verdict({ below: "hire", belowLevel: "Junior" }))).toBe("Junior");
    expect(highestLevelPassed(verdict({ below: "lean_no_hire" }))).toBe("none at Junior or above");
    expect(highestLevelPassed(verdict({ below: "hire" }), "senior")).toBe("Mid-level");
  });

  it("stays silent for a card saved without a lower-level call or for Junior", () => {
    expect(highestLevelPassed(verdict({ sde2: "hire" }))).toBeNull();
    expect(highestLevelPassed(verdict({ below: "hire" }), "junior")).toBeNull();
  });

  it("stays silent when the lower level is the target, however it is written", () => {
    expect(highestLevelPassed(verdict({ below: "hire", belowLevel: "sde 2", targetLevel: "SDE-2" }))).toBeNull();
  });
});
