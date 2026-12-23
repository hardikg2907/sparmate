import { useState, type ReactNode } from "react";
import type { DsaResponse } from "../../../shared/dsa";
import { phasePlan, type Mode } from "../../../shared/phases";
import { largestOverrun, type TodayHero, type UnfinishedRound } from "../../../shared/today";
import type { ProblemSummary, SessionHistoryItem } from "../../../shared/types";
import { DEFAULT_WEEKLY_PLAN, WEEKDAYS } from "../../../shared/week";
import type { PageContext } from "../../pages/context";
import { shortDay, weekday, wholeMinutes } from "../../lib/dates";
import { MODE_LABEL } from "../../lib/format";
import { redoDueText } from "../../lib/redoDue";
import { openStanding } from "../../lib/standing";
import { startKey, type StudyData } from "../../lib/useStudyData";
import { VERDICT_LABEL } from "../../lib/verdict";
import { Link, drillPath } from "../../router";
import { ExternalIcon, WarnIcon } from "../icons";
import { StandingPill } from "../StandingPill";
import { GUIDED_HINT, INTERVIEW_HINT, TRACK_TITLE_SHORT } from "../study";
import { Button, Segmented, Skeleton, cn } from "../ui";
import { minutesFor } from "./minutes";
import { SetupChecklist, type SetupStep } from "./SetupChecklist";
import { KIND_LABEL } from "./WeekStrip";
import type { GymDrillRow } from "../../../shared/drills";

const LEETCODE_URL = "https://leetcode.com/problemset/";
/** A longer title at the largest size wraps into a wall of letters. */
const SHORT_TITLE_CHARS = 24;

/** On a phone the main action sticks to the bottom of the screen, so it stays in reach while the page scrolls. */
function StartBar({ children }: { children: ReactNode }) {
  return <div className="today-start">{children}</div>;
}

/** The one block of the page: a grey line, a large title, the question, and what to do about it. */
function Block({ kicker, title, children, actions }: { kicker?: ReactNode; title: string; children?: ReactNode; actions: ReactNode }) {
  return (
    <section aria-labelledby="hero-title">
      {kicker ? <p className="mb-1.5 text-ui text-muted-foreground">{kicker}</p> : null}
      <h1 id="hero-title" className={cn("text-balance text-display font-bold text-foreground", title.length <= SHORT_TITLE_CHARS && "sm:text-mega")}>
        {title}
      </h1>
      {children}
      <div className="mt-7 flex flex-wrap items-center gap-x-2.5 gap-y-3 max-sm:[&_.btn]:min-h-10">{actions}</div>
    </section>
  );
}

function Line({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("mt-3 max-w-[64ch] text-lead text-muted-foreground", className)}>{children}</p>;
}

function Question({ text }: { text: string | undefined }) {
  return text ? <Line className="sm:text-[19px] sm:leading-7">“{text}”</Line> : null;
}

/** Pushed to the far side of the action row, and flush with the text edge once it wraps under it. */
const QUIET_END = "text-muted-foreground max-sm:-ml-3.5 sm:-mr-3.5 sm:ml-auto";

function lastTryText(problem: ProblemSummary): string {
  const last = problem.lastAttempt;
  if (!last) return "";
  if (last.mode === "guided" && last.readiness)
    return last.readiness === "ready" ? "Your last try was ready for interview mode." : "Your last try was not yet ready for interview mode.";
  return last.verdict ? `Your last result was "${VERDICT_LABEL[last.verdict]}".` : "";
}

type ProblemPick = Extract<TodayHero, { kind: "problem" }>;

function ProblemHero({ hero, data, ctx, now, onSeePlan }: { hero: ProblemPick; data: StudyData; ctx: PageContext; now: Date; onSeePlan: (mode: Mode) => void }) {
  const { problem } = hero;
  const [mode, setMode] = useState<Mode>(hero.mode);
  const minutes = minutesFor(problem.track, ctx.settings.durations);
  const attempt = data.history?.find((h) => h.id === problem.lastAttempt?.sessionId);
  const planned = new Map(phasePlan(problem.track, minutes).map((p) => [p.id, p.minutes]));
  const overrun = largestOverrun(attempt?.phaseTiming, planned);
  const last = lastTryText(problem);
  return (
    <Block
      kicker={`${TRACK_TITLE_SHORT[problem.track]}, ${problem.difficulty}`}
      title={problem.title}
      actions={
        <>
          <StartBar>
            <Button size="lg" variant="default" busy={data.starting === startKey(problem.id, mode)} disabled={data.starting !== null} onClick={() => data.start(problem.id, mode)}>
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
          <p className="text-ui text-muted-foreground sm:ml-2">{mode === "guided" ? "No clock. Stop at any step." : `${minutes} min, then a debrief`}</p>
          <span className="flex flex-wrap items-center gap-x-1 max-sm:basis-full sm:contents">
            <Button variant="ghost" className="text-muted-foreground max-sm:-ml-3.5 sm:ml-auto" onClick={() => onSeePlan(mode)}>
              See the plan
            </Button>
            <Button asChild variant="ghost" className="text-muted-foreground sm:-mr-3.5">
              <Link href="/practice">Pick another problem</Link>
            </Button>
          </span>
        </>
      }
    >
      <Question text={problem.summary} />
      {hero.reason === "redo" ? (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-ui text-muted-foreground">
          <StandingPill standing={{ kind: "redo", label: redoDueText(hero.dueOn, now).replace(/^(Due|No)/, (word) => `Redo ${word.toLowerCase()}`) }} />
          {last}
        </p>
      ) : null}
      {overrun ? (
        <p className="mt-3 flex items-start gap-2 text-ui text-muted-foreground">
          <WarnIcon size={16} className="mt-0.5 shrink-0 text-warning" />
          <span>
            Watch {overrun.label.toLowerCase()}: <b className="font-semibold text-warning">{Math.round(overrun.actualMinutes)} min</b> last time, against a plan of{" "}
            {overrun.plannedMinutes}.
          </span>
        </p>
      ) : null}
    </Block>
  );
}

function clockText(round: UnfinishedRound): string {
  if (round.usedMs === null) return "Time used was not recorded";
  const used = wholeMinutes(round.usedMs);
  const { item } = round;
  return item.mode === "guided" || !item.clock ? `${used} min used` : `${used} of ${Math.round(item.clock.durationMs / 60_000)} min used`;
}

function ResumeHero({ round, data, now, onDiscard }: { round: UnfinishedRound; data: StudyData; now: Date; onDiscard: (item: SessionHistoryItem) => void }) {
  const { item } = round;
  const busy = data.working !== null;
  return (
    <Block
      kicker={`${TRACK_TITLE_SHORT[item.track]}, ${MODE_LABEL[item.mode].toLowerCase()}`}
      title={item.title}
      actions={
        <>
          <StartBar>
            <Button asChild size="lg" variant="default">
              <Link href={`/session/${item.id}`}>Resume</Link>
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
      <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-ui text-muted-foreground">
        <StandingPill standing={openStanding(item, now)} />
        <span>
          {item.pause ? `Paused ${shortDay(item.pause.pausedAt ?? item.createdAt)}` : `Started ${shortDay(item.createdAt)}`}, {clockText(round)}.
        </span>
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
  next: { days: number; kind: keyof typeof KIND_LABEL } | null;
  onSeePlan: (mode: Mode) => void;
  onDiscard: (item: SessionHistoryItem) => void;
}

export function Hero({ hero, data, ctx, now, dsa, dsaLoading, due, next, onSeePlan, onDiscard }: HeroProps) {
  if (hero.kind === "problem") return <ProblemHero key={hero.problem.id} hero={hero} data={data} ctx={ctx} now={now} onSeePlan={onSeePlan} />;
  if (hero.kind === "resume") return <ResumeHero round={hero.round} data={data} now={now} onDiscard={onDiscard} />;

  if (hero.kind === "dsa") {
    const { gap } = hero;
    return (
      <Block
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
    const date = next ? new Date(now.getFullYear(), now.getMonth(), now.getDate() + next.days) : null;
    return (
      <Block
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
          {next && date ? ` Next up is ${KIND_LABEL[next.kind]}, ${next.days === 1 ? "tomorrow" : `on ${weekday(date)}`}.` : null}
        </Line>
      </Block>
    );
  }

  return (
    <Block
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
      <Line>Every problem is done, or none is loaded. Add your own question, or look through the library.</Line>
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
      detail: problem ? `${problem.title} is a good first problem, ${first} min` : "Choose a problem from the library",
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
          <Link href="/practice">Open the library</Link>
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
    <section aria-labelledby="hero-title">
      <SetupChecklist steps={steps} />
    </section>
  );
}
