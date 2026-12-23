import { useState } from "react";
import { phasePlan, type Mode } from "../../../shared/phases";
import type { TodayHero } from "../../../shared/today";
import type { SessionHistoryItem, Settings } from "../../../shared/types";
import { untriedText } from "../../lib/redoDue";
import { MODE_LABEL, formatDate } from "../../lib/format";
import { startKey, type StudyData } from "../../lib/useStudyData";
import { READINESS_LABEL, attemptBadge } from "../../lib/verdict";
import { Link } from "../../router";
import { PlayFilledIcon } from "../icons";
import { SidePanel } from "../SidePanel";
import { Facts, ModeSwitch } from "../study";
import { Button, cn } from "../ui";
import { minutesFor } from "./minutes";

/** The pick's plan step by step, beside its last try. Kept off the page, which has one job. */
export function PlanPanel({
  hero,
  history,
  data,
  durations,
  onClose,
}: {
  hero: Extract<TodayHero, { kind: "problem" }>;
  history: readonly SessionHistoryItem[];
  data: StudyData;
  durations: Settings["durations"];
  onClose: () => void;
}) {
  const { problem } = hero;
  const [mode, setMode] = useState<Mode>(hero.mode);
  const minutes = minutesFor(problem.track, durations);
  const plan = phasePlan(problem.track, minutes);
  const attempt = history.find((h) => h.id === problem.lastAttempt?.sessionId);
  const timing = new Map((attempt?.phaseTiming ?? []).map((row) => [row.phase, row.actualMinutes]));
  const total = plan.reduce((sum, p) => sum + p.minutes, 0);
  const badge = problem.lastAttempt ? attemptBadge(problem.lastAttempt) : null;
  const key = startKey(problem.id, mode);
  const last = problem.lastAttempt;
  const tone = badge?.tone === "good" ? "text-success" : badge?.tone === "bad" ? "text-destructive" : "text-warning";
  return (
    <SidePanel
      kicker={problem.title}
      title="Your plan"
      onClose={onClose}
      footer={
        <>
          <Button size="lg" variant="default" busy={data.starting === key} disabled={data.starting !== null} onClick={() => data.start(problem.id, mode)}>
            <PlayFilledIcon size={14} />
            {mode === "guided" ? "Start guided round" : "Start interview round"}
          </Button>
          {attempt ? (
            <Button asChild size="lg" variant="outline">
              <Link href={`/session/${attempt.id}`}>Open last debrief</Link>
            </Button>
          ) : null}
        </>
      }
    >
      <div className="space-y-7">
        <div>
          <p className="mb-2 text-ui text-muted-foreground">Mode</p>
          <ModeSwitch value={mode} onChange={setMode} />
        </div>
        <section aria-label="Step plan">
          <p className="mb-2.5 text-ui text-muted-foreground">
            {mode === "guided" ? `${minutes} minutes of steps, drawn to scale. Guided has no limit.` : `${minutes} minutes, drawn to scale`}
          </p>
          <div className="flex h-2 gap-1" aria-hidden="true">
            {plan.map((p) => (
              <span key={p.id} title={`${p.label}, ${p.minutes} min`} style={{ flexGrow: p.minutes / total, flexBasis: 0 }} className="rounded-full bg-muted-foreground/35" />
            ))}
          </div>
          <table className="mt-4 w-full text-ui">
            <thead>
              <tr className="text-meta text-muted-foreground">
                <th scope="col" className="py-2 text-left font-normal">
                  Step
                </th>
                <th scope="col" className="py-2 text-right font-normal">
                  Plan
                </th>
                <th scope="col" className="py-2 text-right font-normal">
                  Last time
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {plan.map((p) => {
                const actual = timing.get(p.id);
                const over = actual !== undefined && actual > p.minutes * 1.5 && actual - p.minutes >= 3;
                return (
                  <tr key={p.id}>
                    <th scope="row" className={cn("py-2.5 text-left font-normal", over && "text-warning")}>
                      {p.label}
                    </th>
                    <td className="py-2.5 text-right tabular-nums">{p.minutes} min</td>
                    <td className={cn("py-2.5 text-right tabular-nums", actual === undefined || actual === 0 ? "text-faint" : over ? "font-semibold text-warning" : "")}>
                      {/* Every step of a round has a timing row, so a missing row means that round used another step list. */}
                      {actual === undefined ? "—" : actual > 0 ? `${Math.round(actual * 10) / 10} min` : "Not reached"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        {last ? (
          <section aria-label="Last try">
            <p className="mb-2 text-ui text-muted-foreground">Last try</p>
            <Facts
              className="sm:grid sm:w-full [&>div]:flex-1"
              items={[
                { label: "Date", value: <span className="text-body">{formatDate(last.date)}</span> },
                { label: "Result", value: <span className={cn("text-body", tone)}>{badge?.label ?? "No result"}</span> },
                {
                  label: last.mode === "guided" ? "Interview mode" : "Mode",
                  value: (
                    <span className="text-body">
                      {last.mode === "guided" ? (last.readiness ? (last.readiness === "ready" ? READINESS_LABEL.ready : "Not ready yet") : "No call") : MODE_LABEL[last.mode]}
                    </span>
                  ),
                },
              ]}
            />
          </section>
        ) : (
          <p className="text-ui text-muted-foreground">{untriedText(problem)}</p>
        )}
      </div>
    </SidePanel>
  );
}
