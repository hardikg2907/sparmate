import type { Mode } from "../../shared/phases";
import { VERDICTS, type Readiness, type Verdict } from "../../shared/types";
import { VERDICT_TONE, type Tone } from "./format";

/**
 * What each verdict is called on screen. The stored values (`hire` and the
 * rest) are the judge's own terms and stay as they are; every place that shows a verdict reads its words from here.
 */
export const VERDICT_LABEL: Record<Verdict, string> = {
  strong_hire: "Strong pass",
  hire: "Pass",
  lean_no_hire: "Close, not yet",
  no_hire: "Not yet",
};

export const READINESS_LABEL: Record<Readiness["call"], string> = { ready: "Ready", not_yet: "Not yet" };

/**
 * The badge for a past attempt. A guided round that has a readiness call shows it instead of a hire verdict; one
 * saved before the call existed keeps its verdict.
 */
export function attemptBadge(a: { mode: Mode; verdict: Verdict | null; readiness?: Readiness["call"] | null; focus?: boolean }): { label: string; tone: Tone } | null {
  if (a.mode === "guided" && a.readiness) {
    const ready = a.readiness === "ready";
    // A gap round is held to one step, so its pass says nothing about being ready for a whole interview.
    return { label: ready && a.focus ? "Gap passed" : READINESS_LABEL[a.readiness], tone: ready ? "good" : "warn" };
  }
  return a.verdict ? { label: VERDICT_LABEL[a.verdict], tone: VERDICT_TONE[a.verdict] } : null;
}

export function isVerdict(value: string): value is Verdict {
  return (VERDICTS as readonly string[]).includes(value);
}
