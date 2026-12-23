import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("keeps a text colour and a scale size together", () => {
    expect(cn("text-muted-foreground text-ui")).toBe("text-muted-foreground text-ui");
  });

  it("lets a later size or colour win over an earlier one", () => {
    expect(cn("text-ui text-foreground", "text-body text-primary")).toBe("text-body text-primary");
  });

  it("drops falsy parts", () => {
    expect(cn("a", false, null, undefined, "b")).toBe("a b");
  });

  it("lets a later animation duration win, per state", () => {
    expect(cn("data-[state=open]:animation-duration-300 data-[state=closed]:animation-duration-150", "data-[state=open]:animation-duration-[140ms]")).toBe(
      "data-[state=closed]:animation-duration-150 data-[state=open]:animation-duration-[140ms]",
    );
  });
});

describe("enter and exit animations", () => {
  // `duration-*` sets a transition time too. With no transition property that covers `visibility`, so an element in a
  // panel that was just hidden stays painted over the next panel.
  it("set their time with animation-duration, not duration", () => {
    const root = join(import.meta.dirname, "..");
    const wrong = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
      .flatMap((file) =>
        [...readFileSync(join(root, file), "utf8").matchAll(/"[^"\n]*\banimate-(?:in|out)\b[^"\n]*"/g)]
          .map((match) => match[0])
          .filter((classes) => /(?<![\w-])duration-/.test(classes) && !/(?<![\w-])transition/.test(classes))
          .map((classes) => `${file}: ${classes}`),
      );
    expect(wrong).toEqual([]);
  });
});
