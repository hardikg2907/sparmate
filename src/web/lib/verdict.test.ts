import { describe, expect, it } from "vitest";
import { VERDICTS } from "../../shared/types";
import { VERDICT_LABEL, attemptBadge } from "./verdict";

describe("verdict wording", () => {
  it("names every verdict in plain words", () => {
    expect(VERDICT_LABEL).toEqual({
      strong_hire: "Strong pass",
      hire: "Pass",
      lean_no_hire: "Close, not yet",
      no_hire: "Not yet",
    });
  });

  it("has a distinct label for each stored value, and no extra keys", () => {
    expect(Object.keys(VERDICT_LABEL).sort()).toEqual([...VERDICTS].sort());
    expect(new Set(Object.values(VERDICT_LABEL)).size).toBe(VERDICTS.length);
  });
});

describe("attemptBadge", () => {
  it("shows a guided round's readiness instead of its hire verdict", () => {
    expect(attemptBadge({ mode: "guided", verdict: "no_hire", readiness: "not_yet" })).toEqual({ label: "Not yet", tone: "warn" });
    expect(attemptBadge({ mode: "guided", verdict: "no_hire", readiness: "ready" })).toEqual({ label: "Ready", tone: "good" });
    expect(attemptBadge({ mode: "guided", verdict: "no_hire", readiness: "ready", focus: true })).toEqual({ label: "Gap passed", tone: "good" });
    expect(attemptBadge({ mode: "guided", verdict: "no_hire", readiness: "not_yet", focus: true })).toEqual({ label: "Not yet", tone: "warn" });
  });

  it("keeps the verdict for an interview round and for a guided round saved before readiness", () => {
    expect(attemptBadge({ mode: "interview", verdict: "hire", readiness: null })).toEqual({ label: "Pass", tone: "good" });
    expect(attemptBadge({ mode: "guided", verdict: "lean_no_hire" })).toEqual({ label: "Close, not yet", tone: "warn" });
    expect(attemptBadge({ mode: "guided", verdict: null })).toBeNull();
  });

  it("ignores a readiness call on an interview round", () => {
    expect(attemptBadge({ mode: "interview", verdict: "hire", readiness: "not_yet" })?.label).toBe("Pass");
  });
});
