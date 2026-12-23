import { ROUND_TYPES, byTrack, type Track } from "./roundTypes";

export type { Track };
export type Mode = "interview" | "guided";

/** How the hidden note after a step-end line starts. The server writes it, and the room finds that line by it. */
export const STEP_END_NOTE = "clock: planned end of phase";

export interface PhaseDef {
  id: string;
  label: string;
  /** Planned minutes when the round runs at its base length (45 for HLD, 90 for LLD). Scaled for other lengths. */
  baseMinutes: number;
  /** One line shown under the phase on the rail. */
  goal: string;
  /**
   * How many checklist items a guided pass needs covered. Most steps need half, so a pass rests on the work the
   * debrief's step card reads; a step whose level bar asks for one of several items needs one, and a step whose
   * items are all essential needs all.
   */
  passNeeds?: "one" | "all";
  /**
   * Which code the step's checklist reads; none when unset. A "step" scope is for steps that write notes in the file
   * before any program exists, so their evidence is only what was written while the step was on the rail.
   */
  codeScope?: "step" | "file";
}

export const HLD_PHASES: readonly PhaseDef[] = ROUND_TYPES.hld.steps;
export const LLD_PHASES: readonly PhaseDef[] = ROUND_TYPES.lld.steps;

export const BASE_MINUTES: Record<Track, number> = byTrack((type) => type.baseMinutes);

/** Minutes before the end at which the interviewer introduces the extension. */
export const EXTENSION_LEAD_MINUTES: Record<Track, number> = byTrack((type) => type.extensionLeadMinutes);

export function phasesFor(track: Track): readonly PhaseDef[] {
  return ROUND_TYPES[track].steps;
}

/**
 * Planned minutes per phase, scaled to the round's real length. The minutes are whole numbers that add up to the round
 * length: each step gets the whole part of its share, and the minutes left over go to the steps with the largest
 * fractions, longer steps first on a tie. Rounding each step on its own would add up to 61 for a 60-minute round. It
 * holds for any round long enough to give every step a minute; the shortest round is 20 minutes.
 */
export function phasePlan(track: Track, durationMin: number): { id: string; label: string; minutes: number }[] {
  const phases = phasesFor(track);
  const total = Math.round(durationMin);
  const base = BASE_MINUTES[track];
  // Integer remainders keep equal fractions equal; in floating point 20 * 60 / 45 and 5 * 60 / 45 differ in the last bit.
  const shares = phases.map((p, i) => ({ i, whole: Math.floor((p.baseMinutes * total) / base), rest: (p.baseMinutes * total) % base, base: p.baseMinutes }));
  const minutes = shares.map((s) => Math.max(1, s.whole));
  let left = total - minutes.reduce((a, b) => a + b, 0);
  // A step already lifted to its one-minute floor holds more than its share, so it takes no leftover minute.
  const byRest = shares.filter((s) => s.whole >= 1).sort((a, b) => b.rest - a.rest || b.base - a.base || a.i - b.i);
  for (let k = 0; left > 0 && byRest.length > 0; k = (k + 1) % byRest.length, left -= 1) minutes[byRest[k]!.i]! += 1;
  return phases.map((p, i) => ({ id: p.id, label: p.label, minutes: minutes[i] ?? 1 }));
}

export function isPhaseOf(track: Track, phase: string): boolean {
  return phasesFor(track).some((p) => p.id === phase);
}

/**
 * A round's saved step timing with the plan of today's rule. A round scored before the plan added up to the round
 * length keeps its real times but would otherwise show the old planned minutes, so every reader gets the same plan
 * that a new round of that length has. A step the plan does not list keeps what was saved.
 */
export function withCurrentPlan<T extends { phase: string; plannedMinutes: number }>(timing: readonly T[], track: Track, durationMin: number): T[] {
  const planned = new Map(phasePlan(track, durationMin).map((p) => [p.id, p.minutes]));
  return timing.map((row) => ({ ...row, plannedMinutes: planned.get(row.phase) ?? row.plannedMinutes }));
}
