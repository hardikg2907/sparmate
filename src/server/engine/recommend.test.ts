import { describe, expect, it } from "vitest";
import type { Problem } from "../../shared/problem";
import type { EarlierMark } from "../study/earlierMarks";
import { buildProblemSummaries, daysBetween } from "./recommend";
import type { SessionSummary } from "./store";

function problem(id: string, track: "hld" | "lld", order: number | null): Problem {
  const custom = order === null;
  return {
    meta: {
      id,
      track,
      title: id,
      difficulty: "easy",
      tags: [],
      ...(order === null ? {} : { order }),
      tracker: custom ? null : { section: track === "hld" ? "### C2. Classic HLD Problems" : "### B3. Applied", bullet: id },
      notesFile: `notes/${id}.md`,
      ...(track === "lld" ? { lldFolder: id } : {}),
    },
    sections: {},
    body: "",
    file: `/x/${id}.md`,
    custom,
  };
}

function session(problemId: string, track: "hld" | "lld", createdAt: string, progress?: SessionSummary["progress"]): SessionSummary {
  return {
    ...(progress ? { progress } : {}),
    id: `x-${problemId}`,
    problemId,
    title: problemId,
    track,
    mode: "interview",
    createdAt,
    status: "debriefed",
    verdict: "hire",
    pause: null,
    notesSaved: false,
  };
}

const problems = [problem("c2-chat", "hld", 2), problem("c2-url", "hld", 1), problem("b3-elevator", "lld", 2), problem("b3-lot", "lld", 1), problem("custom-x", "hld", null)];

const NONE = new Map<string, EarlierMark>();

describe("last attempt", () => {
  it("carries the readiness call of a guided attempt, and null when there is none", () => {
    const attempt = (readiness?: "ready" | "not_yet" | null): SessionSummary => ({
      ...session("c2-url", "hld", "2026-10-28T10:00:00.000Z"),
      mode: "guided",
      ...(readiness === undefined ? {} : { readiness }),
    });
    const last = (h: SessionSummary) => buildProblemSummaries(problems, NONE, [h], "2026-10-29").find((p) => p.id === "c2-url")?.lastAttempt;
    expect(last(attempt("ready"))).toMatchObject({ mode: "guided", readiness: "ready" });
    expect(last(attempt())?.readiness).toBeNull();
  });
});

describe("last attempt day", () => {
  const marks = new Map<string, EarlierMark>([["c2-url", { progress: "partly", date: null }]]);
  const summary = (h: SessionSummary) => buildProblemSummaries(problems, marks, [h], "2026-11-10").find((p) => p.id === "c2-url");

  it("dates a round by the day it ended, so the redo clock starts when the round did not just begin", () => {
    const began = new Date(2026, 9, 25, 23, 0).toISOString();
    const ended = new Date(2026, 9, 27, 9, 0).toISOString();
    expect(summary({ ...session("c2-url", "hld", began), endedAt: ended })).toMatchObject({ lastAttempt: { date: "2026-10-27" }, redoDueOn: "2026-11-03", badge: "redo" });
  });

  it("falls back to the start day for a round with no end time", () => {
    const began = new Date(2026, 9, 25, 23, 0).toISOString();
    expect(summary(session("c2-url", "hld", began))?.lastAttempt?.date).toBe("2026-10-25");
  });
});

describe("recommendation", () => {
  const marks = new Map<string, EarlierMark>([["b3-lot", { progress: "partly", date: "2026-10-25" }]]);
  const find = (id: string, history: SessionSummary[], today: string, earlier = marks) => buildProblemSummaries(problems, earlier, history, today).find((p) => p.id === id);
  const next = (history: SessionSummary[], earlier = marks) =>
    buildProblemSummaries(problems, earlier, history, "2026-10-29")
      .filter((p) => p.badge === "next")
      .map((p) => p.id);

  it("recommends the first new problem of the type after the one played last, in the problems' order", () => {
    expect(next([session("b3-lot", "lld", "2026-10-28T10:00:00.000Z")])).toEqual(["c2-url"]);
    expect(next([session("c2-url", "hld", "2026-10-28T10:00:00.000Z")])).toEqual(["b3-elevator"]);
  });

  it("starts with the first problem of the first type when nothing was played", () => {
    expect(next([], NONE)).toEqual(["c2-url"]);
  });

  it("falls back to the other type when the wanted one has no new problem, and gives exactly one next", () => {
    const lldDone = new Map<string, EarlierMark>([
      ["b3-lot", { progress: "done", date: null }],
      ["b3-elevator", { progress: "done", date: null }],
    ]);
    expect(next([session("c2-chat", "hld", "2026-10-28T10:00:00.000Z")], lldDone)).toEqual(["c2-url"]);
  });

  it("marks an imported partly done problem for redo 7 days after its date", () => {
    expect(find("b3-lot", [], "2026-10-31")).toMatchObject({ progress: "partly", lastAttempt: null, badge: null, redoDueOn: "2026-11-01" });
    expect(find("b3-lot", [], "2026-11-01")?.badge).toBe("redo");
  });

  it("gives no due date to an imported mark with no date and no attempt", () => {
    const undated = new Map<string, EarlierMark>([["b3-lot", { progress: "partly", date: null }]]);
    expect(find("b3-lot", [], "2026-12-01", undated)).toMatchObject({ progress: "partly", redoDueOn: null, badge: null });
  });

  it("counts the redo from the last attempt when there is one", () => {
    expect(find("b3-lot", [session("b3-lot", "lld", "2026-10-30T10:00:00.000Z")], "2026-11-02")).toMatchObject({ redoDueOn: "2026-11-06", badge: null });
  });

  it("brings a partly done round back after the interval, with nothing else done", () => {
    const history = [session("c2-url", "hld", "2026-10-20T10:00:00.000Z", "partly")];
    expect(find("c2-url", history, "2026-10-26")).toMatchObject({ progress: "partly", redoDueOn: "2026-10-27", badge: null });
    expect(find("c2-url", history, "2026-10-27")?.badge).toBe("redo");
  });

  it("brings a question the candidate added back too", () => {
    expect(find("custom-x", [session("custom-x", "hld", "2026-10-20T10:00:00.000Z", "partly")], "2026-10-27")).toMatchObject({ progress: "partly", badge: "redo" });
  });

  it("lets the newest scored round win over an older round and over an imported mark", () => {
    const partly = session("b3-lot", "lld", "2026-10-20T10:00:00.000Z", "partly");
    const done = session("b3-lot", "lld", "2026-10-28T10:00:00.000Z", "done");
    expect(find("b3-lot", [partly, done], "2026-12-01")).toMatchObject({ progress: "done", redoDueOn: null, badge: null });
    expect(find("b3-lot", [done], "2026-12-01")?.progress).toBe("done");
  });

  it("keeps the last score while a newer round has none", () => {
    const scored = session("c2-url", "hld", "2026-10-20T10:00:00.000Z", "partly");
    const open: SessionSummary = { ...session("c2-url", "hld", "2026-10-28T10:00:00.000Z"), status: "live" };
    expect(find("c2-url", [open, scored], "2026-10-29")).toMatchObject({ progress: "partly", redoDueOn: "2026-11-04" });
  });

  it("pushes the due date out after a redo that scored better, and back to a week after a worse one", () => {
    const scored = (createdAt: string, score: number): SessionSummary => ({ ...session("b3-lot", "lld", createdAt, "partly"), scores: [{ id: "k", name: "K", score }] });
    const due = (history: SessionSummary[]) => find("b3-lot", history, "2026-11-12", NONE);
    const first = scored("2026-10-20T10:00:00.000Z", 2);
    expect(due([first])).toMatchObject({ redoDueOn: "2026-10-27", badge: "redo" });
    const better = scored("2026-11-03T10:00:00.000Z", 3);
    expect(due([first, better])).toMatchObject({ redoDueOn: "2026-11-17", badge: null });
    expect(due([first, better, scored("2026-11-04T10:00:00.000Z", 1)])).toMatchObject({ redoDueOn: "2026-11-11", badge: "redo" });
  });

  it("never counts a gap round: not for the standing, the redo clock, the last attempt or the next type", () => {
    const gapRound: SessionSummary = { ...session("b3-lot", "lld", "2026-11-05T10:00:00.000Z", "done"), focus: true };
    expect(find("b3-lot", [gapRound], "2026-11-06")).toMatchObject({ progress: "partly", lastAttempt: null, badge: "redo", redoDueOn: "2026-11-01" });
    expect(next([gapRound])).toEqual(["c2-url"]);
    const real = session("b3-lot", "lld", "2026-10-30T10:00:00.000Z", "partly");
    expect(find("b3-lot", [real, gapRound], "2026-11-06")).toMatchObject({ progress: "partly", lastAttempt: { date: "2026-10-30" } });
  });

  it("lists the built-in problems by type and order, then the added questions", () => {
    const out = buildProblemSummaries(problems, NONE, [], "2026-10-29");
    expect(out.map((p) => p.id)).toEqual(["c2-url", "c2-chat", "b3-lot", "b3-elevator", "custom-x"]);
    expect(out.at(-1)).toMatchObject({ progress: null, badge: null, custom: true });
  });

  it("counts days between dates", () => {
    expect(daysBetween("2026-10-25", "2026-11-01")).toBe(7);
  });
});

describe("openingSummary", () => {
  it("keeps the first sentence of the opening prompt and nothing else", async () => {
    const { openingSummary } = await import("./recommend");
    expect(openingSummary("Design a parking lot. Build it as a running program.\n\nSecond paragraph.")).toBe("Design a parking lot.");
    expect(openingSummary("Let's design `bit.ly`? Where to start.")).toBe("Let's design bit.ly?");
    expect(openingSummary("")).toBe("");
    expect(openingSummary("x".repeat(300)).length).toBeLessThanOrEqual(160);
  });
});
