import { describe, expect, it } from "vitest";
import { STEP_END_NOTE } from "../../shared/phases";
import type { TranscriptEntry } from "../../shared/types";
import { NO_CUE, isTimedRound, nudgeIds, observeStep, planWindows, stepPace } from "./plan";

const MIN = 60_000;
const PLAN = [
  { id: "requirements", label: "Requirements", minutes: 5 },
  { id: "entities", label: "Core entities", minutes: 3 },
  { id: "api", label: "API", minutes: 4 },
];

describe("planWindows", () => {
  it("lays the phases end to end", () => {
    expect(planWindows(PLAN)).toEqual([
      { id: "requirements", startMs: 0, endMs: 5 * MIN },
      { id: "entities", startMs: 5 * MIN, endMs: 8 * MIN },
      { id: "api", startMs: 8 * MIN, endMs: 12 * MIN },
    ]);
  });
});

describe("stepPace", () => {
  it("counts down to the planned end of the current step", () => {
    expect(stepPace(PLAN, "entities", 7 * MIN)).toEqual({ leftMs: MIN, overMs: 0, next: PLAN[2], nextLeftMs: 5 * MIN });
  });

  it("reports the time past the planned end and what the next step still has", () => {
    expect(stepPace(PLAN, "requirements", 5 * MIN + 12_000)).toMatchObject({ leftMs: 0, overMs: 12_000, nextLeftMs: 3 * MIN - 12_000 });
  });

  it("treats under a second past the end as on plan", () => {
    expect(stepPace(PLAN, "requirements", 5 * MIN + 999)?.overMs).toBe(0);
  });

  it("rolls saved minutes forward to a step started early", () => {
    expect(stepPace(PLAN, "api", 3 * MIN)).toMatchObject({ leftMs: 9 * MIN, overMs: 0, next: null });
  });

  it("never gives the next step a negative time", () => {
    expect(stepPace(PLAN, "requirements", 20 * MIN)?.nextLeftMs).toBe(0);
  });

  it("is null for a step the plan does not list", () => {
    expect(stepPace(PLAN, "unknown", MIN)).toBeNull();
  });
});

describe("observeStep", () => {
  type Sight = [step: string, roundMs: number, running?: boolean];
  const cues = (sights: Sight[]) => {
    let state = NO_CUE;
    return sights.map(([step, roundMs, running = true]) => {
      const result = observeStep(state, { step, pace: stepPace(PLAN, step, roundMs), running });
      state = result.state;
      return result.cue;
    });
  };
  const END = 5 * MIN;

  it("cues once when the clock passes the end of the step", () => {
    expect(
      cues([
        ["requirements", END - 1000],
        ["requirements", END + 1000],
        ["requirements", END + 2000],
      ]),
    ).toEqual([false, true, false]);
  });

  it("waits out a pause and cues after resume", () => {
    expect(
      cues([
        ["requirements", END - 500],
        ["requirements", END + 1500, false],
        ["requirements", END + 1500],
      ]),
    ).toEqual([false, false, true]);
  });

  it("says nothing for a step that was over when the page opened", () => {
    expect(
      cues([
        ["requirements", END + MIN],
        ["requirements", END + MIN + 1000],
      ]),
    ).toEqual([false, false]);
  });

  it("says nothing for a step opened paused and already over", () => {
    expect(
      cues([
        ["requirements", END + MIN, false],
        ["requirements", END + MIN],
      ]),
    ).toEqual([false, false]);
  });

  it("does not cue on returning to a step that ran out while the person was elsewhere", () => {
    expect(
      cues([
        ["requirements", MIN],
        ["entities", 2 * MIN],
        ["requirements", END + MIN],
      ]),
    ).toEqual([false, false, false]);
  });

  it("does not cue the same step twice", () => {
    expect(
      cues([
        ["requirements", END - 1000],
        ["requirements", END + 1000],
        ["entities", END + 2000],
        ["requirements", END - 1000],
        ["requirements", END + 1000],
      ]),
    ).toEqual([false, true, false, false, false]);
  });

  it("cues each step on its own", () => {
    expect(
      cues([
        ["requirements", END - 1000],
        ["requirements", END + 1000],
        ["entities", END + 2000],
        ["entities", 8 * MIN + 1000],
      ]),
    ).toEqual([false, true, false, true]);
  });

  it("never cues the last step", () => {
    expect(
      cues([
        ["api", 12 * MIN - 1000],
        ["api", 12 * MIN + 1000],
      ]),
    ).toEqual([false, false]);
  });
});

describe("nudgeIds", () => {
  const entry = (id: string, role: TranscriptEntry["role"], text: string, extra: Partial<TranscriptEntry> = {}): TranscriptEntry => ({
    id,
    at: 0,
    wall: "",
    channel: "interview",
    role,
    text,
    ...extra,
  });
  const note = entry("n1", "system", `${STEP_END_NOTE} "design"`, { kind: "clock", hidden: true });

  it("finds the line the hidden note follows", () => {
    expect([...nudgeIds([entry("t1", "interviewer", "Go on."), entry("t2", "interviewer", "Time for this step."), note])]).toEqual(["t2"]);
  });

  it("marks nothing when the person spoke last", () => {
    expect(nudgeIds([entry("t1", "interviewer", "Go on."), entry("t2", "candidate", "Sure."), note]).size).toBe(0);
  });
});

describe("isTimedRound", () => {
  it("holds an interview round to its plan", () => {
    expect(isTimedRound({ mode: "interview", focus: null })).toBe(true);
  });

  it("does not hold a guided round to its plan", () => {
    expect(isTimedRound({ mode: "guided", focus: null })).toBe(false);
  });

  it("does not hold a gap-practice round to its plan", () => {
    expect(isTimedRound({ mode: "interview", focus: { title: "t", goodLooksLike: "g" } })).toBe(false);
  });
});
