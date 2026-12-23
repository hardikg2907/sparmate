import { describe, expect, it } from "vitest";
import type { ProblemSummary, SessionHistoryItem } from "../../shared/types";
import { shortTitle, standingOf } from "./standing";

const NOW = new Date(2026, 10, 12, 10);
const problem = (over: Partial<ProblemSummary> = {}): ProblemSummary => ({
  id: "p",
  track: "hld",
  title: "Rate Limiter",
  difficulty: "medium",
  tags: [],
  trackerMark: "[ ]",
  lastAttempt: null,
  summary: "",
  badge: null,
  custom: false,
  ...over,
});
const round = (over: Partial<SessionHistoryItem> = {}): SessionHistoryItem => ({
  id: "s",
  problemId: "p",
  title: "Rate Limiter",
  track: "hld",
  mode: "interview",
  createdAt: "2026-11-11T10:00:00.000Z",
  status: "paused",
  verdict: null,
  pause: { reason: "away", timeLeftMs: 18 * 60_000 },
  notesSaved: false,
  ...over,
});
const passed = { sessionId: "s", date: "2026-10-22", mode: "interview", verdict: "hire" } as const;

describe("standingOf", () => {
  it("says nothing about a problem nobody has tried", () => {
    expect(standingOf(problem(), [], NOW)).toBeNull();
  });
  it("shows the time left of an open round before a due redo", () => {
    expect(standingOf(problem({ badge: "redo", trackerMark: "[~]" }), [round()], NOW)).toEqual({ kind: "open", label: "18 min left" });
  });
  it("shows no time for a guided round, which has no limit", () => {
    expect(standingOf(problem(), [round({ mode: "guided", pause: { reason: "away", timeLeftMs: null } })], NOW)).toEqual({ kind: "open", label: "Paused" });
  });
  it("does not take a gap-practice round for an open attempt", () => {
    expect(standingOf(problem(), [round({ focus: true })], NOW)).toBeNull();
  });
  it("shows a due redo before the earlier pass", () => {
    expect(standingOf(problem({ badge: "redo", lastAttempt: passed }), [], NOW)?.kind).toBe("redo");
  });
  it("dates a pass", () => {
    expect(standingOf(problem({ lastAttempt: passed }), [], NOW)).toEqual({ kind: "passed", label: "Pass, 22 Oct" });
  });
  it("names the day of a redo that is not due yet", () => {
    const later = problem({ trackerMark: "[~]", redoDueOn: "2026-11-15", lastAttempt: { ...passed, verdict: "no_hire" } });
    expect(standingOf(later, [], NOW)).toEqual({ kind: "later", label: "Redo Sun 15 Nov" });
  });
});

describe("shortTitle", () => {
  it("drops only a closing note in brackets", () => {
    expect(shortTitle("Chat/Messaging System (WhatsApp)")).toBe("Chat/Messaging System");
    expect(shortTitle("Rate Limiter")).toBe("Rate Limiter");
    expect(shortTitle("(Untitled)")).toBe("(Untitled)");
  });
});
