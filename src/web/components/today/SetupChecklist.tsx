import type { ReactNode } from "react";
import { CheckIcon } from "../icons";
import { cn } from "../ui";

export interface SetupStep {
  id: string;
  title: string;
  detail: string;
  done: boolean;
  /** The one thing to do about the step. Absent when the step needs no click. */
  action?: ReactNode;
}

/** What a new user sees in place of a pick: the steps, with the first open one in ink. */
export function SetupChecklist({ steps }: { steps: readonly SetupStep[] }) {
  const current = steps.findIndex((s) => !s.done);
  return (
    <>
      <h1 id="hero-title" className="text-display font-bold text-foreground sm:text-mega">
        Set up in {steps.length === 4 ? "four" : steps.length} steps
      </h1>
      <p className="mt-3 max-w-[60ch] text-lead text-muted-foreground">Two minutes of setup, then your first round. Everything else fills in by itself.</p>
      <ol className="mt-8 divide-y divide-border">
        {steps.map((step, index) => (
          <li key={step.id} aria-current={index === current ? "step" : undefined} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 sm:flex-nowrap">
            <span aria-hidden="true" className={cn("w-5 shrink-0 self-start text-ui tabular-nums", index === current ? "font-semibold text-foreground" : "text-muted-foreground")}>
              {index + 1}.
            </span>
            <div className="min-w-0 flex-1 max-sm:basis-[12rem]">
              <p className={cn("text-body font-medium", step.done ? "text-muted-foreground" : "text-foreground")}>{step.title}</p>
              <p className="text-ui text-muted-foreground">{step.detail}</p>
            </div>
            <span className="shrink-0 max-sm:basis-full max-sm:pl-9 [&_.btn]:max-sm:h-10">
              {step.done ? (
                <span className="inline-flex items-center gap-1.5 text-ui text-success">
                  <CheckIcon size={14} />
                  Done
                </span>
              ) : (
                (step.action ?? null)
              )}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
