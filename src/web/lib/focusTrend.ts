import { DRILL_INFO, drillSkill, type DrillPoint } from "../../shared/drills";
import type { Mode, Track } from "../../shared/phases";
import { scoredRounds, skillRows, type SkillRow } from "../../shared/progress";
import type { SessionHistoryItem } from "../../shared/types";

/** The skill's score in each of the newest scored rounds, oldest first, for a small trend line. */
export function focusTrend(history: readonly SessionHistoryItem[], skillId: string, count = 5): number[] {
  const { rounds } = scoredRounds(history);
  return rounds
    .slice(0, count)
    .map((r) => r.scores?.find((s) => s.id === skillId)?.score)
    .filter((s): s is number => s !== undefined)
    .reverse();
}

/** The skill rows of one round type. A drill point carries no type, so it counts where its kind trains that skill. */
export function trackSkillRows(history: readonly SessionHistoryItem[], track: Track, mode: Mode, points: readonly DrillPoint[], now: Date): { rows: SkillRow[]; rounds: number } {
  return skillRows(
    history.filter((h) => h.track === track),
    mode,
    points.filter((p) => DRILL_INFO[p.kind].tracks.includes(track) && drillSkill(p.kind, track) === p.skill),
    now,
  );
}
