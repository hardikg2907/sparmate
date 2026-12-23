import type { Scorecard } from "../../../shared/types";
import { formatMinutes } from "../../lib/format";
import { PlanVsActual, overPlan } from "../PlanTrack";
import { cn } from "../ui";

type Row = NonNullable<Scorecard["phaseTiming"]>[number];

export function TimingRows({ rows }: { rows: readonly Row[] }) {
  return (
    <>
      <PlanVsActual rows={rows} />
      <table className="mt-4 w-full max-w-xl border-collapse text-left text-ui">
        <caption className="sr-only">Planned and actual minutes per phase</caption>
        <thead className="border-b border-border text-muted-foreground">
          <tr>
            <th scope="col" className="py-1.5 pr-4 font-semibold">
              Phase
            </th>
            <th scope="col" className="py-1.5 pr-4 text-right font-semibold">
              Planned
            </th>
            <th scope="col" className="py-1.5 text-right font-semibold">
              Actual
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => {
            const over = overPlan(row);
            return (
              <tr key={row.phase}>
                <th scope="row" className="py-1.5 pr-4 font-semibold">
                  {row.label}
                </th>
                <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-muted-foreground">{formatMinutes(row.plannedMinutes)} min</td>
                <td className={cn("py-1.5 text-right font-mono tabular-nums", over ? "font-semibold text-warning" : "text-foreground")}>
                  {formatMinutes(row.actualMinutes)} min{over ? <span className="ml-1 font-sans">(over)</span> : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
