import { useState, type ReactNode } from "react";
import type { DsaResponse } from "../../../shared/dsa";
import type { Mode } from "../../../shared/phases";
import { localDay, type TodayHero, type UnfinishedRound } from "../../../shared/today";
import type { ProblemSummary, SessionHistoryItem } from "../../../shared/types";
import { DEFAULT_WEEKLY_PLAN, WEEKDAYS, weekStart, type DayKind } from "../../../shared/week";
import type { PageContext } from "../../pages/context";
import { shortDay, weekday, wholeMinutes } from "../../lib/dates";
import { MODE_LABEL } from "../../lib/format";
import { redoDueText, untriedText } from "../../lib/redoDue";
import { openStanding } from "../../lib/standing";
import { startKey, type StudyData } from "../../lib/useStudyData";
import { VERDICT_LABEL } from "../../lib/verdict";
import { Link, drillPath } from "../../router";
import { CheckIcon, ClockIcon, ExternalIcon, ListIcon, PauseIcon, PlayFilledIcon } from "../icons";
import { StandingPill } from "../StandingPill";
import { GUIDED_HINT, INTERVIEW_HINT, TRACK_TITLE_SHORT, TrackIcon } from "../study";
import { Button, Segmented, Skeleton, cn } from "../ui";
import { minutesFor } from "./minutes";
import { SetupChecklist, type SetupStep } from "./SetupChecklist";
import { SideList, StepPlan } from "./SideRows";
import { DAY_ICON, Tile } from "./Tile";
import { KIND_LABEL } from "./WeekStrip";
import type { GymDrillRow } from "../../../shared/drills";

const LEETCODE_URL = "https://leetcode.com/problemset/";
const DAY_TITLE: Record<DayKind, string> = { ...TRACK_TITLE_SHORT, dsa: "DSA", redo: "Redo", rest: "Rest" };
/** A longer title at the largest size wraps into a wall of letters. */
const SHORT_TITLE_CHARS = 24;

/** On a phone the main action sticks to the bottom of the screen, so it stays in reach while the page scrolls. */
function StartBar({ children }: { children: ReactNode }) {
  return <div className="today-start">{children}</div>;
}

/** The panel every state of the page's one job sits in. */
export const HERO_PANEL = "wash rounded-2xl border border-border p-5 sm:p-9";

/** The one block of the page: what kind of thing it is, a large title, the question, what to do, and its steps beside it. */
function Block({
  icon,
  kicker,
  title,
  side,
  children,
  actions,
}: {
  icon: ReactNode;
  kicker?: ReactNode;
  title: string;
  /** Sits right of the title, and under the actions where there is no room. */
  side?: ReactNode;
  children?: ReactNode;
  actions: ReactNode;
}) {
  return (
    <section aria-labelledby="hero-title" className={cn(HERO_PANEL, "grid items-center gap-x-16 gap-y-8", side && "lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]")}>
      <div className="flex h-full min-w-0 flex-col">
        <div className="mb-5 flex items-center gap-3">
          <Tile>{icon}</Tile>
          {kicker ? <p className="text-body text-muted-foreground">{kicker}</p> : null}
        </div>
        <h1 id="hero-title" className={cn("text-balance text-display font-bold text-foreground", title.length <= SHORT_TITLE_CHARS && "sm:text-mega")}>
          {title}
        </h1>
        {children}
        <div className="mt-auto flex flex-wrap items-center gap-x-2.5 gap-y-3 pt-7 max-sm:[&_.btn]:min-h-10">{actions}</div>
      </div>
      {side ? <div className="min-w-0">{side}</div> : null}
    </section>
  );
}

function Line({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("mt-3 max-w-[64ch] text-lead text-muted-foreground", className)}>{children}</p>;
}

function Question({ text }: { text: string | undefined }) {
  return text ? <Line className="sm:text-[19px] sm:leading-7">“{text}”</Line> : null;
}

/** The quiet last action of the row, flush with the text edge once it wraps under it. */
const QUIET_END = "text-muted-foreground max-sm:-ml-3.5";

function lastTryText(problem: ProblemSummary): string {
  const last = problem.lastAttempt;
  if (!last) return untriedText(problem);
  if (last.mode === "guided" && last.readiness)
    return last.readiness === "ready" ? "Your last try was ready for interview mode." : "Your last try was not yet ready for interview mode.";
  return last.verdict ? `Your last result was "${VERDICT_LABEL[last.verdict]}".` : "";
}

type ProblemPick = Extract<TodayHero, { kind: "problem" }>;

function ProblemHero({ hero, data, ctx, now }: { hero: ProblemPick; data: StudyData; ctx: PageContext; now: Date }) {
  const { problem } = hero;
  const [mode, setMode] = useState<Mode>(hero.mode);
  const minutes = minutesFor(problem.track, ctx.settings.durations);
  const attempt = data.history?.find((h) => h.id === problem.lastAttempt?.sessionId);
  const last = hero.reason === "redo" || problem.lastAttempt ? lastTryText(problem) : "";
  return (
    <Block
      icon={<TrackIcon track={problem.track} size={18} />}
      kicker={`${TRACK_TITLE_SHORT[problem.track]}, ${problem.difficulty}, ${mode === "guided" ? "no clock" : `${minutes} min`}`}
      title={problem.title}
      side={<StepPlan track={problem.track} minutes={minutes} last={attempt?.phaseTiming} />}
      actions={
        <>
          <StartBar>
            <Button size="lg" variant="default" busy={data.starting === startKey(problem.id, mode)} disabled={data.starting !== null} onClick={() => data.start(problem.id, mode)}>
              <PlayFilledIcon size={14} />
              Start round
            </Button>
          </StartBar>
          <Segmented
            label="Mode"
            value={mode}
            onChange={setMode}
            className="[&>*]:h-[38px] [&>*]:px-3.5 max-sm:[&>*]:h-10"
            options={[
              { value: "interview", label: MODE_LABEL.interview, title: INTERVIEW_HINT },
              { value: "guided", label: MODE_LABEL.guided, title: GUIDED_HINT },
            ]}
          />
          <Button asChild variant="ghost" className={QUIET_END}>
            <Link href="/practice">Pick another problem</Link>
          </Button>
        </>
      }
    >
      <Question text={problem.summary} />
      {last ? (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-ui text-muted-foreground">
          {hero.reason === "redo" ? (
            <StandingPill standing={{ kind: "redo", label: redoDueText(hero.dueOn, now).replace(/^(Due|No)/, (word) => `Redo ${word.toLowerCase()}`) }} />
          ) : null}
          <span>
            {last}{" "}
            {attempt?.status === "debriefed" ? (
              <Link href={`/session/${attempt.id}`} className="whitespace-nowrap text-primary-text underline underline-offset-4">
                Open the debrief
              </Link>
            ) : null}
          </span>
        </p>
      ) : null}
    </Block>
  );
}

/** What is left of an open round, or what it has used when it has no limit. */
function clockText(round: UnfinishedRound, now: Date): string {
  if (round.item.mode === "guided") return round.usedMs === null ? "No clock" : `${wholeMinutes(round.usedMs)} min used`;
  return openStanding(round.item, now).label;
}

function ResumeHero({ round, data, now, onDiscard }: { round: UnfinishedRound; data: StudyData; now: Date; onDiscard: (item: SessionHistoryItem) => void }) {
  const { item } = round;
  const busy = data.working !== null;
  return (
    <Block
      icon={<TrackIcon track={item.track} size={18} />}
      kicker={`${TRACK_TITLE_SHORT[item.track]}, ${MODE_LABEL[item.mode].toLowerCase()}`}
      title={item.title}
      side={
        item.clock ? (
          <StepPlan track={item.track} minutes={Math.round(item.clock.durationMs / 60_000)} at={item.at} here={item.status === "paused" ? "Paused here" : "You are here"} />
        ) : undefined
      }
      actions={
        <>
          <StartBar>
            <Button asChild size="lg" variant="default">
              <Link href={`/session/${item.id}`}>
                <PlayFilledIcon size={14} />
                Resume
              </Link>
            </Button>
          </StartBar>
          {round.canDebrief ? (
            <Button size="lg" busy={data.working === item.id} disabled={busy} onClick={() => void data.endAndDebrief(item.id)}>
              End and debrief
            </Button>
          ) : null}
          <Button size="lg" variant="ghost" disabled={busy} onClick={() => onDiscard(item)} className={QUIET_END}>
            Discard
          </Button>
        </>
      }
    >
      <Question text={data.problems?.find((p) => p.id === item.problemId)?.summary} />
      <p className="mt-4 flex items-center gap-2 text-body text-foreground">
        {item.pause ? <PauseIcon size={16} className="text-primary-text" /> : <ClockIcon size={16} className="text-primary-text" />}
        {clockText(round, now)}, {item.pause ? `paused ${shortDay(item.pause.pausedAt ?? item.createdAt)}` : `started ${shortDay(item.createdAt)}`}
      </p>
    </Block>
  );
}

/** One line on the week, in the words that say what to do next. */
function DsaLine({ username, dsa, loading }: { username: string | undefined; dsa: DsaResponse | null; loading: boolean }) {
  const settings = (label: string) => (
    <Link href="/settings" className="text-primary-text underline underline-offset-4">
      {label}
    </Link>
  );
  if (username === undefined || dsa?.status === "no_username") return <Line>{settings("Add your LeetCode username")} to count your weekly mediums.</Line>;
  if (!dsa || (dsa.status !== "ok" && dsa.status !== "stale")) {
    if (loading)
      return (
        <div role="status" className="mt-4">
          <span className="sr-only">Loading your DSA numbers…</span>
          <Skeleton className="h-4 w-64" />
        </div>
      );
    return (
      <Line>
        {dsa?.status === "not_found" ? "LeetCode could not find this username." : "LeetCode could not be read right now."} {settings("Check Settings")}
      </Line>
    );
  }
  const left = Math.max(0, dsa.weeklyGoal - dsa.week.mediums);
  const count = `${dsa.week.mediums} of ${dsa.weeklyGoal} mediums done`;
  return <Line>{left === 0 ? `Weekly goal met: ${count}.` : `${left} more by Sunday, ${count}.`}</Line>;
}

export interface HeroProps {
  hero: TodayHero;
  data: StudyData;
  ctx: PageContext;
  now: Date;
  dsa: DsaResponse | null;
  dsaLoading: boolean;
  due: readonly GymDrillRow[];
  /** The next planned days after today, soonest first. */
  upcoming: readonly { days: number; kind: DayKind }[];
  onDiscard: (item: SessionHistoryItem) => void;
}

export function Hero({ hero, data, ctx, now, dsa, dsaLoading, due, upcoming, onDiscard }: HeroProps) {
  if (hero.kind === "problem") return <ProblemHero key={hero.problem.id} hero={hero} data={data} ctx={ctx} now={now} />;
  if (hero.kind === "resume") return <ResumeHero round={hero.round} data={data} now={now} onDiscard={onDiscard} />;

  if (hero.kind === "dsa") {
    const { gap } = hero;
    const read = dsa !== null && (dsa.status === "ok" || dsa.status === "stale");
    const solved = read ? dsa.recent.filter((s) => localDay(new Date(s.solvedAt)) >= localDay(weekStart(now))).slice(0, 4) : [];
    return (
      <Block
        icon={<DAY_ICON.dsa size={18} />}
        side={
          solved.length > 0 ? (
            <SideList
              title="Solved this week"
              rows={solved.map((s) => ({
                id: s.slug,
                icon: <CheckIcon size={15} className="text-success" />,
                label: s.title,
                fact: s.difficulty ? s.difficulty[0]!.toUpperCase() + s.difficulty.slice(1).toLowerCase() : "",
              }))}
            />
          ) : undefined
        }
        kicker={`DSA, ${ctx.settings.dsaWeeklyGoal} mediums a week`}
        title="Solve on LeetCode"
        actions={
          <>
            <StartBar>
              <Button asChild size="lg" variant="default">
                <Link href="/practice/dsa">Open DSA practice</Link>
              </Button>
            </StartBar>
            <Button asChild size="lg">
              <a href={LEETCODE_URL} target="_blank" rel="noopener noreferrer">
                <ExternalIcon size={16} />
                Open LeetCode
              </a>
            </Button>
            {gap && due.length === 0 ? (
              <Button
                variant="ghost"
                className={QUIET_END}
                busy={data.starting === startKey(gap.item.problemId, "guided", gap.gap)}
                disabled={data.starting !== null}
                onClick={() => data.start(gap.item.problemId, "guided", { title: gap.gap.title, goodLooksLike: gap.gap.goodLooksLike, sourceSessionId: gap.item.id })}
              >
                Practise a gap, 20 min
              </Button>
            ) : null}
          </>
        }
      >
        <DsaLine username={ctx.settings.leetcodeUsername} dsa={dsa} loading={dsaLoading} />
        {gap && due.length === 0 ? (
          <p className="mt-3 text-ui text-muted-foreground">
            Gap: {gap.gap.title}, from {gap.item.title}.
          </p>
        ) : null}
      </Block>
    );
  }

  if (hero.kind === "rest") {
    const first = due[0];
    const next = upcoming[0];
    const dayName = (days: number) => (days === 1 ? "Tomorrow" : weekday(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)));
    return (
      <Block
        icon={<DAY_ICON.rest size={18} />}
        side={
          next ? (
            <SideList
              title="Coming up"
              rows={upcoming.map(({ days, kind }) => {
                const Icon = DAY_ICON[kind];
                return { id: String(days), icon: <Icon size={15} />, label: DAY_TITLE[kind], fact: dayName(days) };
              })}
            />
          ) : undefined
        }
        title="Rest day"
        actions={
          <>
            <Button asChild size="lg">
              <Link href="/practice">Pick a problem anyway</Link>
            </Button>
            {first ? (
              <Button asChild variant="ghost" className={QUIET_END}>
                <Link href={drillPath({ drill: first.drill, problemId: first.problemId, drillId: first.id })}>Do one drill anyway</Link>
              </Button>
            ) : null}
          </>
        }
      >
        <Line>
          No round is planned today.
          {next ? ` Next up is ${KIND_LABEL[next.kind]}, ${next.days === 1 ? "tomorrow" : `on ${dayName(next.days)}`}.` : null}
        </Line>
      </Block>
    );
  }

  return (
    <Block
      icon={<ListIcon size={18} />}
      title="Nothing to practise yet"
      actions={
        <>
          <Button asChild size="lg">
            <Link href="/practice">Open Practice</Link>
          </Button>
          <Button asChild size="lg" variant="ghost">
            <Link href="/practice/new">Practise any question</Link>
          </Button>
        </>
      }
    >
      <Line>Every problem is done, or none is loaded. Add your own question, or do one again from Practice.</Line>
    </Block>
  );
}

/** Before the first round: the setup steps in place of a pick, each with the one thing to do about it. */
export function FirstRunHero({ pick, data, ctx }: { pick: TodayHero; data: StudyData; ctx: PageContext }) {
  const plan = ctx.settings.weeklyPlan;
  const customPlan = plan.some((kind, i) => kind !== DEFAULT_WEEKLY_PLAN[i]);
  const hasName = ctx.settings.leetcodeUsername !== undefined;
  const problem = pick.kind === "problem" ? pick.problem : null;
  const mode = pick.kind === "problem" ? pick.mode : "interview";
  const key = problem ? startKey(problem.id, mode) : null;
  const first = problem ? minutesFor(problem.track, ctx.settings.durations) : 0;
  const settings = (label: string, primary: boolean) => (
    <Button asChild size="sm" variant={primary ? "default" : "outline"}>
      <Link href="/settings">{label}</Link>
    </Button>
  );
  const open = !customPlan ? "plan" : !hasName ? "name" : "round";
  const steps: SetupStep[] = [
    {
      id: "plan",
      title: "Set your weekly plan",
      detail: plan.map((kind, i) => `${WEEKDAYS[i]} ${KIND_LABEL[kind]}`).join(", "),
      done: customPlan,
      action: settings("Review plan", open === "plan"),
    },
    {
      id: "name",
      title: "Add your LeetCode username",
      detail: "So the DSA goal counts your solved mediums",
      done: hasName,
      action: settings("Add username", open === "name"),
    },
    {
      id: "round",
      title: "Play your first round",
      detail: problem ? `${problem.title} is a good first problem, ${first} min` : "Choose a problem in Practice",
      done: false,
      action: problem ? (
        <Button
          size="sm"
          variant={open === "round" ? "default" : "outline"}
          busy={data.starting === key}
          disabled={data.starting !== null}
          onClick={() => data.start(problem.id, mode)}
        >
          Start a round
        </Button>
      ) : (
        <Button asChild size="sm" variant={open === "round" ? "default" : "outline"}>
          <Link href="/practice">Open Practice</Link>
        </Button>
      ),
    },
    {
      id: "debrief",
      title: "Read its debrief, and your first drills appear",
      detail: "Drills target the gaps the judge finds",
      done: false,
    },
  ];
  return (
    <section aria-labelledby="hero-title" className={HERO_PANEL}>
      <SetupChecklist steps={steps} />
    </section>
  );
}
