import { describe, expect, it } from "vitest";
import { splitAfterSentences } from "./sentences";

const head = (text: string) => splitAfterSentences(text, 2).head;

describe("splitAfterSentences", () => {
  it("cuts after the second sentence and keeps the rest", () => {
    expect(splitAfterSentences("You led well. The depth was thinner! One hint was used.\n\nPractise it.", 2)).toEqual({
      head: "You led well. The depth was thinner!",
      rest: "One hint was used.\n\nPractise it.",
    });
  });

  it("keeps two sentences or fewer whole", () => {
    expect(splitAfterSentences(" Only one. And two. ", 2)).toEqual({ head: "Only one. And two.", rest: "" });
    expect(splitAfterSentences("No full stop", 2)).toEqual({ head: "No full stop", rest: "" });
  });

  it("does not break on an abbreviation, a percentile, a number or a dot in code", () => {
    expect(head("Pick a store, e.g. Redis, early. Then size it. Then stop.")).toBe("Pick a store, e.g. Redis, early. Then size it.");
    expect(head("You gave the p99. and the load of 1.5 million reads. Good. More.")).toBe("You gave the p99. and the load of 1.5 million reads. Good.");
    expect(head("Call `lot. Exit()` once. It frees the spot. More.")).toBe("Call `lot. Exit()` once. It frees the spot.");
  });

  it("keeps a closing quote with its sentence", () => {
    expect(head('You said "which means." Then you moved on. Good.')).toBe('You said "which means." Then you moved on.');
  });
});
