import { describe, expect, it } from "vitest";
import type { PublicStepCheck } from "../../shared/types";
import { isUnchecked } from "./steps";

const step = (over: Partial<PublicStepCheck>): PublicStepCheck => ({
  status: "done",
  checkedAt: 0,
  usedImage: false,
  items: [],
  covered: 0,
  partial: 0,
  total: 5,
  ...over,
});

describe("isUnchecked", () => {
  it("holds for a step with no check and for one whose list is held back", () => {
    expect(isUnchecked(undefined)).toBe(true);
    expect(isUnchecked(step({ status: "idle", checkedAt: null, items: [], total: 7 }))).toBe(true);
  });

  it("does not hold once a check has finished, even with nothing covered", () => {
    expect(isUnchecked(step({ checkedAt: 5_000, items: [{ id: "a", label: "x", question: true, state: "missing", source: null, at: null, detail: null }], total: 1 }))).toBe(false);
  });
});
