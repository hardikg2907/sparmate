import type { Mode } from "../../shared/phases";
import type { Readiness, Scorecard } from "../../shared/types";
import { isPractised, type GapMark } from "./gapMarks";

type Gap = Scorecard["gaps"][number];

export type NextAction = { kind: "try_interview"; button: string } | { kind: "practise_gap"; gap: Gap; button: string } | { kind: "home"; button: string };

export interface NextInput {
  /** The gaps, most serious first. */
  gaps: readonly Gap[];
  marks: ReadonlyMap<string, GapMark>;
  mode: Mode;
  /** The readiness call of a guided round; null for an interview round or a guided round saved before the call existed. */
  readiness: Readiness["call"] | null;
}

/**
 * What follows a round once no gap is left to start or to finish: interview mode after a guided "ready", a practice
 * round on the top gap that is not practised yet after "not yet", and home otherwise.
 */
export function nextAction({ gaps, marks, mode, readiness }: NextInput): NextAction {
  if (mode === "guided" && readiness === "ready") return { kind: "try_interview", button: "Try interview mode" };
  const top = gaps.find((g) => !isPractised(marks.get(g.title)));
  if (mode === "guided" && readiness === "not_yet" && top) return { kind: "practise_gap", gap: top, button: "Practise the top gap" };
  return { kind: "home", button: "Back to Today" };
}
