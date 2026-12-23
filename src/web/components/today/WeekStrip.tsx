import { useEffect, useState } from "react";
import type { DayKind } from "../../../shared/week";
import type { DayState, WeekDay, WeekSummary } from "../../lib/weekDays";
import { CheckIcon } from "../icons";
import { cn } from "../ui";
import { DAY_ICON } from "./Tile";

export const KIND_LABEL: Record<DayKind, string> = { hld: "HLD", lld: "LLD", dsa: "DSA", redo: "Redo", rest: "Rest" };

const STATE_TEXT: Record<Exclude<DayState, "today">, string> = { done: "done", missed: "missed", planned: "planned", rest: "rest day" };

/** What the day says to a screen reader, since the tick and the line-through are drawn only. */
function stateText(day: WeekDay): string {
  if (day.state === "today") return day.done ? "today, done" : "today";
  if (day.state === "planned" && day.kind === "dsa" && day.past) return "not confirmed";
  return STATE_TEXT[day.state];
}

/**
 * Today's tick wipes in when its round finishes, so the change is seen. Earlier days show it at once, since they were
 * already done when the page opened.
 */
function Tick({ day }: { day: WeekDay }) {
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setFilled(day.done));
    return () => cancelAnimationFrame(frame);
  }, [day.done]);
  return (
    <span aria-hidden="true" data-on={day.isToday ? filled : true} className="day-fill inline-flex text-success max-md:order-last md:order-first">
      <CheckIcon size={14} />
    </span>
  );
}

function summaryText({ done, known }: WeekSummary): string {
  if (known === 0) return "No planned day to count yet this week";
  return `${done} of ${known} planned ${known === 1 ? "day" : "days"} done this week`;
}

/** Seven days, Monday first. Narrow screens stack each day into a column, so the whole week fits. */
export function WeekStrip({ summary }: { summary: WeekSummary }) {
  return (
    <>
      <ol aria-label="This week's plan" title={summaryText(summary)} className="grid grid-cols-7 text-meta tabular-nums max-md:w-full md:-mr-2.5 md:flex md:gap-0.5">
        {summary.days.map((day) => {
          const Icon = DAY_ICON[day.kind];
          return (
            <li
              key={day.name}
              aria-current={day.isToday ? "date" : undefined}
              className={cn(
                "flex min-w-0 flex-col items-center rounded-lg px-1 py-1 md:flex-row md:gap-1.5 md:px-2.5 md:py-1.5",
                day.isToday ? "bg-muted font-semibold text-foreground" : day.done ? "text-success" : "text-muted-foreground",
              )}
            >
              {day.done ? null : (
                <span aria-hidden="true" className="max-lg:hidden">
                  <Icon size={14} />
                </span>
              )}
              {day.isToday ? (
                <>
                  <span aria-hidden="true">Today</span>
                  <span className="sr-only">{day.name}</span>
                </>
              ) : (
                <span>{day.name}</span>
              )}
              <span className={cn("font-medium", day.isToday && "font-semibold", day.state === "missed" && "line-through decoration-1")}>{KIND_LABEL[day.kind]}</span>
              {day.done ? <Tick day={day} /> : null}
              <span className="sr-only">{stateText(day)}</span>
            </li>
          );
        })}
      </ol>
      <p className="sr-only">{summaryText(summary)}</p>
    </>
  );
}
