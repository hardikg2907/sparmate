import type { ReactNode } from "react";
import { phasePlan, type Track } from "../../../shared/phases";
import { largestOverrun } from "../../../shared/today";
import type { SessionHistoryItem } from "../../../shared/types";
import { CheckIcon } from "../icons";
import { cn } from "../ui";

const HEAD = "pb-1.5 text-right text-meta font-normal text-muted-foreground";
const CELL = "h-10 pl-3 text-right tabular-nums whitespace-nowrap";

/**
 * The steps of the round with their minutes. After an earlier try it also shows the minutes of that try, and for an
 * open round it ticks the steps already worked on and marks the one the round is on.
 */
export function StepPlan({
  track,
  minutes,
  last,
  at,
  here,
}: {
  track: Track;
  minutes: number;
  last?: SessionHistoryItem["phaseTiming"];
  at?: SessionHistoryItem["at"];
  /** What the row of the current step says, such as "Paused here". */
  here?: string;
}) {
  const plan = phasePlan(track, minutes);
  const current = at ? plan.findIndex((p) => p.id === at.step) : -1;
  const before = last && last.length > 0 ? new Map(last.map((row) => [row.phase, row.actualMinutes])) : null;
  const overrun = before ? largestOverrun(last, new Map(plan.map((p) => [p.id, p.minutes]))) : null;
  return (
    <table className="w-full text-ui">
      <caption className="sr-only">The steps of this round</caption>
      <thead className={before ? undefined : "sr-only"}>
        <tr>
          <th scope="col" className={cn(HEAD, "text-left")}>
            <span className="sr-only">Step</span>
          </th>
          {before ? (
            <th scope="col" className={HEAD}>
              Last time
            </th>
          ) : null}
          <th scope="col" className={HEAD}>
            Plan
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {plan.map((step, index) => {
          const isCurrent = index === current;
          const done = index < current && at?.visited.includes(step.id) === true;
          const used = before?.get(step.id);
          const over = overrun?.label === step.label;
          return (
            <tr key={step.id} aria-current={isCurrent ? "step" : undefined}>
              <th scope="row" className={cn("h-10 text-left", isCurrent ? "font-semibold" : "font-normal", done && "text-muted-foreground")}>
                <span className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className={cn("grid w-4 shrink-0 place-items-center font-normal tabular-nums", isCurrent ? "text-primary-text" : "text-muted-foreground")}
                  >
                    {done ? <CheckIcon size={15} className="text-success" /> : index + 1}
                  </span>
                  <span>
                    {step.label}
                    {done ? <span className="sr-only">, worked on</span> : null}
                  </span>
                </span>
              </th>
              {before ? (
                <td className={cn(CELL, over ? "font-medium text-warning" : "text-muted-foreground")}>
                  {used ? (
                    `${Math.max(1, Math.round(used))} min`
                  ) : (
                    <>
                      <span aria-hidden="true">–</span>
                      <span className="sr-only">Not reached</span>
                    </>
                  )}
                </td>
              ) : null}
              <td className={cn(CELL, isCurrent && here ? "text-primary-text" : "text-muted-foreground")}>{isCurrent && here ? here : `${step.minutes} min`}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export interface SideRow {
  id: string;
  icon: ReactNode;
  label: ReactNode;
  fact: string;
}

/** A short titled list in the same shape as the steps, for a day with no round. */
export function SideList({ title, rows }: { title: string; rows: readonly SideRow[] }) {
  return (
    <div>
      <h2 className="pb-1.5 text-meta text-muted-foreground">{title}</h2>
      <ul className="divide-y divide-border text-ui">
        {rows.map((row) => (
          <li key={row.id} className="flex h-10 items-center gap-3">
            <span aria-hidden="true" className="text-muted-foreground">
              {row.icon}
            </span>
            <span className="min-w-0 truncate">{row.label}</span>
            <span className="ml-auto shrink-0 text-muted-foreground">{row.fact}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
