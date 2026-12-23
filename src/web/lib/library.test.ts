import { describe, expect, it } from "vitest";
import type { GymSummary } from "../../shared/drills";
import type { ProblemSummary, SessionHistoryItem } from "../../shared/types";
import { doneCount, drillWhen, dueCount, lastResultText, libraryGroups, nextUp, openRoundFor, plannedType, typeSkills } from "./library";

function problem(id: string, extra: Partial<ProblemSummary> = {}): ProblemSummary {
  return { id, track: "hld", title: id, difficulty: "medium", tags: [], trackerMark: "[ ]", lastAttempt: null, summary: "", badge: null, custom: false, ...extra };
}
const attempt = { sessionId: "s", date: "2026-11-01", mode: "interview" as const, verdict: null };
const open = (problemId: string, extra: Partial<SessionHistoryItem> = {}): SessionHistoryItem => ({
  id: `r-${problemId}`,
  problemId,
  title: problemId,
  track: "hld",
  mode: "interview",
  createdAt: "2026-11-02T10:00:00.000Z",
  status: "paused",
  verdict: null,
  pause: null,
  notesSaved: false,
  ...extra,
});

const now = new Date(2026, 10, 12, 10);
const catalog = [
  problem("a"),
  problem("b"),
  problem("c", { trackerMark: "[~]", badge: "redo", lastAttempt: attempt }),
  problem("d", { trackerMark: "[x]", lastAttempt: attempt }),
  problem("later", { trackerMark: "[~]", redoDueOn: "2026-11-25", lastAttempt: attempt }),
  problem("e", { track: "lld" }),
  problem("mine", { custom: true, trackerMark: null, track: "lld" }),
];
const shape = (groups: ReturnType<typeof libraryGroups>) => groups.map((g) => [g.label, g.rows.map((r) => r.problem.id)]);

describe("libraryGroups", () => {
  it("groups a type by what to do next, with an open round first", () => {
    expect(shape(libraryGroups(catalog, [open("b")], "hld", "all", now))).toEqual([
      ["Pick up again", ["b", "c", "later"]],
      ["Not tried", ["a"]],
      ["Passed", ["d"]],
    ]);
  });

  it("narrows to what each filter asks for", () => {
    expect(shape(libraryGroups(catalog, [open("b")], "hld", "redo", now))).toEqual([["Pick up again", ["c", "later"]]]);
    expect(shape(libraryGroups(catalog, [], "hld", "fresh", now))).toEqual([["Not tried", ["a", "b"]]]);
  });

  it("keeps a custom question in its type under All, and lists every one under My questions", () => {
    expect(shape(libraryGroups(catalog, [], "lld", "all", now))).toEqual([["Not tried", ["e", "mine"]]]);
    expect(shape(libraryGroups(catalog, [], "hld", "mine", now))).toEqual([["Not tried", ["mine"]]]);
  });

  it("shows a gap round as open, so no second round is offered beside it", () => {
    const [again] = libraryGroups(catalog, [open("a", { focus: true })], "hld", "all", now);
    expect(again?.rows[0]).toMatchObject({ openId: "r-a", standing: { kind: "open" } });
  });
});

describe("counts", () => {
  it("counts the tried problems of the listed set only", () => {
    expect(doneCount(catalog, "hld")).toEqual({ done: 3, total: 5 });
    expect(doneCount(catalog, "lld")).toEqual({ done: 0, total: 1 });
  });

  it("adds due redos and due drills of the type, and a shared drill goes to its problem's type", () => {
    const row = (drill: "capacity" | "tradeoff", problemId: string) => ({ drill, problemId, due: true });
    const gym = { queue: [row("capacity", "a"), row("tradeoff", "e"), { ...row("capacity", "b"), due: false }], problems: [] } as unknown as GymSummary;
    expect(dueCount("hld", catalog, [], gym, now)).toBe(2);
    expect(dueCount("lld", catalog, [], gym, now)).toBe(1);
    expect(dueCount("hld", catalog, [], null, now)).toBe(1);
  });
});

describe("nextUp", () => {
  const plan = ["hld", "hld", "hld", "hld", "hld", "hld", "hld"] as const;
  const other = ["lld", "lld", "lld", "lld", "lld", "lld", "lld"] as const;

  it("calls the problem planned on the type's day, and next on any other day", () => {
    expect(nextUp(catalog, [], "hld", plan, now)).toMatchObject({ label: "Planned today", problem: { id: "a" } });
    expect(nextUp(catalog, [], "hld", other, now)).toMatchObject({ label: "Next", problem: { id: "a" } });
  });

  it("offers an open round or a due redo when nothing is new", () => {
    const tried = catalog.filter((p) => p.lastAttempt);
    expect(nextUp(tried, [open("d")], "hld", other, now)).toMatchObject({ label: "Unfinished round", problem: { id: "d" } });
    expect(nextUp(tried, [], "hld", other, now)).toMatchObject({ label: "Redo due", problem: { id: "c" } });
    expect(nextUp([], [], "hld", other, now)).toBeNull();
  });

  it("opens the type the plan has today", () => {
    expect(plannedType(other, now)).toBe("lld");
    expect(plannedType(["rest", "rest", "rest", "rest", "rest", "rest", "rest"], now)).toBe("hld");
  });
});

describe("text", () => {
  it("gives the last try's own result and day", () => {
    const guided = { ...attempt, mode: "guided" as const, readiness: "not_yet" as const, date: "2026-11-03" };
    expect(lastResultText(problem("p", { lastAttempt: guided }))).toBe("Not yet, 3 Nov");
    expect(lastResultText(problem("q", { lastAttempt: attempt }))).toBe("Tried 1 Nov");
    expect(lastResultText(problem("a"))).toBeNull();
  });

  it("names the day an overdue drill fell due", () => {
    expect(drillWhen("2026-11-08", "2026-11-08")).toEqual({ label: "Today", overdue: false });
    expect(drillWhen("2026-11-07", "2026-11-08")).toEqual({ label: "Since Saturday", overdue: true });
    expect(drillWhen("2026-10-31", "2026-11-12")).toEqual({ label: "Since 31 Oct", overdue: true });
  });

  it("finds the open round of a problem", () => {
    expect(openRoundFor("a", [open("a"), open("b")])?.id).toBe("r-a");
    expect(openRoundFor("z", [open("a")])).toBeUndefined();
  });
});

describe("typeSkills", () => {
  const scored = (id: string, track: "hld" | "lld", scores: [string, number][]): SessionHistoryItem =>
    open(id, { id, track, status: "debriefed", scores: scores.map(([key, score]) => ({ id: key, name: key, score })) });

  it("reads only the type's rounds and marks the lowest skill", () => {
    const history = [
      scored("a", "hld", [
        ["depth", 2],
        ["design", 3],
      ]),
      scored("e", "lld", [["edges", 1]]),
    ];
    const skills = typeSkills(history, "hld", [], now);
    expect(skills.rows.map((r) => r.id)).toEqual(["depth", "design"]);
    expect(skills.weakId).toBe("depth");
  });

  it("marks nothing when no skill is below the others", () => {
    expect(
      typeSkills(
        [
          scored("a", "hld", [
            ["depth", 3],
            ["design", 3],
          ]),
        ],
        "hld",
        [],
        now,
      ).weakId,
    ).toBeNull();
    expect(typeSkills([], "hld", [], now)).toEqual({ rows: [], weakId: null });
  });
});
