import { describe, expect, it } from "vitest";
import type { Scorecard } from "../../shared/types";
import { gapMarks } from "./gapMarks";
import { nextAction, type NextInput } from "./debriefNext";

const gap = (title: string): Scorecard["gaps"][number] => ({ title, severity: "high", whyItMatters: "why", whatGoodLooksLike: "good", teachMinutes: 10 });
const gaps = [gap("Hot keys"), gap("Retries")];
const practised = (...titles: string[]) =>
  gapMarks(gaps, {}, [], Object.fromEntries(titles.map((t) => [t, { sessionId: "20261111-1000-c2-url-shortener-abcd", at: "2026-11-11T10:00:00.000Z" }])));
const next = (over: Partial<NextInput> = {}) => nextAction({ gaps, marks: new Map(), mode: "guided", readiness: "not_yet", ...over });

describe("nextAction", () => {
  it("offers interview mode after a guided round that is ready", () => {
    expect(next({ readiness: "ready" })).toEqual({ kind: "try_interview", button: "Try interview mode" });
  });

  it("offers the most serious gap not practised yet after a guided round that is not ready", () => {
    expect(next({ marks: practised("Hot keys") })).toMatchObject({ kind: "practise_gap", gap: { title: "Retries" } });
  });

  it("goes home when every gap is practised or there is none", () => {
    expect(next({ marks: practised("Hot keys", "Retries") }).kind).toBe("home");
    expect(next({ gaps: [] }).kind).toBe("home");
  });

  it("goes home after an interview round or a guided round without the call", () => {
    expect(next({ mode: "interview", readiness: null }).kind).toBe("home");
    expect(next({ readiness: null }).kind).toBe("home");
  });
});
