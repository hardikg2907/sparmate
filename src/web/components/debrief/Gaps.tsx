import { useEffect, useState } from "react";
import type { Scorecard } from "../../../shared/types";
import type { NextAction } from "../../lib/debriefNext";
import { redoNote } from "../../lib/debriefResult";
import { SEVERITY_LABEL, SEVERITY_ORDER } from "../../lib/format";
import { gapBadge, gapState, isPractised, severitiesDiffer, type GapMark } from "../../lib/gapMarks";
import { api } from "../../backend";
import { Link } from "../../router";
import { CheckIcon, MoreIcon } from "../icons";
import { Button, Card, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, TONE_TEXT, Tooltip, cn } from "../ui";
import { ExpandRow, QUIET, toggled } from "./shared";

type Gap = Scorecard["gaps"][number];

export function sortedGaps(scorecard: Scorecard): Gap[] {
  return [...scorecard.gaps].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

export interface GapActions {
  /** Sends the "Teach me this" message for the gap. */
  onTeach: (gap: Gap) => void;
  /** Brings the coach chat to where the gap begins. */
  onContinue: (gap: Gap) => void;
  onPractise: (gap: Gap) => void;
  /** Title of the gap whose practice round is being created, or null. */
  practising: string | null;
  /** False while the coach cannot receive a message, so every action that sends one is off. */
  canSend: boolean;
}

const PRACTISE_HINT = "A 20-minute guided round on this problem, aimed at this gap";

/** The one thing to do next: the gap to work on, or what follows once none is left. */
export function FixFirst({
  gap,
  mark,
  hasGaps,
  next,
  busy,
  onNext,
  actions,
}: {
  gap: Gap | undefined;
  mark: GapMark | undefined;
  hasGaps: boolean;
  next: NextAction;
  /** True while the round that the next action starts is being created. */
  busy: boolean;
  onNext: () => void;
  actions: GapActions;
}) {
  const [good, setGood] = useState(false);
  const withCoach = gapState(mark) === "with_coach";
  const title = gap ? gap.title : next.kind === "practise_gap" ? next.gap.title : hasGaps ? "Every gap is covered" : "No gaps were listed for this round";
  return (
    <Card variant="wash" className="px-[22px] py-5">
      <p className="text-ui text-muted-foreground">{gap ? (withCoach ? "With the coach" : "Fix this first") : "Next"}</p>
      <h3 className="mb-2 mt-0.5 text-[23px] font-semibold leading-tight tracking-[-0.03em]">{title}</h3>
      {gap ? <p className="max-w-[62ch] text-ui text-muted-foreground">{gap.whyItMatters}</p> : null}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        {gap ? (
          <>
            {withCoach ? (
              <Button variant="default" onClick={() => actions.onContinue(gap)}>
                Continue the lesson
              </Button>
            ) : (
              <Button variant="default" disabled={!actions.canSend} onClick={() => actions.onTeach(gap)}>
                Teach me this, {gap.teachMinutes} min
              </Button>
            )}
            <button type="button" aria-expanded={good} aria-controls={good ? "fix-good" : undefined} onClick={() => setGood(!good)} className={QUIET}>
              What good looks like
            </button>
            <span className="ml-auto">
              <DropdownMenu>
                <Tooltip content="More actions" side="top">
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`More actions: ${gap.title}`} className="max-md:size-10">
                      <MoreIcon size={16} />
                    </Button>
                  </DropdownMenuTrigger>
                </Tooltip>
                <DropdownMenuContent>
                  {withCoach ? (
                    <DropdownMenuItem disabled={!actions.canSend} onSelect={() => actions.onTeach(gap)}>
                      Restart lesson
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem disabled={actions.practising !== null} onSelect={() => actions.onPractise(gap)} className="flex-col items-start gap-0">
                    <span>Practise this gap</span>
                    <span className="text-meta text-muted-foreground">{PRACTISE_HINT}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </span>
          </>
        ) : next.kind === "home" ? (
          <Button asChild variant="default">
            <Link href="/">{next.button}</Link>
          </Button>
        ) : (
          <Button variant="default" busy={busy} onClick={onNext}>
            {next.button}
          </Button>
        )}
      </div>
      {gap && good ? (
        <p id="fix-good" className="mt-3 max-w-[62ch] text-ui text-foreground">
          {gap.whatGoodLooksLike}
        </p>
      ) : null}
    </Card>
  );
}

function RowActions({ gap, mark, actions }: { gap: Gap; mark: GapMark | undefined; actions: GapActions }) {
  const state = gapState(mark);
  const teach = (label: string, run: () => void, sends = true) => (
    <button type="button" className={QUIET} disabled={sends && !actions.canSend} aria-label={`${label}: ${gap.title}`} onClick={run}>
      {label}
    </button>
  );
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
      {state === "not_started" ? teach("Teach me this", () => actions.onTeach(gap)) : null}
      {state === "with_coach" ? teach("Continue the lesson", () => actions.onContinue(gap), false) : null}
      {state === "later" ? teach("Finish the lesson", () => actions.onTeach(gap)) : null}
      {isPractised(mark) ? (
        <Link href={`/session/${mark.practised.sessionId}`} className={QUIET} aria-label={`Open the practice round: ${gap.title}`}>
          Open the practice round
        </Link>
      ) : null}
      <Tooltip content={PRACTISE_HINT}>
        <button type="button" className={QUIET} disabled={actions.practising !== null} aria-label={`Practise it, 20 min: ${gap.title}`} onClick={() => actions.onPractise(gap)}>
          {actions.practising === gap.title ? "Starting…" : "Practise it, 20 min"}
        </button>
      </Tooltip>
      {state === "with_coach" || state === "done" ? teach("Restart lesson", () => actions.onTeach(gap)) : null}
    </div>
  );
}

function GapStanding({ mark, severity }: { mark: GapMark | undefined; severity: string | null }) {
  const state = gapState(mark);
  const badge = gapBadge(state, mark);
  if (!badge) return <span>{severity}</span>;
  return (
    <span className={cn("flex items-center gap-1", TONE_TEXT[badge.tone])}>
      {state === "done" || state === "practised" ? <CheckIcon size={14} className="shrink-0" /> : null}
      {badge.label}
    </span>
  );
}

/** The day the problem comes back, read once the round is scored. Nothing shows while it loads, fails or has no date. */
function useRedoDue(problemId: string): string | null {
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api.problems().then(
      (problems) => live && setDay(problems.find((problem) => problem.id === problemId)?.redoDueOn ?? null),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [problemId]);
  return day;
}

/** Every gap but the one in the card, one row each, then when the problem comes back. */
export function OtherGaps({
  gaps,
  current,
  marks,
  problemId,
  actions,
}: {
  /** All the gaps, most serious first. */
  gaps: readonly Gap[];
  current: Gap | undefined;
  marks: ReadonlyMap<string, GapMark>;
  problemId: string;
  actions: GapActions;
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const severity = severitiesDiffer(gaps);
  const redoDueOn = useRedoDue(problemId);
  const redo = redoDueOn ? redoNote(redoDueOn) : null;
  // Two gaps can share a title, so rows are keyed by their place in the sorted list.
  const others = gaps.map((gap, index) => ({ gap, id: `gap-${index}` })).filter(({ gap }) => gap !== current);
  if (others.length === 0 && !redo) return null;
  return (
    <section id="gaps" aria-labelledby="gaps-heading">
      <h3 id="gaps-heading" className="sr-only">
        Other gaps
      </h3>
      <ul className="divide-y divide-border">
        {others.map(({ gap, id }) => {
          const mark = marks.get(gap.title);
          return (
            <ExpandRow
              key={id}
              id={id}
              open={open.has(id)}
              onToggle={() => setOpen(toggled(open, id))}
              name={gap.title}
              columns="@[30rem]:grid-cols-[minmax(0,1fr)_7.5rem_3.75rem_1.5rem]"
              cells={
                <>
                  <GapStanding mark={mark} severity={severity ? SEVERITY_LABEL[gap.severity] : null} />
                  <span>{gap.teachMinutes} min</span>
                </>
              }
            >
              <dl className="max-w-[64ch] space-y-2 text-ui">
                <div>
                  <dt className="font-semibold">Why it matters</dt>
                  <dd className="text-muted-foreground">{gap.whyItMatters}</dd>
                </div>
                <div>
                  <dt className="font-semibold">What good looks like</dt>
                  <dd className="text-muted-foreground">{gap.whatGoodLooksLike}</dd>
                </div>
              </dl>
              <RowActions gap={gap} mark={mark} actions={actions} />
            </ExpandRow>
          );
        })}
        {redo ? (
          <li className="flex min-h-11 flex-wrap items-center gap-x-2 text-ui text-muted-foreground">
            {redo.text}
            {redo.due ? (
              <Link href={`/practice#${problemId}`} className={QUIET}>
                Go to Practice
              </Link>
            ) : null}
          </li>
        ) : null}
      </ul>
    </section>
  );
}
