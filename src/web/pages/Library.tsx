import { useEffect, useRef, useState, type ReactNode } from "react";
import type { GymSummary } from "../../shared/drills";
import type { Mode } from "../../shared/phases";
import { ROUND_TYPES, type Track } from "../../shared/roundTypes";
import { modeFor } from "../../shared/today";
import type { ProblemSummary, SessionHistoryItem } from "../../shared/types";
import { WarnIcon } from "../components/icons";
import { SkillMeter } from "../components/SkillMeter";
import { StandingPill } from "../components/StandingPill";
import { GUIDED_HINT, INTERVIEW_HINT, TRACK_TITLE_SHORT } from "../components/study";
import { Alert, Button, Card, Popover, PopoverContent, PopoverTrigger, Segmented, Skeleton, cn } from "../components/ui";
import { MODE_LABEL } from "../lib/format";
import {
  FILTER_LABEL,
  doneCount,
  drillWhen,
  dueDrills,
  lastResultText,
  libraryGroups,
  libraryRow,
  nextUp,
  typeSkills,
  type LibraryFilter,
  type LibraryGroup,
  type LibraryRow,
  type NextUp,
} from "../lib/library";
import { redoDueText } from "../lib/redoDue";
import { scrollToInScroller } from "../lib/scrollInScroller";
import { shortTitle } from "../lib/standing";
import { startKey, type StudyData } from "../lib/useStudyData";
import { Link, drillPath } from "../router";
import type { PageContext } from "./context";

const DEBRIEF_MINUTES = 15;
/** How many rows a long group shows before the rest wait behind a button. */
const GROUP_SHOWN = 5;

export interface TypeView {
  filter: LibraryFilter;
  selected: string | null;
  /** The groups shown in full. */
  expanded: LibraryGroup["id"][];
}

const FIRST_VIEW: TypeView = { filter: "all", selected: null, expanded: [] };

/** The heading of one Practice pane, with a quiet note or action at the end of its line. */
export function PaneHeading({ title, aside }: { title: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 lg:min-h-11">
      <h2 className="text-title font-semibold">{title}</h2>
      {aside ? <div className="text-ui text-muted-foreground">{aside}</div> : null}
    </div>
  );
}

/** One round type: the problem to do next, every problem of the type, its skills and its drills. */
export function TypePane({
  track,
  data,
  gym,
  ctx,
  now,
  view = FIRST_VIEW,
  onView,
}: {
  track: Track;
  data: StudyData;
  gym: GymSummary | null;
  ctx: PageContext;
  now: Date;
  view?: TypeView;
  onView: (view: TypeView) => void;
}) {
  const { problems, history, error } = data;
  const panel = useRef<HTMLElement>(null);
  const { done, total } = doneCount(problems ?? [], track);
  const groups = libraryGroups(problems ?? [], history ?? [], track, view.filter, now);
  const next = nextUp(problems ?? [], history ?? [], track, ctx.settings.weeklyPlan, now);
  const chosen = problems?.find((p) => p.id === view.selected) ?? next?.problem ?? null;

  const select = (id: string) => {
    onView({ ...view, selected: id });
    // On a narrow screen the panel may be out of sight above the row, so bring it into view.
    if (typeof matchMedia === "function" && !matchMedia("(min-width: 1024px)").matches) scrollToInScroller(panel.current, { behavior: "smooth" });
  };

  return (
    <div>
      <PaneHeading title={TRACK_TITLE_SHORT[track]} aside={problems ? `${done} of ${total} done` : null} />
      {data.startError ? (
        <Alert tone="bad" role="alert" icon={<WarnIcon size={16} />} className="mt-4">
          {data.startError}
        </Alert>
      ) : null}
      {error ? (
        <Alert
          tone="bad"
          role="alert"
          icon={<WarnIcon size={16} />}
          className="mt-4"
          title="The problem list could not be loaded"
          actions={<Button onClick={data.reload}>Try again</Button>}
        >
          {error}
        </Alert>
      ) : null}
      {problems === null ? (
        error ? null : (
          <div role="status" className="mt-5 space-y-8">
            <span className="sr-only">Loading problems…</span>
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-72 rounded-xl" />
          </div>
        )
      ) : (
        <>
          <section ref={panel} aria-label="Problem details" className="mb-7 mt-4 scroll-mt-[calc(var(--header-h)+1rem)]">
            <ProblemPanel problem={chosen} next={next} history={history ?? []} data={data} ctx={ctx} now={now} />
          </section>
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-11 gap-y-10 md:grid-cols-[minmax(0,1fr)_272px]">
            <ProblemList track={track} groups={groups} data={data} view={view} onView={onView} onSelect={select} />
            <div className="space-y-6">
              <Skills track={track} history={history ?? []} gym={gym} now={now} />
              {gym ? <DrillsDue track={track} gym={gym} problems={problems} /> : null}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ProblemPanel({
  problem,
  next,
  history,
  data,
  ctx,
  now,
}: {
  problem: ProblemSummary | null;
  next: NextUp | null;
  history: readonly SessionHistoryItem[];
  data: StudyData;
  ctx: PageContext;
  now: Date;
}) {
  const defaultMode = problem ? modeFor(problem) : "interview";
  const [mode, setMode] = useState<Mode>(defaultMode);
  useEffect(() => setMode(defaultMode), [problem?.id, defaultMode]);

  if (!problem) {
    return (
      <Card variant="wash" className="flex flex-wrap items-center justify-between gap-4 px-[22px] py-5">
        <p className="text-ui text-muted-foreground">No new problem is left here. Choose one from the list to do it again.</p>
        <Button asChild variant="default" size="lg">
          <Link href="/practice/new">Practise any question</Link>
        </Button>
      </Card>
    );
  }

  const { standing, openId } = libraryRow(problem, history, now);
  const label = problem.id === next?.problem.id ? next.label : openId ? "Unfinished round" : standing?.kind === "redo" ? "Redo due" : "Selected";
  const minutes = ctx.settings.durations[problem.track] ?? ROUND_TYPES[problem.track].baseMinutes;
  const lastDebrief = problem.lastAttempt && history.find((h) => h.id === problem.lastAttempt?.sessionId && (h.status === "debriefed" || h.status === "failed"));
  const result = lastResultText(problem);
  const key = startKey(problem.id, mode);

  return (
    <Card variant="wash" className="flex flex-wrap items-center gap-x-4 gap-y-4 px-[22px] py-5">
      <div className="min-w-[15rem] flex-1">
        <p className="text-meta text-muted-foreground">{label}</p>
        <h3 className="text-[22px] font-semibold leading-7 tracking-[-0.03em]">{problem.title}</h3>
        {problem.summary ? <p className="text-ui text-muted-foreground">&ldquo;{problem.summary}&rdquo;</p> : null}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
          <span>
            <span className="capitalize">{problem.difficulty}</span>, {mode === "guided" ? "no time limit" : `${minutes} min`}, then a {DEBRIEF_MINUTES} min debrief
          </span>
          {problem.custom ? <span>Your question</span> : null}
          <StandingPill standing={standing} />
          {standing?.kind === "redo" ? <span>{redoDueText(problem.redoDueOn ?? null, now)}</span> : null}
          {result && standing?.kind !== "passed" ? <span>Last try: {result}</span> : null}
          {lastDebrief ? (
            <Link href={`/session/${lastDebrief.id}`} className="rounded text-primary-text underline underline-offset-4 max-sm:py-3">
              Open the last debrief
            </Link>
          ) : null}
          {openId ? null : <ModeHelp />}
        </div>
        {openId ? <p className="mt-2 text-meta text-muted-foreground">You did not finish this round. Finish it before you start another.</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        {openId ? (
          <Button asChild size="lg" variant="default">
            <Link href={`/session/${openId}`}>Resume</Link>
          </Button>
        ) : (
          <>
            <Segmented
              label="Mode"
              value={mode}
              onChange={setMode}
              className="bg-transparent p-0 ring-0 max-sm:[&>button]:h-10 [&>[data-state=checked]]:bg-accent [&>[data-state=checked]]:ring-0"
              options={[
                { value: "interview", label: MODE_LABEL.interview, title: INTERVIEW_HINT },
                { value: "guided", label: MODE_LABEL.guided, title: GUIDED_HINT },
              ]}
            />
            <Button size="lg" variant="default" busy={data.starting === key} disabled={data.starting !== null} onClick={() => data.start(problem.id, mode)}>
              Start round
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}

function ModeHelp() {
  return (
    <Popover>
      <PopoverTrigger className="rounded underline decoration-border-strong underline-offset-4 hover:text-foreground max-sm:py-3">About the modes</PopoverTrigger>
      <PopoverContent className="space-y-2 text-ui">
        <p>
          <b>Interview:</b> {INTERVIEW_HINT} The clock starts as soon as the round opens. You can pause it.
        </p>
        <p>
          <b>Guided:</b> {GUIDED_HINT} It has no clock, and you can stop at any step.
        </p>
      </PopoverContent>
    </Popover>
  );
}

function ProblemList({
  track,
  groups,
  data,
  view,
  onView,
  onSelect,
}: {
  track: Track;
  groups: LibraryGroup[];
  data: StudyData;
  view: TypeView;
  onView: (view: TypeView) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <section aria-labelledby="problems-title" className="min-w-0">
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 id="problems-title" className="text-body font-semibold">
          Problems
        </h3>
        <Segmented
          label="Show"
          size="sm"
          value={view.filter}
          onChange={(filter) => onView({ ...view, filter })}
          className="-mr-2 flex-wrap bg-transparent p-0 ring-0 max-sm:-ml-2.5 max-sm:[&>button]:h-10 [&>button]:px-2.5 [&>[data-state=checked]]:bg-accent [&>[data-state=checked]]:ring-0"
          options={(Object.keys(FILTER_LABEL) as LibraryFilter[]).map((value) => ({ value, label: FILTER_LABEL[value] }))}
        />
      </div>
      {groups.length === 0 ? (
        <div className="flex flex-wrap items-center gap-3 py-5 text-ui text-muted-foreground">
          <p>
            {view.filter === "mine"
              ? "No questions of your own yet."
              : view.filter === "redo"
                ? "No redo is due."
                : view.filter === "fresh"
                  ? "You have tried every problem here."
                  : "No problems here."}
          </p>
          {view.filter === "mine" ? (
            <Button asChild size="sm" variant="outline" className="max-sm:h-10">
              <Link href="/practice/new">Add one</Link>
            </Button>
          ) : view.filter === "all" ? null : (
            <Button size="sm" variant="outline" className="max-sm:h-10" onClick={() => onView({ ...view, filter: "all" })}>
              Show all
            </Button>
          )}
        </div>
      ) : (
        groups.map((group) => {
          const long = group.rows.length > GROUP_SHOWN;
          const open = view.expanded.includes(group.id);
          const rows = long && !open ? group.rows.slice(0, GROUP_SHOWN) : group.rows;
          const id = `${track}-${group.id}`;
          return (
            <div key={group.id} className="mt-1 first-of-type:mt-0 [&+div]:mt-4">
              <h4 id={id} className="py-1.5 text-meta font-normal text-muted-foreground">
                {group.label}
                {long ? `, ${group.rows.length}` : ""}
              </h4>
              <ul aria-labelledby={id}>
                {rows.map((row) => (
                  <ProblemRow key={row.problem.id} row={row} data={data} selected={view.selected === row.problem.id} onSelect={() => onSelect(row.problem.id)} />
                ))}
              </ul>
              {long ? (
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => onView({ ...view, expanded: open ? view.expanded.filter((g) => g !== group.id) : [...view.expanded, group.id] })}
                  className="h-9 rounded text-meta font-medium text-muted-foreground hover:text-foreground max-sm:h-11"
                >
                  {open ? "Show fewer" : `Show ${group.rows.length - GROUP_SHOWN} more`}
                </button>
              ) : null}
            </div>
          );
        })
      )}
    </section>
  );
}

// Beside a mouse the action takes the pill's place on hover or keyboard focus. A touch screen or a phone shows both.
const ROW_ACTION =
  "relative z-10 inline-flex h-8 items-center rounded-md px-1 text-ui font-medium text-foreground transition-opacity max-sm:h-10 sm:[@media(hover:hover)]:opacity-0 sm:[@media(hover:hover)]:group-hover:opacity-100 sm:[@media(hover:hover)]:group-has-focus-visible:opacity-100";
const ROW_PILL = "transition-opacity sm:[@media(hover:hover)]:group-hover:opacity-0 sm:[@media(hover:hover)]:group-has-focus-visible:opacity-0";

function ProblemRow({ row, data, selected, onSelect }: { row: LibraryRow; data: StudyData; selected: boolean; onSelect: () => void }) {
  const { problem, standing, openId } = row;
  const title = shortTitle(problem.title);
  const mode = modeFor(problem);
  const verb = openId ? "Resume" : standing ? "Redo" : "Start";
  return (
    <li
      className={cn(
        "group relative isolate grid min-h-[38px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-t border-border before:absolute before:-inset-x-3 before:inset-y-0 before:-z-10 before:rounded-lg before:transition-colors hover:before:bg-muted max-sm:min-h-[52px] sm:grid-cols-[minmax(0,1fr)_4.5rem_7.375rem]",
        selected && "before:bg-muted",
      )}
    >
      {/* The button's overlay makes the whole row choose the problem, under the action that sits above it. */}
      <button
        type="button"
        aria-pressed={selected}
        title={problem.title}
        onClick={onSelect}
        className="min-w-0 text-left text-ui after:absolute after:-inset-x-3 after:inset-y-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ring"
      >
        <span className="block truncate">{title}</span>
        <span className="block text-meta capitalize text-muted-foreground sm:hidden">{problem.difficulty}</span>
      </button>
      <span className="text-ui capitalize text-muted-foreground max-sm:hidden">{problem.difficulty}</span>
      <span className="flex items-center justify-end gap-3 sm:grid sm:justify-items-end sm:gap-0 sm:[&>*]:[grid-area:1/1] sm:[@media(hover:none)]:flex">
        <StandingPill standing={standing} className={ROW_PILL} />
        {openId ? (
          <Link href={`/session/${openId}`} aria-label={`Resume ${title}`} className={ROW_ACTION}>
            Resume
          </Link>
        ) : (
          <button type="button" aria-label={`${verb} ${title}`} disabled={data.starting !== null} onClick={() => data.start(problem.id, mode)} className={ROW_ACTION}>
            {data.starting === startKey(problem.id, mode) ? "Starting…" : verb}
          </button>
        )}
      </span>
    </li>
  );
}

function Skills({ track, history, gym, now }: { track: Track; history: readonly SessionHistoryItem[]; gym: GymSummary | null; now: Date }) {
  const { rows, weakId } = typeSkills(history, track, gym?.points ?? [], now);
  if (rows.length === 0) return <p className="text-ui text-muted-foreground">Skills appear after your first debrief.</p>;
  return (
    <section aria-labelledby="skills-title">
      <h3 id="skills-title" className="mb-1.5 text-body font-semibold">
        Skills
      </h3>
      <ul>
        {rows.map((row) => (
          <li key={row.id} className={cn("flex min-h-[30px] items-center justify-between gap-3 text-meta", row.id === weakId && "font-semibold")}>
            <span>{row.name}</span>
            <SkillMeter score={row.level} weak={row.id === weakId} label={`${row.name}: ${row.level.toFixed(1)} of 4${row.id === weakId ? ", your lowest" : ""}`} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function DrillsDue({ track, gym, problems }: { track: Track; gym: GymSummary; problems: readonly ProblemSummary[] }) {
  const due = dueDrills(gym, track, problems);
  return (
    <section aria-labelledby="drills-due-title">
      <h3 id="drills-due-title" className="mb-1.5 text-body font-semibold">
        Drills due
      </h3>
      {due.length === 0 ? <p className="text-meta text-muted-foreground">No drill is due.</p> : null}
      <ul>
        {due.map((row) => {
          const when = drillWhen(row.dueOn, gym.today);
          return (
            <li key={row.id}>
              <Link
                href={drillPath({ drill: row.drill, problemId: row.problemId, drillId: row.id })}
                aria-label={`${row.title} on ${row.problemTitle}, ${when.label}`}
                title={`${row.problemTitle}: ${row.gapTitle}`}
                className="-mx-2 flex min-h-[30px] items-center justify-between gap-3 rounded-md px-2 text-meta transition-colors hover:bg-muted max-sm:min-h-10"
              >
                <span className="truncate">{row.title}</span>
                <span className={cn("shrink-0", when.overdue ? "text-warning" : "text-muted-foreground")}>{when.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href="/practice/drills" className="inline-flex min-h-8 items-center rounded text-meta font-medium text-muted-foreground hover:text-foreground max-sm:min-h-10">
        All drills
      </Link>
    </section>
  );
}
