import type { ReactNode } from "react";
import type { DayKind } from "../../../shared/week";
import { ChecksIcon, CodeIcon, MoonIcon, NetworkIcon, RedoIcon } from "../icons";
import { cn } from "../ui";

export const DAY_ICON: Record<DayKind, typeof CodeIcon> = { hld: NetworkIcon, lld: CodeIcon, dsa: ChecksIcon, redo: RedoIcon, rest: MoonIcon };

/** A small coloured square that says what kind of thing a row or a block is about. */
export function Tile({ tone = "accent", children }: { tone?: "accent" | "warn"; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-grid size-9 shrink-0 place-items-center rounded-[10px]", tone === "warn" ? "bg-warning-soft text-warning" : "bg-primary-soft text-primary-text")}
    >
      {children}
    </span>
  );
}
