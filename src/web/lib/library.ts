import { DRILL_INFO, type DrillPoint, type GymDrillRow, type GymSummary } from "../../shared/drills";
import { scoredRounds, trackSkillRows, type SkillRow } from "../../shared/progress";
import { ROUND_TYPE_IDS, isTrack, type Track } from "../../shared/roundTypes";
import { isFresh, isOpenRound, selectToday } from "../../shared/today";
import type { ProblemSummary, SessionHistoryItem } from "../../shared/types";
import { planIndex, type DayKind } from "../../shared/week";
import { dayMonth, parseDay, weekday } from "./dates";
import { openStanding, standingOf, type Standing } from "./standing";
import { attemptBadge } from "./verdict";

export type LibraryFilter = "all" | "fresh" | "redo" | "mine";

export const FILTER_LABEL: Record<LibraryFilter, string> = { all: "All", fresh: "Not tried", redo: "Redo", mine: "My questions" };

export interface LibraryRow {
  problem: ProblemSummary;
  standing: Standing | null;
  /** The round that is still open on this problem, which is the way back in. */
  openId: string | null;
}

export interface LibraryGroup {
  id: "again" | "fresh" | "passed";
  label: string;
  rows: LibraryRow[];
}

/** The open round of a problem, newest first. */
export function openRoundFor(problemId: string, history: readonly SessionHistoryItem[]): SessionHistoryItem | undefined {
  return history.filter((h) => h.problemId === problemId && isOpenRound(h)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

export function libraryRow(problem: ProblemSummary, history: readonly SessionHistoryItem[], now: Date): LibraryRow {
  const open = openRoundFor(problem.id, history);
  // A gap round leaves no standing of its own, but it still blocks a second round, so it shows as open.
  return { problem, openId: open?.id ?? null, standing: open ? openStanding(open, now) : standingOf(problem, history, now) };
}

const AGAIN_ORDER = { open: 0, redo: 1, later: 2, passed: 3 } as const;

/** The rows of one round type, grouped by what to do with them. A group with no rows is left out. */
export function libraryGroups(problems: readonly ProblemSummary[], history: readonly SessionHistoryItem[], track: Track, filter: LibraryFilter, now: Date): LibraryGroup[] {
  const rows = problems.filter((p) => (filter === "mine" ? p.custom : p.track === track)).map((p) => libraryRow(p, history, now));
  const again = rows
    .filter((r) => r.standing !== null && r.standing.kind !== "passed")
    .sort((a, b) => AGAIN_ORDER[a.standing?.kind ?? "later"] - AGAIN_ORDER[b.standing?.kind ?? "later"]);
  const redo = again.filter((r) => r.standing?.kind === "redo" || (r.standing?.kind === "later" && r.problem.progress === "partly"));
  const groups: LibraryGroup[] = [
    { id: "again", label: "Pick up again", rows: filter === "redo" ? redo : filter === "fresh" ? [] : again },
    { id: "fresh", label: "Not tried", rows: filter === "redo" ? [] : rows.filter((r) => r.standing === null) },
    { id: "passed", label: "Passed", rows: filter === "redo" || filter === "fresh" ? [] : rows.filter((r) => r.standing?.kind === "passed") },
  ];
  return groups.filter((g) => g.rows.length > 0);
}

/** How many of a type's listed problems have been tried. Questions the candidate added are not part of the set. */
export function doneCount(problems: readonly ProblemSummary[], track: Track): { done: number; total: number } {
  const listed = problems.filter((p) => !p.custom && p.track === track);
  return { done: listed.filter((p) => !isFresh(p)).length, total: listed.length };
}

/** "Not yet, 3 Nov", or "Tried 3 Nov" when the try has no result. */
export function lastResultText(problem: Pick<ProblemSummary, "lastAttempt">): string | null {
  const last = problem.lastAttempt;
  if (!last) return null;
  const badge = attemptBadge(last);
  return badge ? `${badge.label}, ${dayMonth(last.date)}` : `Tried ${dayMonth(last.date)}`;
}

/** The type the weekly plan has for today, or the first type on any other kind of day. */
export function plannedType(plan: readonly DayKind[], now: Date): Track {
  const kind = plan[planIndex(now)];
  return isTrack(kind) ? kind : ROUND_TYPE_IDS[0];
}

export interface NextUp {
  problem: ProblemSummary;
  label: "Planned today" | "Next" | "Unfinished round" | "Redo due";
}

/**
 * The problem a type offers before the candidate picks one. On its planned day it matches what Today offers, so the two
 * pages never disagree; on other days a new problem comes first, then an open round, then a due redo.
 */
export function nextUp(problems: readonly ProblemSummary[], history: readonly SessionHistoryItem[], track: Track, plan: readonly DayKind[], now: Date): NextUp | null {
  const mine = problems.filter((p) => p.track === track);
  const find = (id: string) => mine.find((p) => p.id === id);
  const planned = plan[planIndex(now)] === track;
  if (planned) {
    const { hero } = selectToday({ now, plan, problems, history });
    if (hero.kind === "resume") {
      const problem = find(hero.round.item.problemId);
      if (problem) return { problem, label: "Unfinished round" };
    }
    if (hero.kind === "problem" && hero.problem.track === track) return { problem: hero.problem, label: hero.reason === "redo" ? "Redo due" : "Planned today" };
  }
  const open = history.filter((h) => isOpenRound(h) && h.track === track).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const fresh = mine.filter((p) => isFresh(p) && !p.custom && !open.some((h) => h.problemId === p.id));
  const next = fresh.find((p) => p.badge === "next") ?? fresh[0];
  if (next) return { problem: next, label: planned ? "Planned today" : "Next" };
  const resumed = open.map((h) => find(h.problemId)).find(Boolean);
  if (resumed) return { problem: resumed, label: "Unfinished round" };
  const redo = mine.find((p) => p.badge === "redo");
  return redo ? { problem: redo, label: "Redo due" } : null;
}

/** The type a queued drill trains. A drill that serves several types takes the type of its problem. */
export function drillTrack(row: Pick<GymDrillRow, "drill" | "problemId">, gym: GymSummary, problems: readonly ProblemSummary[]): Track | null {
  const tracks = DRILL_INFO[row.drill].tracks;
  if (tracks.length === 1) return tracks[0] ?? null;
  return (problems.find((p) => p.id === row.problemId) ?? gym.problems.find((p) => p.id === row.problemId))?.track ?? null;
}

export function dueDrills(gym: GymSummary | null, track: Track, problems: readonly ProblemSummary[]): GymDrillRow[] {
  return gym ? gym.queue.filter((r) => r.due && drillTrack(r, gym, problems) === track) : [];
}

/** Redos and drills of one type that are due now. */
export function dueCount(track: Track, problems: readonly ProblemSummary[], history: readonly SessionHistoryItem[], gym: GymSummary | null, now: Date): number {
  const redos = problems.filter((p) => p.track === track && libraryRow(p, history, now).standing?.kind === "redo").length;
  return redos + dueDrills(gym, track, problems).length;
}

/** "Today", or "Since Saturday" for a drill that has waited. */
export function drillWhen(dueOn: string, today: string): { label: string; overdue: boolean } {
  if (dueOn >= today) return { label: "Today", overdue: false };
  const days = Math.round((parseDay(today).getTime() - parseDay(dueOn).getTime()) / 86_400_000);
  return { label: `Since ${days < 7 ? weekday(parseDay(dueOn)) : dayMonth(dueOn)}`, overdue: true };
}

/** The skills of one type, as Progress measures them, and the one that is lowest, if any is below the others. */
export function typeSkills(history: readonly SessionHistoryItem[], track: Track, points: readonly DrillPoint[], now: Date): { rows: SkillRow[]; weakId: string | null } {
  const mine = history.filter((h) => h.track === track);
  const { rows } = trackSkillRows(mine, track, scoredRounds(mine).mode, points, now);
  const levels = rows.map((r) => r.level);
  const lowest = Math.min(...levels);
  const weak = lowest < Math.max(...levels) ? rows.find((r) => r.level === lowest) : undefined;
  return { rows, weakId: weak?.id ?? null };
}
