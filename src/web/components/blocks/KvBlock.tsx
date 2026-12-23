import type { KvBlock as KvBlockType } from "../../../shared/blocks";
import { cn } from "../ui";

export interface KvBlockProps {
  block: KvBlockType;
}

/** Longer than this, a value reads as a sentence and not as a figure. */
const FIGURE_CHARS = 28;

export function KvBlock({ block }: KvBlockProps) {
  // Figures line up on the right. Sentences start on the left, in one column, or they squeeze the labels.
  const figures = block.rows.every((row) => row.value.length <= FIGURE_CHARS);
  return (
    <dl
      className={cn(
        "grid gap-x-4 divide-y divide-border border-y border-border text-ui",
        figures ? "grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-[fit-content(36%)_minmax(0,1fr)]",
      )}
    >
      {block.rows.map((row, index) => (
        <div key={index} className="col-span-2 grid grid-cols-subgrid items-baseline py-1.5">
          <dt className="min-w-0 [overflow-wrap:anywhere] text-muted-foreground">{row.key}</dt>
          <dd className={cn("min-w-0 tabular-nums [overflow-wrap:anywhere] text-foreground", figures && "text-right font-medium")}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
