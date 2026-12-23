import { describe, expect, it } from "vitest";
import { ROUND_TYPES, ROUND_TYPE_IDS } from "./roundTypes";

describe("round type definitions", () => {
  it("lists every type once", () => {
    expect([...ROUND_TYPE_IDS].sort()).toEqual(Object.keys(ROUND_TYPES).sort());
    expect(new Set(ROUND_TYPE_IDS).size).toBe(ROUND_TYPE_IDS.length);
  });

  it.each(ROUND_TYPE_IDS)("%s is complete and consistent", (id) => {
    const type = ROUND_TYPES[id];
    expect(type.id).toBe(id);
    for (const text of [type.label, type.title, type.extensionSection]) expect(text).not.toBe("");
    expect(type.steps.length).toBeGreaterThan(0);
    expect(new Set(type.steps.map((s) => s.id)).size).toBe(type.steps.length);
    expect(type.steps.reduce((sum, s) => sum + s.baseMinutes, 0)).toBe(type.baseMinutes);
    expect(type.extensionLeadMinutes).toBeGreaterThan(0);
    expect(type.extensionLeadMinutes).toBeLessThan(type.baseMinutes);
    // Only a round with a code file can have a step that reads it.
    if (type.workArea === "board") expect(type.steps.filter((s) => s.codeScope)).toEqual([]);
  });
});
