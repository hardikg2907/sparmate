import { useState } from "react";
import type { LevelId } from "../../../shared/levels";
import type { Scorecard } from "../../../shared/types";
import { highestLevelLine, resultHeadline } from "../../lib/debriefResult";
import { splitAfterSentences } from "../../lib/sentences";
import { Markdown } from "../Markdown";
import { CheckIcon } from "../icons";
import { cn } from "../ui";
import { QUIET } from "./shared";

/** The result in a few words, then as much of the summary as is asked for. */
export function Result({ scorecard, level, gapRound }: { scorecard: Scorecard; level?: LevelId; gapRound: boolean }) {
  const { verdict, readiness, strengths, practiceTask } = scorecard;
  const [open, setOpen] = useState(false);
  const { head, rest } = splitAfterSentences(verdict.summary, 2);
  const more = rest !== "" || strengths.length > 0 || practiceTask !== "";
  const highest = readiness ? null : highestLevelLine(verdict, level);
  return (
    <section id="verdict" aria-labelledby="verdict-heading">
      <h2 id="verdict-heading" className="text-display font-semibold tracking-[-0.045em] @[30rem]:text-[44px] @[30rem]:leading-[1.05]">
        {resultHeadline(scorecard, level, gapRound)}
      </h2>
      {readiness && readiness.reasons.length > 0 ? <p className="mt-2 text-ui text-muted-foreground">{readiness.reasons.join(" · ")}</p> : null}
      {highest ? <p className="mt-2 text-ui text-muted-foreground">{highest}</p> : null}
      {verdict.confidence === "low" && !gapRound ? <p className="mt-1 text-ui text-muted-foreground">The judge's confidence is low.</p> : null}

      <div className="mt-3 max-w-[66ch] text-[16px] leading-relaxed text-foreground">
        {/* The button follows the last word of the two sentences, so their last paragraph runs inline. */}
        <Markdown text={head} className={cn("inline", "[&>p:last-child]:inline")} />
        {more ? (
          <>
            {" "}
            <button
              type="button"
              aria-expanded={open}
              aria-controls={open ? "summary-rest" : undefined}
              onClick={() => setOpen(!open)}
              className={cn(QUIET, "text-[length:inherit] max-md:py-0")}
            >
              {open ? "Show less" : "Read the full summary"}
            </button>
          </>
        ) : null}
        {open ? (
          <div id="summary-rest" className="mt-3 space-y-4">
            {rest ? <Markdown text={rest} /> : null}
            {strengths.length > 0 ? (
              <div>
                <h3 id="strengths-heading" className="mb-1 text-body font-semibold">
                  What went well
                </h3>
                <ul className="space-y-1 text-body" aria-labelledby="strengths-heading">
                  {strengths.map((strength) => (
                    <li key={strength} className="flex items-start gap-2">
                      <CheckIcon size={14} className="mt-1 shrink-0 text-success" />
                      <span>{strength}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {practiceTask ? (
              <div>
                <h3 className="mb-1 text-body font-semibold">Practice task</h3>
                <p className="text-body">{practiceTask}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
