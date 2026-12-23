import { describe, expect, it } from "vitest";
import { VERDICTS, type Scorecard } from "../../shared/types";
import { barLine, byScore, highestLevelLine, levelNames, levelWord, momentsByStep, redoNote, resultHeadline, shortAt, timeUsedText } from "./debriefResult";

type V = Scorecard["verdict"];
const verdict = (over: Partial<V> = {}): V => ({ sde2: "lean_no_hire", senior: "no_hire", confidence: "medium", summary: "s", ...over });

describe("levelNames", () => {
  it("falls back to the session's level when verdict labels are absent or blank", () => {
    expect(levelNames(verdict())).toEqual({ target: "Mid-level", stretch: "Senior", below: "Junior" });
    expect(levelNames(verdict({ targetLevel: "  ", stretchLevel: "" }), "senior")).toEqual({ target: "Senior", stretch: "Staff+", below: "Mid-level" });
    expect(levelNames(verdict(), "junior")).toEqual({ target: "Junior", stretch: "Mid-level", below: "" });
  });

  it("keeps explicit non-empty verdict labels", () => {
    expect(levelNames(verdict({ targetLevel: "Staff+", stretchLevel: "Principal", belowLevel: "Senior" }), "mid")).toEqual({
      target: "Staff+",
      stretch: "Principal",
      below: "Senior",
    });
  });
});

describe("levelWord", () => {
  it("lower-cases an ordinary word and leaves a code as it is", () => {
    expect(levelWord("Mid-level")).toBe("mid-level");
    expect(levelWord("Senior")).toBe("senior");
    expect(levelWord("SDE-2")).toBe("SDE-2");
    expect(levelWord("L5")).toBe("L5");
  });
});

describe("resultHeadline", () => {
  it("names every verdict at the target level", () => {
    expect(VERDICTS.map((sde2) => resultHeadline({ verdict: verdict({ sde2 }) })).sort()).toEqual(
      ["Strong pass at mid-level", "Pass at mid-level", "Close, not yet at mid-level", "Not yet at mid-level"].sort(),
    );
    expect(resultHeadline({ verdict: verdict({ sde2: "hire", targetLevel: "SDE-2" }) })).toBe("Pass at SDE-2");
  });

  it("answers readiness for a guided round that has the call", () => {
    expect(resultHeadline({ verdict: verdict(), readiness: { call: "ready", reasons: [] } })).toBe("Ready for interview mode");
    expect(resultHeadline({ verdict: verdict(), readiness: { call: "not_yet", reasons: ["x"] } })).toBe("Not ready for interview mode yet");
    expect(resultHeadline({ verdict: verdict(), readiness: { call: "ready", reasons: [] } }, undefined, true)).toBe("You passed this gap");
    expect(resultHeadline({ verdict: verdict(), readiness: { call: "not_yet", reasons: ["x"] } }, undefined, true)).toBe("This gap is not passed yet");
  });
});

describe("highestLevelLine", () => {
  it("names the highest level passed when the target is missed", () => {
    expect(highestLevelLine(verdict({ below: "hire" }))).toBe("The highest level you pass is junior.");
    expect(highestLevelLine(verdict({ below: "lean_no_hire" }))).toBe("You do not pass at junior or above.");
  });

  it("is silent for a passed target, a card without the lower call and a lower level that is the target", () => {
    expect(highestLevelLine(verdict({ sde2: "hire", below: "hire" }))).toBeNull();
    expect(highestLevelLine(verdict())).toBeNull();
    expect(highestLevelLine(verdict({ below: "hire" }), "junior")).toBeNull();
    expect(highestLevelLine(verdict({ below: "hire", belowLevel: "sde 2", targetLevel: "SDE-2" }))).toBeNull();
  });
});

describe("barLine", () => {
  it("adds the stretch call for an interview round only", () => {
    expect(barLine({ verdict: verdict({ senior: "lean_no_hire" }) })).toBe("A 3 meets the mid-level bar. For senior: close, not yet.");
    expect(barLine({ verdict: verdict(), readiness: { call: "ready", reasons: [] } })).toBe("A 3 meets the mid-level bar.");
  });
});

describe("byScore", () => {
  it("puts the weakest first and keeps the order of equals", () => {
    const names = byScore([
      { name: "a", score: 3 },
      { name: "b", score: 2 },
      { name: "c", score: 4 },
      { name: "d", score: 2 },
    ]).map((d) => d.name);
    expect(names).toEqual(["b", "d", "a", "c"]);
  });
});

describe("momentsByStep", () => {
  const history = [
    { phase: "requirements", at: 0, by: "candidate" as const },
    { phase: "api", at: 300_000, by: "candidate" as const },
    { phase: "extra", at: 600_000, by: "candidate" as const },
  ];
  const place = (at: string, steps = ["requirements", "entities", "api"]) => {
    const placed = momentsByStep([{ at, note: "n" }], steps, history);
    return [...placed.keys()][0];
  };

  it("puts a moment under the step running at its time", () => {
    expect(place("00:20")).toBe("requirements");
    expect(place("05:00")).toBe("api");
  });

  it("puts a moment of an unlisted step under the nearest listed one, and an unreadable time under the last", () => {
    expect(place("45:00")).toBe("api");
    expect(place("soon")).toBe("api");
    expect(momentsByStep([{ at: "00:20", note: "n" }], [], history).size).toBe(0);
  });

  it("loses nothing", () => {
    const moments = [
      { at: "00:01", note: "a" },
      { at: "99:00", note: "b" },
      { at: "", note: "c" },
    ];
    expect([...momentsByStep(moments, ["requirements"], history).values()].flat()).toHaveLength(3);
  });
});

describe("shortAt and timeUsedText", () => {
  it("trims the leading zero and rounds to whole minutes", () => {
    expect(shortAt("00:25")).toBe("0:25");
    expect(shortAt("33:05")).toBe("33:05");
    expect(timeUsedText(false, 44.2 * 60_000, 45 * 60_000)).toBe("44 of 45 min");
    expect(timeUsedText(false, 46 * 60_000, 45 * 60_000)).toBe("45 of 45 min");
    expect(timeUsedText(true, 50 * 60_000, 45 * 60_000)).toBe("50 min");
  });
});

describe("redoNote", () => {
  const now = new Date(2026, 11, 23, 10);

  it("names a later day, and calls a day that has come due", () => {
    expect(redoNote("2026-12-30", now)).toEqual({ due: false, text: "This problem comes back as a redo on 30 December." });
    expect(redoNote("2026-12-23", now).due).toBe(true);
    expect(redoNote("2026-12-01", now)).toEqual({ due: true, text: "This problem is due for a redo." });
  });
});
