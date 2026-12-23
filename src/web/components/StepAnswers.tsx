import type { PhaseDef } from "../../shared/phases";
import { cn } from "./ui";

interface StepAnswersProps {
  phases: readonly PhaseDef[];
  /** Kept for the callers' shape; every step with text is shown, in plan order. */
  currentPhase: string;
  texts: Readonly<Record<string, string>>;
  className?: string;
}

/** The written step text a round holds, one section per step that has any, read-only. */
export function StepAnswers({ phases, texts, className }: StepAnswersProps) {
  const shown = phases.filter((p) => (texts[p.id] ?? "").trim() !== "");
  return (
    <section aria-label="Your step answers" className={cn("flex min-h-0 flex-col bg-card", className)}>
      <header className="flex h-11 shrink-0 items-center border-b border-border">
        <h3 className="text-ui font-bold">Your step answers</h3>
      </header>
      <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
        {shown.map((phase) => (
          <article key={phase.id} className="py-3">
            <h4 className="text-ui font-semibold">{phase.label}</h4>
            <p className="mt-1 whitespace-pre-wrap break-words text-ui leading-snug text-foreground">{texts[phase.id]}</p>
          </article>
        ))}
        {shown.length === 0 ? <p className="text-ui text-muted-foreground">This round holds no written step answers.</p> : null}
      </div>
    </section>
  );
}
