import { STEP_END_NOTE } from "../../shared/phases";
import type { TranscriptEntry } from "../../shared/types";

export interface PlanPhase {
  id: string;
  label: string;
  minutes: number;
}

const MIN = 60_000;

/** Round time, in milliseconds, at which each phase is planned to start and end. */
export function planWindows(plan: readonly PlanPhase[]): { id: string; startMs: number; endMs: number }[] {
  let at = 0;
  return plan.map((phase) => {
    const startMs = at;
    at += phase.minutes * MIN;
    return { id: phase.id, startMs, endMs: at };
  });
}

export interface StepPace {
  /** Time left until the planned end of the step, never negative. */
  leftMs: number;
  /** Time past that end. Less than a second still counts as on plan. */
  overMs: number;
  next: PlanPhase | null;
  /** What the next step has if the person moves now. */
  nextLeftMs: number;
}

/**
 * How the step the person is in stands against the plan. Ends are cumulative, so minutes saved earlier roll forward,
 * and a person who skips ahead is not late.
 */
export function stepPace(plan: readonly PlanPhase[], currentPhase: string, roundMs: number): StepPace | null {
  const windows = planWindows(plan);
  const index = windows.findIndex((w) => w.id === currentPhase);
  const window = windows[index];
  if (!window) return null;
  const past = roundMs - window.endMs;
  const nextWindow = windows[index + 1];
  return {
    leftMs: Math.max(0, -past),
    overMs: past >= 1000 ? past : 0,
    next: plan[index + 1] ?? null,
    nextLeftMs: nextWindow ? Math.max(0, nextWindow.endMs - roundMs) : 0,
  };
}

/** What was last seen of the round, and the steps that have had their cue. */
export interface CueState {
  step: string | null;
  over: boolean;
  cued: ReadonlySet<string>;
}

export const NO_CUE: CueState = { step: null, over: false, cued: new Set() };

/**
 * Decides whether a step's time has just run out in front of the person: the same step was seen on time and is now
 * over. So a step already over when the page opened, or when it was returned to, stays silent. The last step has
 * nowhere to go and is never cued. While the round is not running nothing is recorded.
 */
export function observeStep(state: CueState, seen: { step: string; pace: StepPace | null; running: boolean }): { state: CueState; cue: boolean } {
  const { step, pace, running } = seen;
  if (!running || !pace) return { state, cue: false };
  const over = pace.overMs > 0 && pace.next !== null;
  const cue = over && state.step === step && !state.over && !state.cued.has(step);
  return { state: { step, over, cued: cue ? new Set([...state.cued, step]) : state.cued }, cue };
}

/**
 * The interviewer's lines that said a step's time was used. The server marks each with a hidden note written right
 * after it, which is the only trace a reply to the clock leaves.
 */
export function nudgeIds(transcript: readonly TranscriptEntry[]): Set<string> {
  const ids = new Set<string>();
  let before: TranscriptEntry | undefined;
  for (const item of transcript) {
    if (item.channel !== "interview") continue;
    if (item.hidden && item.kind === "clock" && item.text.startsWith(STEP_END_NOTE) && before?.role === "interviewer") ids.add(before.id);
    before = item;
  }
  return ids;
}

/** Only an interview round is held to its plan; a guided or gap-practice round has no pace to be behind. */
export function isTimedRound(round: { mode: "interview" | "guided"; focus: unknown }): boolean {
  return round.mode === "interview" && !round.focus;
}
