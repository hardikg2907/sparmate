import { ROUND_TYPE_IDS } from "../../shared/roundTypes";
import type { Problem } from "../../shared/problem";
import type { ProblemSummary } from "../../shared/types";
import { isFresh, redoIntervalDays, roundEndedDay } from "../../shared/today";
import type { EarlierMarks } from "../study/earlierMarks";
import { localDate } from "./fsutil";
import type { SessionSummary } from "./store";

export function daysBetween(from: string, to: string): number {
  const parse = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    return Date.UTC(y ?? 1970, (m ?? 1) - 1, day ?? 1);
  };
  return Math.round((parse(to) - parse(from)) / 86_400_000);
}

/** A calendar day plus some days, as YYYY-MM-DD. */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const next = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  return next.toISOString().slice(0, 10);
}

/** The first sentence of the opening prompt: what the candidate hears first, never the hidden sections. */
export function openingSummary(opening: string): string {
  const text = opening.replace(/`/g, "").replace(/\s+/g, " ").trim();
  const end = /[.?!](?=\s|$)/.exec(text);
  const sentence = end ? text.slice(0, end.index + 1) : text;
  return sentence.length > 160 ? `${sentence.slice(0, 157).trimEnd()}…` : sentence;
}

export function buildProblemSummaries(problems: readonly Problem[], earlier: EarlierMarks, history: readonly SessionSummary[], today: string = localDate()): ProblemSummary[] {
  const latestByProblem = new Map<string, SessionSummary>();
  const scoredByProblem = new Map<string, SessionSummary>();
  for (const s of history) {
    // A round that practises one gap is not an attempt at the problem: it must not move the redo clock or the mode.
    if (s.focus) continue;
    const prev = latestByProblem.get(s.problemId);
    if (!prev || s.createdAt > prev.createdAt) latestByProblem.set(s.problemId, s);
    // An open or failed round says nothing about how the problem went, so it leaves the last score standing.
    const scored = scoredByProblem.get(s.problemId);
    if (s.progress && (!scored || s.createdAt > scored.createdAt)) scoredByProblem.set(s.problemId, s);
  }

  const attemptsByProblem = new Map<string, SessionSummary[]>();
  for (const s of history) attemptsByProblem.set(s.problemId, [...(attemptsByProblem.get(s.problemId) ?? []), s]);

  const rows = problems.map((p) => {
    const latest = latestByProblem.get(p.meta.id) ?? null;
    const lastAttempt = latest
      ? {
          sessionId: latest.id,
          date: roundEndedDay(latest) ?? localDate(new Date(latest.createdAt)),
          mode: latest.mode,
          verdict: latest.verdict,
          readiness: latest.readiness ?? null,
        }
      : null;
    const imported = earlier.get(p.meta.id);
    const progress = scoredByProblem.get(p.meta.id)?.progress ?? imported?.progress ?? null;
    let badge: ProblemSummary["badge"] = null;
    let redoDueOn: string | null = null;
    if (progress === "partly") {
      const since = lastAttempt?.date ?? imported?.date;
      if (since) {
        const gap = redoIntervalDays(attemptsByProblem.get(p.meta.id) ?? []);
        redoDueOn = addDays(since, gap);
        if (daysBetween(since, today) >= gap) badge = "redo";
      }
    }
    const summary: ProblemSummary = {
      id: p.meta.id,
      track: p.meta.track,
      title: p.meta.title,
      difficulty: p.meta.difficulty,
      tags: [...p.meta.tags],
      progress,
      summary: openingSummary(p.sections["Opening prompt"] ?? ""),
      lastAttempt,
      redoDueOn,
      badge,
      custom: p.custom,
    };
    return { summary, order: p.meta.order ?? Number.MAX_SAFE_INTEGER };
  });

  const newest = history.filter((h) => !h.focus).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const lastTrack = newest?.track ?? null;
  const fresh = rows
    .filter((r) => isFresh(r.summary) && !r.summary.custom)
    .sort((a, b) => a.order - b.order || ROUND_TYPE_IDS.indexOf(a.summary.track) - ROUND_TYPE_IDS.indexOf(b.summary.track));
  const wanted = lastTrack === null ? null : ROUND_TYPE_IDS[(ROUND_TYPE_IDS.indexOf(lastTrack) + 1) % ROUND_TYPE_IDS.length];
  const next = (wanted ? fresh.find((r) => r.summary.track === wanted) : undefined) ?? fresh[0];
  if (next) next.summary.badge = "next";

  return rows
    .sort(
      (a, b) =>
        Number(a.summary.custom) - Number(b.summary.custom) ||
        ROUND_TYPE_IDS.indexOf(a.summary.track) - ROUND_TYPE_IDS.indexOf(b.summary.track) ||
        a.order - b.order ||
        a.summary.title.localeCompare(b.summary.title),
    )
    .map((r) => r.summary);
}
