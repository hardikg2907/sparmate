import { levelConfig, type LevelId } from "../../shared/levels";
import type { PublicSession, Scorecard } from "../../shared/types";
import { parseDay } from "./dates";
import { VERDICT_LABEL } from "./verdict";

type CardVerdict = Scorecard["verdict"];

const nonEmpty = (value: string | undefined, fallback: string): string => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
};

/** The level names the round was judged at; a card saved without them falls back to the session's level (or default). */
export function levelNames(verdict: CardVerdict, level?: LevelId): { target: string; stretch: string; below: string } {
  const fallback = levelConfig(level);
  return {
    target: nonEmpty(verdict.targetLevel, fallback.targetLabel),
    stretch: nonEmpty(verdict.stretchLevel, fallback.stretchLabel),
    below: nonEmpty(verdict.belowLevel, fallback.belowLabel ?? ""),
  };
}

/** A level name inside a sentence. An ordinary word loses its capital; a code such as "SDE-2" keeps it. */
export function levelWord(name: string): string {
  return /^[A-Z][a-z]+(-[a-z]+)*\+?$/.test(name) ? name.toLowerCase() : name;
}

const passes = (call: CardVerdict["sde2"] | undefined) => call === "hire" || call === "strong_hire";
const sameLevel = (a: string, b: string) => a.replace(/[\s-]/g, "").toLowerCase() === b.replace(/[\s-]/g, "").toLowerCase();

/**
 * One line for a round that missed its target, naming the highest level it still passes. A card saved without a
 * lower-level call says nothing, and so does one whose lower level is the target itself.
 */
export function highestLevelLine(verdict: CardVerdict, level?: LevelId): string | null {
  if (verdict.below === undefined || passes(verdict.sde2)) return null;
  const { target, stretch, below } = levelNames(verdict, level);
  if (!below || sameLevel(below, target)) return null;
  if (passes(verdict.senior)) return `The highest level you pass is ${levelWord(stretch)}.`;
  if (passes(verdict.below)) return `The highest level you pass is ${levelWord(below)}.`;
  return `You do not pass at ${levelWord(below)} or above.`;
}

/**
 * The result as one phrase: readiness for a guided round that has the call, else the verdict at the target level. A
 * gap round is held to one step, so it names the gap and not the whole interview.
 */
export function resultHeadline(scorecard: Pick<Scorecard, "verdict" | "readiness">, level?: LevelId, gapRound = false): string {
  const { readiness, verdict } = scorecard;
  if (readiness && gapRound) return readiness.call === "ready" ? "You passed this gap" : "This gap is not passed yet";
  if (readiness) return readiness.call === "ready" ? "Ready for interview mode" : "Not ready for interview mode yet";
  return `${VERDICT_LABEL[verdict.sde2]} at ${levelWord(levelNames(verdict, level).target)}`;
}

/** The line under the scores: what the bar is, and for an interview round how the stretch level went. */
export function barLine(scorecard: Pick<Scorecard, "verdict" | "readiness">, level?: LevelId): string {
  const { target, stretch } = levelNames(scorecard.verdict, level);
  const bar = `A 3 meets the ${levelWord(target)} bar.`;
  return scorecard.readiness ? bar : `${bar} For ${levelWord(stretch)}: ${VERDICT_LABEL[scorecard.verdict.senior].toLowerCase()}.`;
}

/** Weakest first; equal scores keep the rubric's order. */
export function byScore<T extends { score: number }>(dimensions: readonly T[]): T[] {
  return [...dimensions].sort((a, b) => a.score - b.score);
}

/** A round time such as "07:00" or "95:30" in milliseconds, or null when it is not one. */
function clockMs(at: string): number | null {
  if (!/^\d+(:\d{2}){1,2}$/.test(at.trim())) return null;
  return at.split(":").reduce((total, part) => total * 60 + Number(part), 0) * 1000;
}

type Moment = Scorecard["timeline"][number];
type History = PublicSession["phaseHistory"];

/**
 * Each key moment under the step that was running at its time. A moment from a step that is not listed goes to the
 * listed step nearest in time, and one with no readable time goes to the last step, so none is lost.
 */
export function momentsByStep(timeline: readonly Moment[], steps: readonly string[], history: History): Map<string, Moment[]> {
  const out = new Map<string, Moment[]>();
  const last = steps.at(-1);
  if (last === undefined) return out;
  const spans: { phase: string; from: number; to: number }[] = [];
  let phase = steps[0]!;
  let from = 0;
  for (const entry of history) {
    if (entry.at > from) spans.push({ phase, from, to: entry.at });
    phase = entry.phase;
    from = Math.max(from, entry.at);
  }
  spans.push({ phase, from, to: Number.POSITIVE_INFINITY });
  const listed = spans.filter((span) => steps.includes(span.phase));
  for (const moment of timeline) {
    const at = clockMs(moment.at);
    let step = last;
    if (at !== null) {
      let nearest = Number.POSITIVE_INFINITY;
      for (const span of listed) {
        const distance = at < span.from ? span.from - at : at >= span.to ? at - span.to + 1 : 0;
        if (distance < nearest) {
          nearest = distance;
          step = span.phase;
        }
      }
    }
    out.set(step, [...(out.get(step) ?? []), moment]);
  }
  return out;
}

/** "00:25" as "0:25". */
export function shortAt(at: string): string {
  return at.replace(/^0(\d)/, "$1");
}

/** "44 of 45 min" for an interview round, "44 min" for a guided one, which has no limit. */
export function timeUsedText(guided: boolean, roundMs: number, durationMs: number): string {
  const minutes = (ms: number) => Math.round(ms / 60_000);
  return guided ? `${minutes(roundMs)} min` : `${minutes(Math.min(roundMs, durationMs))} of ${minutes(durationMs)} min`;
}

const REDO_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });

/** What to say about the redo of a problem, from the day it falls due. */
export function redoNote(redoDueOn: string, now = new Date()): { due: boolean; text: string } {
  const day = parseDay(redoDueOn);
  return day.getTime() <= now.getTime()
    ? { due: true, text: "This problem is due for a redo." }
    : { due: false, text: `This problem comes back as a redo on ${REDO_DAY.format(day)}.` };
}
