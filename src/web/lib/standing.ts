import { isOpenRound, clockUsedMs } from "../../shared/today";
import type { ProblemSummary, SessionHistoryItem } from "../../shared/types";
import { dayMonth, parseDay, shortDay, wholeMinutes } from "./dates";
import { attemptBadge } from "./verdict";

/** Where a problem stands, in the words every list uses. A problem nobody has tried has no standing and shows nothing. */
export type Standing = { kind: "open" | "redo" | "passed" | "later"; label: string };

/** Clock left in an open round, or null when it has no limit or no saved clock. */
function msLeft(round: SessionHistoryItem, now: Date): number | null {
  if (round.mode === "guided") return null;
  if (round.pause?.timeLeftMs !== null && round.pause?.timeLeftMs !== undefined) return round.pause.timeLeftMs;
  const used = clockUsedMs(round, now.getTime());
  return round.clock && used !== null ? round.clock.durationMs - used : null;
}

export function openStanding(round: SessionHistoryItem, now: Date): Standing {
  const left = msLeft(round, now);
  if (left === null) return { kind: "open", label: round.status === "paused" ? "Paused" : "In progress" };
  return { kind: "open", label: left > 0 ? `${wholeMinutes(left)} min left` : "Time is up" };
}

/** An open round outranks the rest, because it is the way back in; a due redo outranks an earlier pass. */
export function standingOf(problem: ProblemSummary, history: readonly SessionHistoryItem[], now: Date): Standing | null {
  const open = history.filter((h) => h.problemId === problem.id && !h.focus && isOpenRound(h)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (open) return openStanding(open, now);
  if (problem.badge === "redo") return { kind: "redo", label: "Redo due" };
  const last = problem.lastAttempt;
  const badge = last ? attemptBadge(last) : null;
  if (last && badge?.tone === "good") return { kind: "passed", label: `${badge.label}, ${dayMonth(last.date)}` };
  if (problem.trackerMark === "[x]") return { kind: "passed", label: "Done" };
  if (problem.trackerMark === "[~]") return { kind: "later", label: problem.redoDueOn ? `Redo ${shortDay(parseDay(problem.redoDueOn))}` : "Redo later" };
  return last ? { kind: "later", label: `Tried ${dayMonth(last.date)}` } : null;
}

/** "Chat System (WhatsApp)" as "Chat System": a tight row has no room for the note in brackets. */
export function shortTitle(title: string): string {
  return title.replace(/\s*\([^()]*\)\s*$/, "") || title;
}
