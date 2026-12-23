import { levelConfig, type LevelId } from "../../../shared/levels";
import type { Scorecard } from "../../../shared/types";
import { VERDICT_TONE } from "../../lib/format";
import { READINESS_TITLE, VERDICT_EXPLANATION, VERDICT_LABEL } from "../../lib/verdict";
import { scrollToInScroller } from "../../lib/scrollInScroller";
import { TONE_FILL, TONE_TEXT, Tooltip, cn } from "../ui";

export function jumpTo(id: string): void {
  const target = document.getElementById(id);
  if (!target) return;
  scrollToInScroller(target, { behavior: "smooth" });
}

const nonEmpty = (value: string | undefined, fallback: string): string => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
};

/** The level names the round was judged at; a card saved without them falls back to the session's level (or default). */
export function levelNames(verdict: Scorecard["verdict"], level?: LevelId): { target: string; stretch: string; below: string } {
  const fallback = levelConfig(level);
  return {
    target: nonEmpty(verdict.targetLevel, fallback.targetLabel),
    stretch: nonEmpty(verdict.stretchLevel, fallback.stretchLabel),
    below: nonEmpty(verdict.belowLevel, fallback.belowLabel ?? ""),
  };
}

const passes = (call: Scorecard["verdict"]["sde2"] | undefined) => call === "hire" || call === "strong_hire";
const sameLevel = (a: string, b: string) => a.replace(/[\s-]/g, "").toLowerCase() === b.replace(/[\s-]/g, "").toLowerCase();

/**
 * The highest of the three levels the candidate passes, or null when the card has no lower-level call. A card saved
 * before that call existed stays silent, and so does one whose lower level is the target itself, where the line would
 * repeat the headline.
 */
export function highestLevelPassed(verdict: Scorecard["verdict"], level?: LevelId): string | null {
  if (verdict.below === undefined) return null;
  const levels = levelNames(verdict, level);
  if (!levels.below || sameLevel(levels.below, levels.target)) return null;
  if (passes(verdict.senior)) return levels.stretch;
  if (passes(verdict.sde2)) return levels.target;
  if (passes(verdict.below)) return levels.below;
  return `none at ${levels.below} or above`;
}

/**
 * The call in three lines. A guided round with a readiness call answers "Ready for interview mode?"; an interview
 * round, or a guided round saved before the call existed, names the call at the target level.
 */
export function VerdictCard({ scorecard, level }: { scorecard: Scorecard; level?: LevelId }) {
  const { verdict } = scorecard;
  const readiness = scorecard.readiness;
  const tone = readiness ? (readiness.call === "ready" ? "good" : "warn") : VERDICT_TONE[verdict.sde2];
  const levels = levelNames(verdict, level);
  const confidence = `${verdict.confidence} confidence`;
  const highest = readiness ? null : highestLevelPassed(verdict, level);
  return (
    <section id="verdict" aria-labelledby="verdict-heading">
      <h2 id="verdict-heading" className="sr-only">
        Verdict
      </h2>
      <p className="text-ui text-muted-foreground">{readiness ? "Ready for interview mode?" : `At the ${levels.target} bar`}</p>
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className={cn("text-display font-bold", TONE_TEXT[tone])}>{readiness ? READINESS_TITLE[readiness.call] : VERDICT_LABEL[verdict.sde2]}</span>
        <span className="text-meta text-muted-foreground">{readiness ? confidence : `${levels.stretch}: ${VERDICT_LABEL[verdict.senior]} · ${confidence}`}</span>
      </p>
      <p className="mt-0.5 text-ui text-muted-foreground">
        {readiness
          ? readiness.reasons.length > 0
            ? readiness.reasons.join(" · ")
            : "Every step passed on your own, inside the planned time. Interview mode is the next test."
          : VERDICT_EXPLANATION[verdict.sde2]}
      </p>
      {highest !== null && <p className="text-ui text-muted-foreground">Highest level you pass: {highest}</p>}
    </section>
  );
}

/**
 * The scores as one strip of equal cells: name, score out of 4 and a four-segment meter. Scores below the bar are in
 * the warning colour, the rest in the success colour. Each cell opens the evidence for its own dimension.
 */
export function ScoreRow({ scorecard, level, onEvidence }: { scorecard: Scorecard; level?: LevelId; onEvidence: (dimensionId: string) => void }) {
  const target = levelNames(scorecard.verdict, level).target;
  const caption = `Scores run from 1 to 4. A 3 meets the ${target} bar. Select a score to read its evidence.`;
  return (
    <Tooltip content={caption} side="top">
      {/* The chat beside it can be dragged wider, so the columns follow the strip's own width and a name is never cut. */}
      <div role="group" aria-label="Scores by dimension" className="@container w-full overflow-hidden rounded-lg border border-border">
        <div className="grid grid-cols-2 gap-px bg-border @[28rem]:grid-cols-3 @[52rem]:grid-cols-6">
          {scorecard.dimensions.map((dimension) => {
            const tone = dimension.score < 3 ? "warn" : "good";
            return (
              <button
                key={dimension.id}
                type="button"
                onClick={() => onEvidence(dimension.id)}
                aria-label={`${dimension.name}, ${dimension.score} of 4`}
                className="flex min-w-0 flex-col justify-between gap-1 bg-background px-3 py-2.5 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
              >
                <span className="text-meta leading-tight text-muted-foreground">{dimension.name}</span>
                <span className="flex items-baseline gap-0.5">
                  <span className={cn("text-[20px] font-semibold leading-6 tabular-nums", TONE_TEXT[tone])}>{dimension.score}</span>
                  <span className="text-meta text-muted-foreground">/4</span>
                </span>
                <span aria-hidden="true" className="flex gap-0.5">
                  {[1, 2, 3, 4].map((step) => (
                    <span key={step} className={cn("h-1 flex-1 rounded-full", step <= dimension.score ? TONE_FILL[tone] : "bg-muted")} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Tooltip>
  );
}
