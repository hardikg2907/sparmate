import { proofKey, type DrillAttempt, type DrillItem } from "../../shared/drills";
import type { Problem } from "../../shared/problem";
import { deepDiveEntries, drillFits, gapTravels, matchDeepDive, variantEntries, variantsFor, type DeepDiveEntry, type VariantEntry } from "./drill-content";

/** Where the next attempt of a queued drill goes: a problem, and a changed constraint of it or null. */
export interface DrillPick {
  problemId: string;
  variant: string | null;
}

type Playable = ReadonlyMap<string, Problem>;
type PickItem = Pick<DrillItem, "id" | "drill" | "gapTitle" | "gapHint" | "originProblemId" | "problemId" | "variant">;
type PickAttempt = Pick<DrillAttempt, "drill" | "problemId" | "variant" | "drillId" | "status">;

/** Whether the item's gap makes sense on this problem. With no origin to compare with, nothing speaks against it. */
function makesSense(item: PickItem, problem: Problem, problems: Playable): boolean {
  const origin = problems.get(item.originProblemId);
  return !origin || gapTravels(item.gapTitle, origin, problem);
}

/**
 * The problems a drill may use for this item: playable problems of its track that have the material for the kind and
 * the things its gap names. A deep dive also needs an entry whose title shares a word with the gap's title, so a repeat
 * never lands on an unrelated topic.
 */
export function pickPool(item: PickItem, problems: Playable): Problem[] {
  return [...problems.values()].filter(
    (p) => drillFits(p, item.drill) && makesSense(item, p, problems) && (item.drill !== "deep_dive" || matchDeepDive(deepDiveEntries(p), item.gapTitle, item.gapHint) !== null),
  );
}

function countedAttempts(item: Pick<DrillItem, "id">, attempts: readonly PickAttempt[]): PickAttempt[] {
  return attempts.filter((a) => a.status === "done" && a.drillId === item.id);
}

/** The deep dive topic an item asks on a problem: the entry whose title matches its gap, or null. */
function topicOf(item: PickItem, problem: Problem): DeepDiveEntry | null {
  return item.drill === "deep_dive" ? matchDeepDive(deepDiveEntries(problem), item.gapTitle, item.gapHint) : null;
}

/** The changed constraints this item may ask on a problem. */
function changesFor(item: PickItem, problem: Problem): VariantEntry[] {
  return variantsFor(problem, item.drill, topicOf(item, problem));
}

/** Whether the saved pick can still be played: the problem is playable, fits the kind and the gap, and a variant is one the item may still ask. */
export function isPickValid(item: PickItem, problems: Playable): boolean {
  const problem = problems.get(item.problemId);
  if (!problem || !drillFits(problem, item.drill) || !makesSense(item, problem, problems)) return false;
  if (item.variant === null) return true;
  return (item.drill === "deep_dive" ? changesFor(item, problem) : variantEntries(problem)).some((e) => e.id === item.variant);
}

/** The last counted attempt of an item, in the order the attempts were saved. */
function lastCounted(item: Pick<DrillItem, "id">, attempts: readonly PickAttempt[]): PickAttempt | undefined {
  return countedAttempts(item, attempts).at(-1);
}

/**
 * Staying on one problem alternates between its proofs: the plain problem and each changed constraint. It takes the
 * one this item used least, a tie going to the last one in brief order, and never the proof of the last counted attempt
 * while another exists.
 */
function stayOn(problem: Problem, item: PickItem, counted: readonly PickAttempt[]): DrillPick {
  const id = problem.meta.id;
  const proofs: (string | null)[] = [null, ...changesFor(item, problem).map((e) => e.id)];
  const here = counted.filter((a) => a.problemId === id);
  const last = counted.at(-1);
  const lastProof = last?.problemId === id ? last.variant : undefined;
  const open = proofs.filter((v) => v !== lastProof);
  let best: string | null = null;
  let bestCount = Number.POSITIVE_INFINITY;
  for (const variant of open.length > 0 ? open : proofs) {
    const count = here.filter((a) => a.variant === variant).length;
    if (count <= bestCount) {
      best = variant;
      bestCount = count;
    }
  }
  return { problemId: id, variant: best };
}

/**
 * Picks the next attempt for a queued drill. The first attempt is the origin problem. Each repeat leaves the problem of
 * the last counted attempt: it takes a problem this item never used, else the one used longest ago, else the one with
 * the fewest finished attempts of this kind, else the lowest id. With nothing else to offer it stays on that problem
 * and alternates between the plain problem and its changed constraints (see `stayOn`). Null when no playable problem
 * fits the drill at all.
 */
export function pickNext(item: PickItem, problems: Playable, attempts: readonly PickAttempt[]): DrillPick | null {
  const counted = countedAttempts(item, attempts);
  const last = counted.at(-1);
  const origin = problems.get(item.originProblemId);
  const originFits = origin !== undefined && drillFits(origin, item.drill);
  if (!last && origin && originFits) return { problemId: origin.meta.id, variant: null };

  const usedAt = new Map<string, number>();
  counted.forEach((a, index) => usedAt.set(a.problemId, index));
  const finished = (id: string) => attempts.filter((a) => a.status === "done" && a.drill === item.drill && a.problemId === id).length;
  const candidates = pickPool(item, problems)
    .filter((p) => p.meta.id !== last?.problemId)
    .sort((a, b) => {
      const ua = usedAt.get(a.meta.id) ?? -1;
      const ub = usedAt.get(b.meta.id) ?? -1;
      return ua - ub || finished(a.meta.id) - finished(b.meta.id) || a.meta.id.localeCompare(b.meta.id);
    });
  const first = candidates[0];
  if (first) return { problemId: first.meta.id, variant: null };

  const lastProblem = last ? problems.get(last.problemId) : undefined;
  const stay = lastProblem && makesSense(item, lastProblem, problems) ? lastProblem : originFits ? origin : undefined;
  if (stay && drillFits(stay, item.drill)) return stayOn(stay, item, counted);
  const any = [...problems.values()].filter((p) => drillFits(p, item.drill)).sort((a, b) => a.meta.id.localeCompare(b.meta.id))[0];
  return any ? { problemId: any.meta.id, variant: null } : null;
}

/** True when the next pick asks a proof the item has not earned yet: `earned` holds its ready proofs and the one just played. */
export function canVaryFrom(pick: DrillPick | null, earned: readonly string[]): boolean {
  return pick !== null && !earned.includes(proofKey(pick.problemId, pick.variant));
}

/**
 * Picks again for every open item whose saved pick can no longer be played, or that repeats the proof of its last
 * counted attempt while the picker can offer another. Returns whether anything changed.
 */
export function repickStale(items: DrillItem[], attempts: readonly PickAttempt[], problems: Playable): boolean {
  let changed = false;
  for (const item of items) {
    if (item.status !== "open") continue;
    // A conversation still open on the saved pick is answered on it, so the pick waits until that attempt ends.
    if (attempts.some((a) => a.status === "open" && a.drillId === item.id && a.problemId === item.problemId && a.variant === item.variant)) continue;
    const last = lastCounted(item, attempts);
    const repeats = last !== undefined && proofKey(last.problemId, last.variant) === proofKey(item.problemId, item.variant);
    if (isPickValid(item, problems) && !repeats) continue;
    const pick = pickNext(item, problems, attempts);
    if (!pick || (pick.problemId === item.problemId && pick.variant === item.variant)) continue;
    item.problemId = pick.problemId;
    item.variant = pick.variant;
    changed = true;
  }
  return changed;
}
