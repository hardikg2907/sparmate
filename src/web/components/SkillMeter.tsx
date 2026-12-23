import { cn } from "./ui";

const STEPS = [1, 2, 3, 4] as const;

/** A score out of four as four short bars. `weak` marks the one skill to work on, so amber never appears twice in a list. */
export function SkillMeter({ score, weak, label, className }: { score: number | null; weak?: boolean; label: string; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn("inline-flex shrink-0 gap-[3px]", className)}>
      {STEPS.map((step) => {
        // A mean of 2.6 fills the third bar partly, so two skills a step apart do not look equal.
        const fill = score === null ? 0 : Math.min(1, Math.max(0, score - step + 1));
        return (
          <span key={step} className="h-1.5 w-[19px] overflow-hidden rounded-[2px] bg-accent">
            <span className={cn("block h-full", weak ? "bg-warning-fill" : "bg-success-fill")} style={{ width: `${fill * 100}%` }} />
          </span>
        );
      })}
    </span>
  );
}
