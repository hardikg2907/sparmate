import { useState } from "react";
import type { LevelId } from "../../../shared/levels";
import type { Scorecard } from "../../../shared/types";
import { barLine, byScore } from "../../lib/debriefResult";
import { cn } from "../ui";
import { EvidenceItem } from "./Evidence";
import { toggled } from "./shared";

/** The scores, weakest first. A row opens the words behind the score and what a 4 sounds like. */
export function Scores({ scorecard, level, gapRound }: { scorecard: Scorecard; level?: LevelId; gapRound: boolean }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const checks = new Map((scorecard.quoteChecks ?? []).map((c) => [`${c.dimensionId}:${c.index}`, c.verified]));
  // A gap round works on one step, so a skill it gave no work for has no score to show.
  const judged = gapRound ? scorecard.dimensions.filter((d) => d.evidence.length > 0) : scorecard.dimensions;
  const left = scorecard.dimensions.filter((d) => !judged.includes(d)).map((d) => d.name);
  return (
    <>
      <div role="group" aria-label="Scores by dimension">
        <ul>
          {byScore(judged).map((dimension) => {
            const expanded = open.has(dimension.id);
            const panel = `score-${dimension.id}-panel`;
            return (
              <li key={dimension.id}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={expanded ? panel : undefined}
                  onClick={() => setOpen(toggled(open, dimension.id))}
                  className="group grid min-h-11 w-full grid-cols-[minmax(0,1fr)_92px_2.75rem] items-center gap-x-3 rounded-sm text-left text-ui"
                >
                  <span className="min-w-0 break-words font-medium group-hover:underline group-hover:underline-offset-4">{dimension.name}</span>
                  <span aria-hidden="true" className="grid grid-cols-4 gap-[3px]">
                    {[1, 2, 3, 4].map((step) => (
                      <span key={step} className={cn("h-1.5 rounded-sm", step > dimension.score ? "bg-muted" : dimension.score < 3 ? "bg-warning-fill" : "bg-success-fill")} />
                    ))}
                  </span>
                  <span className="text-right tabular-nums text-muted-foreground">{dimension.score} of 4</span>
                </button>
                {expanded ? (
                  <div id={panel} className="space-y-2 pb-4 pt-1">
                    {dimension.evidence.length > 0 ? (
                      <ul className="space-y-2">
                        {dimension.evidence.map((evidence, index) => (
                          <EvidenceItem key={index} evidence={evidence} verified={checks.get(`${dimension.id}:${index}`)} />
                        ))}
                      </ul>
                    ) : (
                      <p className="text-ui text-muted-foreground">No evidence quoted.</p>
                    )}
                    <p className="text-ui text-muted-foreground">
                      <span className="font-semibold text-foreground">For a 4:</span> {dimension.whatA4LooksLike}
                    </p>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
      {judged.length > 0 ? <p className="mt-3 text-meta text-muted-foreground">{barLine(scorecard, level)}</p> : null}
      {left.length > 0 ? <p className="mt-1 text-meta text-muted-foreground">Not part of this round: {left.join(", ")}.</p> : null}
    </>
  );
}
