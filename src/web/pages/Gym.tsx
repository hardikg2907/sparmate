import { useMemo, useState } from "react";
import {
  DRILL_INFO,
  dueStatus,
  DRILL_TYPES,
  READY_INTERVAL_DAYS,
  READY_TO_CLOSE,
  REVISED_INTERVAL_DAYS,
  type DrillType,
  type GymClosedRow,
  type GymDrillRow,
  type GymSummary,
} from "../../shared/drills";
import { DrillIcon } from "../components/DrillIcon";
import { ArrowLeftIcon, ChevronRightIcon, WarnIcon } from "../components/icons";
import { SidePanel } from "../components/SidePanel";
import { InfoTip, TRACK_TITLE_SHORT, TrackChip } from "../components/study";
import { Alert, Badge, Button, Card, Skeleton, cn } from "../components/ui";
import { parseDay, shortDay } from "../lib/dates";
import type { GymData } from "../lib/useGym";
import { Link, drillDetailPath, drillPath } from "../router";
import { PaneHeading } from "./Library";

export const HOW_A_GAP_CLOSES = `Three interview-ready results in a row close the gap, on at least two different problems, and the last one on a first try. Each repeat uses another problem, or the same problem with a changed constraint. After a first-try ready result the next drill comes ${READY_INTERVAL_DAYS[0]} days later, then ${READY_INTERVAL_DAYS[1]}. Getting there, or ready only after a revision, brings it back in ${REVISED_INTERVAL_DAYS} days. Needs work starts again tomorrow.`;
/** How many closed drills show before the rest wait behind a button. */
const CLOSED_SHOWN = 5;

/** Due as a status. A drill that fell due earlier reads "Overdue", never a past date. */
export function dueText(row: Pick<GymDrillRow, "dueOn">, today: string): string {
  const status = dueStatus(row.dueOn, today);
  return status.tone === "later" && status.label === row.dueOn ? shortDay(parseDay(row.dueOn)) : status.label;
}

/** The day an overdue drill fell due, for small text beside "Overdue". Null when it is not overdue. */
export function overdueSince(row: Pick<GymDrillRow, "dueOn">, today: string): string | null {
  const status = dueStatus(row.dueOn, today);
  return status.since ? `since ${shortDay(parseDay(status.since))}` : null;
}

/** The drill's address, with its queue id when it came from the queue. */
function rowPath(row: GymDrillRow): string {
  return drillPath({ drill: row.drill, problemId: row.problemId, drillId: row.id });
}

export function Pips({ filled, onMesh }: { filled: number; onMesh?: boolean }) {
  return (
    <span className="inline-flex gap-1" role="img" aria-label={`${filled} of ${READY_TO_CLOSE} interview-ready results`}>
      {Array.from({ length: READY_TO_CLOSE }, (_, i) => (
        <b key={i} className={cn("h-1.5 w-[18px] rounded-sm", i < filled ? "bg-success-fill" : onMesh ? "bg-white/25" : "bg-border-strong/60")} />
      ))}
    </span>
  );
}

/** Marks a drill that asks the problem again with one changed constraint. */
export function ChangedTag({ row }: { row: Pick<GymDrillRow, "variantTitle"> }) {
  if (!row.variantTitle) return null;
  return (
    <Badge tone="accent" title={row.variantTitle}>
      Changed constraint
    </Badge>
  );
}

/** All drills: the next one, the others due and ahead, the closed ones, and every drill kind to start freely. */
export function DrillsPane({ data }: { data: GymData }) {
  const { gym, error } = data;
  const [allOpen, setAllOpen] = useState(false);
  const empty = gym !== null && gym.problems.length === 0 && gym.queue.length === 0;
  const due = gym?.queue.filter((r) => r.due) ?? [];
  const hero = due[0];
  const ahead = gym?.queue.filter((r) => !r.due) ?? [];

  return (
    <div>
      <PaneHeading
        title="Drills"
        aside={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            10 to 15 minutes on one skill
            {hero ? (
              <Button variant="outline" size="sm" className="max-sm:h-10" onClick={() => setAllOpen(true)}>
                Train any skill
              </Button>
            ) : null}
          </span>
        }
      />
      {error ? (
        <Alert
          tone="bad"
          role="alert"
          icon={<WarnIcon size={16} />}
          className="mt-4"
          title="The drills could not be loaded"
          actions={<Button onClick={data.reload}>Try again</Button>}
        >
          {error}
        </Alert>
      ) : null}
      {!gym ? (
        error ? null : (
          <div className="mt-5 space-y-8" role="status">
            <span className="sr-only">Loading drills…</span>
            <Skeleton className="h-44 rounded-xl" />
            <Skeleton className="h-56 rounded-xl" />
          </div>
        )
      ) : empty ? (
        <NothingYet />
      ) : (
        <div className="mt-4 space-y-8">
          {hero ? <Hero row={hero} today={gym.today} /> : <NothingDue gym={gym} onAll={() => setAllOpen(true)} />}
          <Queue id="due-drills" title="Also due" rows={due.slice(1)} today={gym.today} />
          <Queue id="upcoming-drills" title="Upcoming" rows={ahead} today={gym.today} />
          {gym.closed.length > 0 ? <ClosedDrills rows={gym.closed} /> : null}
        </div>
      )}
      {allOpen && gym ? <AllDrillsPanel gym={gym} onClose={() => setAllOpen(false)} /> : null}
    </div>
  );
}

function Hero({ row, today }: { row: GymDrillRow; today: string }) {
  const since = overdueSince(row, today);
  return (
    <Card variant="wash" className="px-[22px] py-5">
      <p className="text-meta text-muted-foreground">Next drill</p>
      <h3 className="text-[22px] font-semibold leading-7 tracking-[-0.03em]">{row.title}</h3>
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-ui text-muted-foreground">
        <span>On {row.problemTitle}</span>
        <ChangedTag row={row} />
      </p>
      <p className="mt-1 text-ui text-muted-foreground">
        Gap: {row.gapTitle}
        {row.originProblemTitle !== row.problemTitle ? `, from your round on ${row.originProblemTitle}` : ""}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
        <span>{row.minutes} min</span>
        <span className={since ? "text-warning" : undefined}>{since ? `Overdue ${since}` : "Due today"}</span>
        <span className="flex items-center gap-2">
          <Pips filled={row.passes} />
          {row.passes} of {READY_TO_CLOSE} ready
          <InfoTip label="How a gap closes">{HOW_A_GAP_CLOSES}</InfoTip>
        </span>
      </div>
      {row.task ? <p className="mt-3 max-w-[62ch] text-ui">{row.task}</p> : null}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button asChild size="lg" variant="default">
          <Link href={rowPath(row)}>Start drill</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href={drillDetailPath(row.id)}>History</Link>
        </Button>
      </div>
    </Card>
  );
}

function Queue({ id, title, rows, today }: { id: string; title: string; rows: GymDrillRow[]; today: string }) {
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="mb-1.5 text-body font-semibold">
        {title}
      </h3>
      <ul className="divide-y divide-border border-t border-border">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center gap-4">
            <Link href={rowPath(row)} className="-mx-3 flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-0.5 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted">
              <span className="min-w-0 flex-1 basis-56">
                <span className="flex flex-wrap items-center gap-x-2 text-ui font-medium">
                  {row.title}
                  <ChangedTag row={row} />
                </span>
                <span className="block break-words text-meta text-muted-foreground">
                  {row.problemTitle}: {row.gapTitle}
                </span>
                {row.topic ? <span className="block break-words text-meta text-muted-foreground">Topic: {row.topic}</span> : null}
              </span>
              <span className={cn("text-meta", row.dueOn < today ? "text-warning" : "text-muted-foreground")}>
                {dueText(row, today)}
                {overdueSince(row, today) ? ` ${overdueSince(row, today)}` : ""}
              </span>
            </Link>
            <Link
              href={drillDetailPath(row.id)}
              aria-label={`History of ${row.title}: ${row.gapTitle}`}
              className="flex min-h-10 shrink-0 items-center rounded-md text-meta font-medium text-muted-foreground hover:text-foreground"
            >
              History
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Drills that reached three interview-ready results. Each links to its history. */
function ClosedDrills({ rows }: { rows: GymClosedRow[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, CLOSED_SHOWN);
  return (
    <section aria-labelledby="closed-drills">
      <h3 id="closed-drills" className="mb-1.5 text-body font-semibold">
        Closed drills
      </h3>
      <ul className="divide-y divide-border border-t border-border">
        {shown.map((row) => (
          <li key={row.id}>
            <Link href={drillDetailPath(row.id)} className="-mx-3 flex flex-wrap items-center gap-x-4 gap-y-0.5 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted">
              <span className="min-w-0 flex-1 basis-56">
                <span className="block text-ui font-medium">{row.title}</span>
                <span className="block break-words text-meta text-muted-foreground">{row.gapTitle}</span>
                <span className="block break-words text-meta text-muted-foreground">From your round on {row.originProblemTitle}</span>
              </span>
              <span className="text-meta text-muted-foreground">Closed {shortDay(parseDay(row.closedOn))}</span>
            </Link>
          </li>
        ))}
      </ul>
      {rows.length > CLOSED_SHOWN ? (
        <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="h-10 rounded text-meta font-medium text-muted-foreground hover:text-foreground">
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      ) : null}
    </section>
  );
}

function NothingDue({ gym, onAll }: { gym: GymSummary; onAll: () => void }) {
  const next = gym.queue[0];
  return (
    <Card variant="wash" className="px-[22px] py-5">
      <h3 className="text-[22px] font-semibold leading-7 tracking-[-0.03em]">Nothing due</h3>
      <p className="mt-1 max-w-[56ch] text-ui text-muted-foreground">
        {next
          ? `Your next drill is ${next.title.toLowerCase()} on ${next.problemTitle}${next.variantTitle ? " with a changed constraint" : ""}, due ${dueText(next, gym.today)}.`
          : "A drill appears the day after a debrief names a gap. You can also train any skill now."}
      </p>
      <Button size="lg" variant="default" className="mt-4" onClick={onAll}>
        Train any skill
      </Button>
    </Card>
  );
}

function NothingYet() {
  return (
    <Card variant="wash" className="mt-4 px-[22px] py-5">
      <h3 className="text-[22px] font-semibold leading-7 tracking-[-0.03em]">Drills start after your first round</h3>
      <p className="mt-2 max-w-[60ch] text-ui text-muted-foreground">
        A drill trains one gap from a round you played, so it never gives away a problem you have not met. Finish a round and read its debrief, and your first drill appears the
        next day. A question you prepare yourself can be drilled at once, with no round played.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button asChild size="lg" variant="default">
          <Link href="/practice">Pick a round in Practice</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/practice/new">Prepare a question</Link>
        </Button>
      </div>
    </Card>
  );
}

/** Every drill kind, to start freely. A free drill uses a problem the candidate has played, and it counts for a queued drill only when it matches one. */
function AllDrillsPanel({ gym, onClose }: { gym: GymSummary; onClose: () => void }) {
  const [picked, setPicked] = useState<DrillType | null>(null);
  const problems = useMemo(() => (picked ? gym.problems.filter((p) => p.drills.includes(picked)) : []), [gym.problems, picked]);
  const info = picked ? DRILL_INFO[picked] : null;
  return (
    <SidePanel
      kicker={picked ? "Choose a problem" : "10 to 15 minutes each"}
      title={info?.title ?? "Train any skill"}
      onClose={onClose}
      footer={
        picked ? (
          <Button variant="ghost" onClick={() => setPicked(null)}>
            <ArrowLeftIcon size={14} />
            All skills
          </Button>
        ) : null
      }
    >
      {!picked ? (
        <ul className="divide-y divide-border">
          {DRILL_TYPES.map((drill) => {
            const available = gym.problems.filter((p) => p.drills.includes(drill)).length;
            return (
              <li key={drill}>
                <button
                  type="button"
                  disabled={available === 0}
                  onClick={() => setPicked(drill)}
                  className="-mx-3 flex w-[calc(100%+1.5rem)] items-center gap-4 rounded-lg px-3 py-4 text-left transition-colors enabled:hover:bg-muted disabled:opacity-50"
                >
                  <span className="text-muted-foreground" aria-hidden="true">
                    <DrillIcon drill={drill} size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold">{DRILL_INFO[drill].title}</span>
                    <span className="block text-ui text-muted-foreground">{DRILL_INFO[drill].about}</span>
                    <span className="mt-0.5 block text-meta text-muted-foreground">
                      {available === 0 ? "Play a round or prepare a question of this track first" : `${DRILL_INFO[drill].minutes} min`}
                    </span>
                  </span>
                  <ChevronRightIcon size={16} className="shrink-0 text-muted-foreground" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="divide-y divide-border">
          {problems.map((problem) => (
            <li key={problem.id}>
              <Link
                href={drillPath({ drill: picked, problemId: problem.id })}
                aria-label={`${problem.title}, ${TRACK_TITLE_SHORT[problem.track]}: start ${DRILL_INFO[picked].title}`}
                className="-mx-3 flex items-center justify-between gap-3 rounded-lg px-3 py-3.5 transition-colors hover:bg-muted"
              >
                <span className="min-w-0">
                  <span className="block truncate text-body font-semibold">{problem.title}</span>
                  <span className="mt-1 block">
                    <TrackChip track={problem.track} />
                  </span>
                </span>
                <ChevronRightIcon size={16} className="shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SidePanel>
  );
}
