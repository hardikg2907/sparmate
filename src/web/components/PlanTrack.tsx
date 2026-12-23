import { phasesFor, type Track } from "../../shared/phases";
import { formatClock, formatMinutes } from "../lib/format";
import { stepPace, type PlanPhase } from "../lib/plan";
import { CheckIcon } from "./icons";
import { cn } from "./ui";

const MIN = 60_000;

/** m:ss without the leading zero; minutes never need padding here. */
export function shortClock(ms: number): string {
  return formatClock(ms).replace(/^0(\d)/, "$1");
}

interface StepsProps {
  plan: readonly PlanPhase[];
  currentPhase: string;
  /** Milliseconds spent per phase id. */
  spent: Record<string, number>;
  roundMs: number;
  /** False for a guided or gap-practice round, which has no plan to be over. */
  timed: boolean;
}

/**
 * The plan as one thin line, split in proportion to its minutes, with the used part of each step filled. It is
 * decoration only: the step list says the same in words.
 */
export function StepLine({ plan, currentPhase, spent, roundMs, timed }: StepsProps) {
  const over = timed && (stepPace(plan, currentPhase, roundMs)?.overMs ?? 0) > 0;
  return (
    <div aria-hidden="true" className="step-line">
      {plan.map((phase) => {
        const current = phase.id === currentPhase;
        const fill = current && over ? 1 : Math.min(1, (spent[phase.id] ?? 0) / (phase.minutes * MIN));
        return (
          <span key={phase.id} style={{ flexGrow: phase.minutes }} data-current={current || undefined} data-over={(current && over) || undefined}>
            <span style={{ transform: `scaleX(${fill})` }} />
          </span>
        );
      })}
    </div>
  );
}

/** Every step with its time against the plan. Choosing one moves the round there. */
export function StepList({
  plan,
  track,
  currentPhase,
  spent,
  roundMs,
  timed,
  passed,
  onSelect,
  disabled,
}: StepsProps & {
  track: Track;
  /** Step ids the guide passed. Given in a guided round. */
  passed?: ReadonlySet<string>;
  onSelect: (phaseId: string) => void;
  disabled?: boolean;
}) {
  const goals = new Map(phasesFor(track).map((p) => [p.id, p.goal]));
  const currentIndex = plan.findIndex((p) => p.id === currentPhase);
  const pace = stepPace(plan, currentPhase, roundMs);

  return (
    <nav aria-label="Interview phases">
      <ol className="tabular-nums">
        {plan.map((phase, index) => {
          const spentMs = spent[phase.id] ?? 0;
          const current = phase.id === currentPhase;
          const done = !current && (spentMs >= 1000 || index < currentIndex);
          const isPassed = passed?.has(phase.id) ?? false;
          const checked = passed ? isPassed : done;
          const overrun = current && timed && (pace?.overMs ?? 0) > 0;
          const planned = formatMinutes(phase.minutes);
          const time =
            current && timed && pace
              ? overrun
                ? `+${shortClock(pace.overMs)}`
                : `${shortClock(pace.leftMs)} left`
              : current || done
                ? `${shortClock(spentMs)} of ${planned}`
                : `${planned} min`;
          return (
            <li key={phase.id}>
              <button
                type="button"
                onClick={() => onSelect(phase.id)}
                disabled={disabled}
                aria-current={current ? "step" : undefined}
                title={goals.get(phase.id)}
                className={cn(
                  "grid w-full grid-cols-[1.375rem_1fr_auto] items-center rounded-md px-2.5 py-[7px] text-left text-ui transition-colors hover:bg-muted max-md:py-2.5 disabled:cursor-default",
                  current ? "bg-muted font-medium text-foreground" : "text-muted-foreground",
                )}
              >
                <span className="flex">{checked ? <CheckIcon size={14} /> : null}</span>
                <span className="truncate">{phase.label}</span>
                <span className={cn("pl-3", overrun && "text-warning")}>
                  {time}
                  <span className="sr-only">
                    {current || done ? `, ${shortClock(spentMs)} spent of ${planned} minutes planned` : " planned"}
                    {isPassed ? ", passed" : done ? ", done" : ""}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

interface TimingRow {
  phase: string;
  label: string;
  plannedMinutes: number;
  actualMinutes: number;
}

/** A phase took noticeably longer than planned: a fifth more, and at least a minute. */
export function overPlan(row: TimingRow): boolean {
  return row.actualMinutes > row.plannedMinutes * 1.2 && row.actualMinutes - row.plannedMinutes >= 1;
}

/** The plan and the round as two tracks on one scale, so a phase that ate the next one is plain to see. */
export function PlanVsActual({ rows }: { rows: readonly TimingRow[] }) {
  const planned = rows.reduce((sum, r) => sum + r.plannedMinutes, 0);
  const actual = rows.reduce((sum, r) => sum + r.actualMinutes, 0);
  const scale = Math.max(planned, actual, 1);
  const line = (kind: "plan" | "actual") => (
    <div className="flex h-8 gap-px" style={{ width: `${((kind === "plan" ? planned : actual) / scale) * 100}%` }}>
      {rows.map((row) => {
        const minutes = kind === "plan" ? row.plannedMinutes : row.actualMinutes;
        if (minutes <= 0) return null;
        const over = kind === "actual" && overPlan(row);
        return (
          <div
            key={row.phase}
            title={`${row.label}: ${formatMinutes(minutes)} min`}
            style={{ flexGrow: minutes, flexBasis: 0 }}
            className={cn(
              "@container flex min-w-0 items-center rounded-xs px-1.5",
              kind === "plan" ? "bg-muted text-muted-foreground" : over ? "plan-over-solid text-foreground" : "bg-primary-soft text-primary-soft-foreground",
            )}
          >
            <span className="hidden truncate text-meta font-semibold @[3.5rem]:inline">{row.label}</span>
          </div>
        );
      })}
    </div>
  );
  return (
    <div aria-hidden="true" className="grid grid-cols-[5.5rem_1fr] items-center gap-x-3 gap-y-1.5">
      <span className="text-ui text-muted-foreground">Plan</span>
      {line("plan")}
      <span className="text-ui text-muted-foreground">Your round</span>
      {line("actual")}
    </div>
  );
}
