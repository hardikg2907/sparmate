import { useEffect, useState, type ReactNode } from "react";
import {
  DRILL_INFO,
  OUTCOME_LABEL,
  READY_TO_CLOSE,
  type AttemptView,
  type DrillAttemptRow,
  type DrillDetail,
  type DrillScoreView,
  type RecentAttemptRow,
} from "../../shared/drills";
import { DrillIcon } from "../components/DrillIcon";
import { Markdown } from "../components/Markdown";
import { PageHeader, PageShell } from "../components/PageShell";
import { ArrowLeftIcon, ChevronRightIcon, WarnIcon } from "../components/icons";
import { InfoTip } from "../components/study";
import { Alert, Button, SectionTitle, Skeleton, cn } from "../components/ui";
import { earlyNote } from "../lib/drillStart";
import { formatDateTime } from "../lib/format";
import { useHistorySource, useLoaded } from "../lib/useDrillHistory";
import { Link, drillDetailPath, drillPath } from "../router";
import type { PageContext } from "./context";
import { CriteriaList, Lines, OutcomeWord, Thread } from "./DrillPage";
import { ChangedTag, HOW_A_GAP_CLOSES, Pips, dueText, overdueSince } from "./Gym";

const NO_DETAIL = "No detail was saved for this attempt.";
const RECENT_ATTEMPTS = 20;

/** "45 s" or "2 min 05 s". */
export function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, "0")} s`;
}

/** A dollar amount with the precision of the usage page: small costs keep four decimals. */
export function formatCost(value: number): string {
  return `$${value < 0.01 ? value.toFixed(4) : value.toFixed(3)}`;
}

const meanScore = (scores: readonly DrillScoreView[]) => (scores.reduce((sum, k) => sum + k.score, 0) / scores.length).toFixed(1);
const scoreList = (scores: readonly DrillScoreView[]) => scores.map((k) => `${k.label} ${k.score} of 4`).join(", ");

function Section({ title, as: Heading = "h3", children }: { title: string; as?: "h3" | "h4"; children: ReactNode }) {
  return (
    <section>
      <Heading className="text-ui font-semibold text-muted-foreground">{title}</Heading>
      {children}
    </section>
  );
}

function GradeBlock({ grade, heading }: { grade: AttemptView["grades"][number]; heading: string | null }) {
  const level = heading ? "h4" : "h3";
  return (
    <div className="space-y-6">
      {heading ? (
        <h3 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-lead font-bold">
          {heading}
          <OutcomeWord outcome={grade.outcome} className="text-ui font-semibold" />
        </h3>
      ) : null}
      <Section title="What to improve" as={level}>
        <Lines lines={grade.improve} />
      </Section>
      <Section title="What went well" as={level}>
        {grade.wentWell.length > 0 ? <Lines lines={grade.wentWell} /> : <p className="mt-2 text-body text-muted-foreground">Nothing stood out.</p>}
      </Section>
      <Section title="How each part scored" as={level}>
        <CriteriaList scores={grade.scores} />
      </Section>
      <Section title="Your line" as={level}>
        <blockquote className="mt-2 rounded-lg bg-muted px-3.5 py-2.5 text-body">{grade.yourLine || "You left the answer empty."}</blockquote>
      </Section>
      {grade.strong || grade.noStrong ? (
        <Section title="What a strong answer says" as={level}>
          <p className={cn("mt-2 text-body", !grade.strong && "text-muted-foreground")}>{grade.strong || "No line was saved for this attempt."}</p>
        </Section>
      ) : null}
    </div>
  );
}

function AttemptBodyView({ view }: { view: AttemptView }) {
  const conversation = view.turns.length > 0;
  return (
    <div className="space-y-6">
      <Section title="Your task">
        <p className="mt-2 text-body font-semibold">{view.task}</p>
      </Section>
      {view.changed ? (
        <Section title="What changed">
          <Markdown text={view.changed} className="mt-2 text-body" />
        </Section>
      ) : null}
      {view.grades.map((grade, i) => (
        <GradeBlock key={i} grade={grade} heading={view.grades.length > 1 ? (i === 0 ? "First try" : "After the revision") : null} />
      ))}
      {conversation ? (
        <Section title="The conversation">
          <div className="mt-3">
            <Thread turns={view.turns} />
          </div>
        </Section>
      ) : (
        view.answers.map((text, i) => (
          <Section key={i} title={view.answers.length > 1 ? (i === 0 ? "Your first try" : "Your revision") : "Your answer"}>
            <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-muted px-3.5 py-2.5 font-mono text-ui leading-relaxed">{text}</p>
          </Section>
        ))
      )}
    </div>
  );
}

/** Loads the saved attempt when its row opens. */
function AttemptBody({ attemptId }: { attemptId: string }) {
  const source = useHistorySource();
  const loaded = useLoaded(() => source.attempt(attemptId), attemptId, "The attempt could not be loaded.");
  if (loaded.error !== null) {
    return loaded.status === 404 ? (
      <p className="text-ui text-muted-foreground">{NO_DETAIL}</p>
    ) : (
      <Alert tone="bad" role="alert" icon={<WarnIcon size={16} />} title="This attempt could not be loaded" actions={<Button onClick={loaded.reload}>Try again</Button>}>
        {loaded.error}
      </Alert>
    );
  }
  if (!loaded.data) {
    return (
      <div role="status" className="space-y-3">
        <span className="sr-only">Loading the attempt…</span>
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-24" />
      </div>
    );
  }
  return <AttemptBodyView view={loaded.data} />;
}

function isRecent(row: DrillAttemptRow | RecentAttemptRow): row is RecentAttemptRow {
  return "drill" in row;
}

function AttemptItem({ row, showKind }: { row: DrillAttemptRow | RecentAttemptRow; showKind: boolean }) {
  const [open, setOpen] = useState(false);
  const panel = `attempt-${row.id}`;
  const drill = showKind && isRecent(row) ? row.title : null;
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen((v) => !v)}
        className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-start gap-3 rounded-md px-2 py-2.5 text-left text-ui transition-colors hover:bg-muted"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
          <span className="whitespace-nowrap text-muted-foreground max-sm:order-2 sm:w-[7.5rem] sm:shrink-0">{formatDateTime(row.at)}</span>
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-1 max-sm:order-1">
            <span className="min-w-0 break-words font-medium">{drill ?? row.problemTitle}</span>
            {drill ? <span className="min-w-0 break-words text-muted-foreground">{row.problemTitle}</span> : null}
            <ChangedTag row={row} />
          </span>
          <span className="flex flex-wrap items-baseline gap-x-3 max-sm:order-3 sm:justify-end">
            {row.revised ? <span className="text-meta text-muted-foreground max-sm:order-2">after a revision</span> : null}
            <OutcomeWord outcome={row.outcome} className="font-medium" />
            <span className="tabular-nums text-muted-foreground sm:w-8 sm:text-right">
              {row.scores.length > 0 ? (
                <>
                  <span aria-hidden="true">{meanScore(row.scores)}</span>
                  <span className="sr-only">Scores: {scoreList(row.scores)}</span>
                </>
              ) : null}
            </span>
          </span>
        </span>
        <ChevronRightIcon size={16} className={cn("mt-0.5 shrink-0 text-faint transition-transform", open && "rotate-90")} />
      </button>
      <div id={panel} hidden={!open} className="pb-8 pt-3">
        {open ? (
          <div className="space-y-6">
            <p className="text-ui text-muted-foreground">{spent(row)}</p>
            {row.legacy ? <p className="text-ui text-muted-foreground">{NO_DETAIL}</p> : <AttemptBody attemptId={row.id} />}
            {isRecent(row) && row.drillId ? (
              <p>
                <Link href={drillDetailPath(row.drillId)} className="inline-block py-2.5 text-ui font-semibold text-primary-text underline-offset-4 hover:underline">
                  See the history of this drill
                </Link>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

function spent(row: DrillAttemptRow): string {
  const parts = [row.seconds === null ? null : `Time ${formatSeconds(row.seconds)}`, row.costUsd === null ? null : `cost ${formatCost(row.costUsd)}`].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "No time or cost recorded";
}

/** Attempts as rows that open in place. A recent list passes `showKind`, because its rows mix drill kinds. */
export function AttemptList({ rows, showKind = false, label }: { rows: readonly (DrillAttemptRow | RecentAttemptRow)[]; showKind?: boolean; label: string }) {
  return (
    <ul aria-label={label} className="divide-y divide-border/60">
      {rows.map((row) => (
        <AttemptItem key={row.id} row={row} showKind={showKind} />
      ))}
    </ul>
  );
}

/** The newest attempts of every kind, on the Drills side of Practice. */
export function RecentAttempts() {
  const source = useHistorySource();
  const loaded = useLoaded(() => source.attempts(RECENT_ATTEMPTS), "recent", "The recent attempts could not be loaded.");
  return (
    <section aria-labelledby="recent-attempts">
      <SectionTitle id="recent-attempts">Recent attempts</SectionTitle>
      {loaded.error !== null ? (
        <Alert tone="bad" role="alert" icon={<WarnIcon size={16} />} title="The recent attempts could not be loaded" actions={<Button onClick={loaded.reload}>Try again</Button>}>
          {loaded.error}
        </Alert>
      ) : !loaded.data ? (
        <div role="status" className="space-y-2">
          <span className="sr-only">Loading recent attempts…</span>
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : loaded.data.length === 0 ? (
        <p className="text-ui text-muted-foreground">No drill has been graded yet. Each attempt you finish is listed here.</p>
      ) : (
        <AttemptList rows={loaded.data} showKind label="Recent drill attempts" />
      )}
    </section>
  );
}

/** One queued drill: where it stands and every attempt that counted for it. */
export function DrillDetailPage({ ctx, drillId }: { ctx: PageContext; drillId: string }) {
  const source = useHistorySource();
  const loaded = useLoaded(() => source.drill(drillId), drillId, "The drill could not be loaded.");
  useEffect(() => {
    document.title = "Drill history · Sparmate";
  }, []);
  const detail = loaded.data;
  return (
    <PageShell testMode={ctx.testMode}>
      <div className="reveal-children mx-auto max-w-[800px] space-y-10">
        <div>
          <Button asChild variant="ghost" size="sm" className="-mb-6 -ml-3 max-sm:h-10">
            <Link href="/practice/drills">
              <ArrowLeftIcon size={14} />
              Drills
            </Link>
          </Button>
        </div>
        {loaded.error !== null ? (
          <Alert
            tone="bad"
            role="alert"
            icon={<WarnIcon size={16} />}
            title={loaded.status === 404 ? "This drill is not in your schedule" : "The drill could not be loaded"}
            actions={loaded.status === 404 ? undefined : <Button onClick={loaded.reload}>Try again</Button>}
          >
            {loaded.error}
          </Alert>
        ) : !detail ? (
          <div role="status" className="space-y-6">
            <span className="sr-only">Loading the drill…</span>
            <Skeleton className="h-24" />
            <Skeleton className="h-40" />
          </div>
        ) : (
          <DrillDetailBody detail={detail} />
        )}
      </div>
    </PageShell>
  );
}

function DrillDetailBody({ detail }: { detail: DrillDetail }) {
  const { item, attempts, today } = detail;
  const open = item.status === "open";
  const used = [...new Set(attempts.map((a) => a.problemTitle))];
  const elsewhere = open && item.originProblemTitle !== item.problemTitle;
  return (
    <>
      <PageHeader
        kicker={
          <span className="inline-flex items-center gap-1.5">
            <DrillIcon drill={item.drill} size={16} />
            <span>
              {DRILL_INFO[item.drill].title}, <span className={cn(!open && "font-semibold text-success")}>{open ? "open" : "closed"}</span>
            </span>
          </span>
        }
        title={item.gapTitle}
        aside={
          open ? (
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <Button asChild size="lg" variant="default">
                <Link href={drillPath({ drill: item.drill, problemId: item.problemId, drillId: item.id })}>Start drill</Link>
              </Button>
              {item.dueOn > today ? <p className="text-ui text-muted-foreground">{earlyNote(item.dueOn, today)}</p> : null}
            </div>
          ) : null
        }
      />
      <section aria-label="Where this drill stands" className="space-y-5">
        <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          <div>
            <dt className="flex items-center gap-1 text-meta text-muted-foreground">
              Interview-ready results
              <InfoTip label="How a gap closes">{HOW_A_GAP_CLOSES}</InfoTip>
            </dt>
            <dd className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-body font-semibold">
              <span className="whitespace-nowrap">
                {item.passes} of {READY_TO_CLOSE}
              </span>
              <Pips filled={item.passes} />
            </dd>
          </div>
          <div>
            <dt className="text-meta text-muted-foreground">{open ? "Comes back" : "Status"}</dt>
            <dd className="mt-1 text-body font-semibold">
              {open ? (
                <>
                  {dueText(item, today)}
                  {overdueSince(item, today) ? <small className="ml-2 text-meta font-medium text-muted-foreground">{overdueSince(item, today)}</small> : null}
                </>
              ) : (
                "Gap closed"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-meta text-muted-foreground">{open ? "Next problem" : "From your round on"}</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-body font-semibold">
              <span className="min-w-0 break-words">{open ? item.problemTitle : item.originProblemTitle}</span>
              {open ? <ChangedTag row={item} /> : null}
            </dd>
          </div>
          <div>
            <dt className="text-meta text-muted-foreground">Problems it has used</dt>
            <dd className="mt-1 text-body">{used.length > 0 ? used.join(", ") : "None yet"}</dd>
          </div>
        </dl>
        {item.proofs.length > 0 || elsewhere ? (
          <div className="space-y-1 text-ui text-muted-foreground">
            {item.proofs.length > 0 ? <p>Interview-ready on: {item.proofs.join(", ")}.</p> : null}
            {elsewhere ? <p>The gap came from your round on {item.originProblemTitle}.</p> : null}
          </div>
        ) : null}
      </section>
      <section aria-labelledby="attempts-title">
        <SectionTitle id="attempts-title" aside={attempts.length > 1 ? <Trend attempts={attempts} /> : null}>
          Attempts
        </SectionTitle>
        {attempts.length === 0 ? (
          <p className="text-ui text-muted-foreground">No attempt has counted for this drill yet. The first one appears here after you grade it.</p>
        ) : (
          <AttemptList rows={attempts} label="Attempts for this drill" />
        )}
      </section>
    </>
  );
}

const TREND_TONE = { ready: "text-success", getting_there: "text-warning", needs_work: "text-destructive" } as const;

/** The scores in a row, oldest first, each in the colour of its outcome. */
function Trend({ attempts }: { attempts: readonly DrillAttemptRow[] }) {
  return (
    <ol aria-label="Trend, oldest first" className="flex flex-wrap items-center gap-x-1.5 tabular-nums">
      {attempts.toReversed().map((a, i) => (
        <li key={a.id} className="flex items-center gap-1.5">
          {i > 0 ? <span aria-hidden="true">→</span> : null}
          <span aria-hidden="true" className={cn("font-medium", TREND_TONE[a.outcome])}>
            {a.scores.length > 0 ? meanScore(a.scores) : "–"}
          </span>
          <span className="sr-only">
            {OUTCOME_LABEL[a.outcome]}
            {a.scores.length > 0 ? `, ${meanScore(a.scores)} of 4` : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}
