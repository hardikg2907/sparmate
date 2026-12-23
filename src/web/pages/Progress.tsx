import { useEffect, useMemo, useRef, useState } from "react";
import type { DsaResponse } from "../../shared/dsa";
import { DRILL_INFO, OUTCOME_LABEL, type DrillOutcome, type GymSummary } from "../../shared/drills";
import type { Mode } from "../../shared/phases";
import {
  BAR_SCORE,
  drillKindRows,
  focusFigure,
  focusSkill,
  gapForSkill,
  scoredRounds,
  stepRows,
  weekStats,
  type DrillKindRow,
  type FocusSkill,
  type SkillRow,
} from "../../shared/progress";
import { ROUND_TYPE_IDS, type Track } from "../../shared/roundTypes";
import { redoQueue, type RedoEntry } from "../../shared/today";
import type { SessionHistoryItem } from "../../shared/types";
import { weekStart } from "../../shared/week";
import { PlayFilledIcon, WarnIcon } from "../components/icons";
import { PageHeader, PageShell } from "../components/PageShell";
import { SidePanel } from "../components/SidePanel";
import { SkillMeter } from "../components/SkillMeter";
import { StandingPill } from "../components/StandingPill";
import { InfoTip, TRACK_TITLE_SHORT } from "../components/study";
import { Alert, Button, Card, Segmented, SectionTitle, Skeleton, cn } from "../components/ui";
import { shortDay } from "../lib/dates";
import { mediumsTip } from "../lib/dsaText";
import { trackSkillRows } from "../lib/focusTrend";
import { MODE_LABEL, SCORE_WORD } from "../lib/format";
import { redoDueText } from "../lib/redoDue";
import { scrollToInScroller } from "../lib/scrollInScroller";
import { useDsa, type DsaData } from "../lib/useDsa";
import { useGym } from "../lib/useGym";
import { useNow } from "../lib/useNow";
import { startKey, useStudyData, type StudyData } from "../lib/useStudyData";
import { Link, useHash } from "../router";
import { HistorySection } from "./History";
import type { PageContext } from "./context";

const SECTIONS = [
  { id: "week", label: "This week" },
  { id: "skills", label: "Skills" },
  { id: "history", label: "History" },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

const SECTION_CLASS = "scroll-mt-[calc(var(--header-h)+4rem)]";

function SubNav() {
  const nav = useRef<HTMLElement>(null);
  const [active, setActive] = useState<SectionId>("week");

  // The last section that has reached the bottom of the sub-nav is the one marked. A short last section never gets that
  // far, so the end of the scroll marks it. The offset comes from the sub-nav's real position, which includes the bar.
  useEffect(() => {
    // The page's own scroller is what moves under the bar; the window never scrolls.
    const root = nav.current?.closest<HTMLElement>(".page-canvas");
    if (!root) return;
    const update = () => {
      const line = (nav.current?.getBoundingClientRect().bottom ?? 0) + 24;
      const atEnd = root.scrollTop + root.clientHeight >= root.scrollHeight - 2;
      let found: SectionId = SECTIONS[0].id;
      for (const { id } of SECTIONS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) found = id;
      }
      setActive(atEnd && root.scrollTop > 0 ? "history" : found);
    };
    update();
    root.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      root.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <nav ref={nav} aria-label="Sections of this page" className="progress-subnav sticky top-[var(--header-h)] z-10 border-b border-border bg-background">
      <ul className="no-scrollbar -ml-3 flex gap-1 overflow-x-auto py-1">
        {SECTIONS.map(({ id, label }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={active === id ? "true" : undefined}
              onClick={(event) => {
                event.preventDefault();
                setActive(id);
                history.replaceState(null, "", `${location.pathname}${location.search}#${id}`);
                scrollToInScroller(document.getElementById(id), { behavior: "smooth" });
              }}
              className={cn(
                "flex h-10 items-center whitespace-nowrap rounded-md px-3 text-ui font-medium transition-colors sm:h-8",
                active === id ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ProgressView({
  data,
  ctx,
  now: fixedNow,
  dsa,
  gym = null,
  gymError = null,
}: {
  data: StudyData;
  ctx: PageContext;
  now?: Date;
  dsa: DsaData;
  gym?: GymSummary | null;
  gymError?: string | null;
}) {
  const liveNow = useNow();
  const now = fixedNow ?? liveNow;
  const { problems, history, error } = data;
  const [queueOpen, setQueueOpen] = useState(false);
  const hashNav = useHash();
  const scrolledFor = useRef<unknown>(null);

  const focus = useMemo(() => (history ? focusSkill(history) : null), [history]);
  const queue = useMemo(() => (problems && history ? redoQueue(problems, history) : []), [problems, history]);
  const stats = useMemo(() => weekStats(history ?? [], ctx.settings.weeklyPlan, now), [history, ctx.settings.weeklyPlan, now]);
  const kinds = useMemo(() => (gym ? drillKindRows(gym.points, gym.today) : null), [gym]);
  const gap = focus && history ? gapForSkill(history, focus) : null;
  const settled = history !== null && (gym !== null || gymError !== null);
  const loading = history === null && !error;

  // A link such as /progress#history lands on its section. It scrolls again once every section has loaded, because the
  // sections above the target grow when their data arrives.
  useEffect(() => {
    if (hashNav.hash.length <= 1 || scrolledFor.current === hashNav) return;
    scrollToInScroller(document.getElementById(hashNav.hash.slice(1)));
    if (settled) scrolledFor.current = hashNav;
  }, [hashNav, settled]);

  const week = weekStart(now);
  const weekEnd = new Date(week.getFullYear(), week.getMonth(), week.getDate() + 6);

  return (
    <PageShell testMode={ctx.testMode} className="max-w-[1040px]">
      <div className="reveal-children">
        <PageHeader title="Progress" />
        <div className="h-5" aria-hidden="true" />
        <SubNav />
        {data.startError ? (
          <Alert tone="bad" role="alert" icon={<WarnIcon size={16} />} className="mt-6">
            {data.startError}
          </Alert>
        ) : null}
        {error ? (
          <Alert
            tone="bad"
            role="alert"
            icon={<WarnIcon size={16} />}
            title="The problem list could not be loaded"
            actions={<Button onClick={data.reload}>Try again</Button>}
            className="mt-6"
          >
            {error}
          </Alert>
        ) : null}
        <section id="week" aria-labelledby="week-title" className={cn(SECTION_CLASS, "pt-8")}>
          <SectionTitle id="week-title" aside={`${shortDay(week)} to ${shortDay(weekEnd)}`}>
            This week
          </SectionTitle>
          {loading ? (
            <div role="status" className="space-y-4">
              <span className="sr-only">Loading progress…</span>
              <Skeleton className="h-8 w-full max-w-lg" />
              <Skeleton className="h-48" />
            </div>
          ) : (
            <>
              <WeekNumbers stats={stats} dsa={dsa.response} username={ctx.settings.leetcodeUsername} drills={gym?.week ?? null} />
              <FocusBlock focus={focus} gap={gap} data={data} />
              <div className="mt-8 grid items-start gap-x-12 gap-y-8 lg:grid-cols-2">
                {focus?.timing && focus.timingRound ? <StepList timing={focus.timing} round={focus.timingRound} /> : null}
                <Redos queue={queue} now={now} onSeeAll={() => setQueueOpen(true)} />
              </div>
            </>
          )}
        </section>
        <section id="skills" aria-labelledby="skills-title" className={cn(SECTION_CLASS, "pt-14")}>
          <Skills history={history} loading={loading} focus={focus} gym={gym} now={now} />
          {loading ? null : <DrillKinds kinds={kinds} failed={gymError !== null} />}
        </section>
        <div className="pt-14">
          <HistorySection data={data} now={now} />
        </div>
      </div>
      {queueOpen ? (
        <SidePanel title="Next redos" kicker={`${queue.length} in the queue`} onClose={() => setQueueOpen(false)}>
          <ul className="divide-y divide-border">
            {queue.map((entry) => (
              <li key={entry.problem.id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-ui font-medium">{entry.problem.title}</span>
                  <span className="block text-meta text-muted-foreground">{TRACK_TITLE_SHORT[entry.problem.track]}</span>
                </span>
                <RedoDue entry={entry} now={now} />
              </li>
            ))}
          </ul>
        </SidePanel>
      ) : null}
    </PageShell>
  );
}

export function ProgressPage({ ctx }: { ctx: PageContext }) {
  const data = useStudyData();
  const dsa = useDsa(ctx.settings.leetcodeUsername !== undefined, ctx.settings.leetcodeUsername);
  const { gym, error } = useGym();
  useEffect(() => {
    document.title = "Progress · Sparmate";
  }, []);
  return <ProgressView data={data} ctx={ctx} dsa={dsa} gym={gym} gymError={error} />;
}

function WeekNumbers({
  stats,
  dsa,
  username,
  drills,
}: {
  stats: ReturnType<typeof weekStats>;
  dsa: DsaResponse | null;
  username: string | undefined;
  drills: { ready: number; attempted: number } | null;
}) {
  const read = dsa !== null && (dsa.status === "ok" || dsa.status === "stale");
  const items: { label: string; done: number | null; of: number; missing?: string; href?: string }[] = [
    { label: "Rounds", done: stats.rounds.done, of: stats.rounds.planned },
    { label: "Redos", done: stats.redos.done, of: stats.redos.planned },
    { label: "Drills interview-ready", done: drills?.ready ?? null, of: drills?.attempted ?? 0, missing: "The drill count could not be loaded." },
    { label: "DSA mediums", done: read ? dsa.week.mediums : null, of: read ? dsa.weeklyGoal : 0, missing: mediumsTip(username, dsa), href: "/practice/dsa" },
  ];
  return (
    <dl aria-label="This week in numbers" className="flex flex-wrap items-center gap-x-10 gap-y-1">
      {items.map((item) => {
        const value =
          item.done === null ? (
            <span className="text-title font-bold">—</span>
          ) : (
            <>
              <span className="text-title font-bold tabular-nums">{item.done}</span> <span className="text-ui text-muted-foreground">of {item.of}</span>
            </>
          );
        return (
          <div key={item.label} className="relative flex min-h-10 items-baseline gap-2">
            <dt className={cn("text-ui", item.href ? "text-primary-text" : "text-muted-foreground")}>{item.label}</dt>
            <dd>
              {item.href ? (
                <Link
                  href={item.href}
                  aria-label={`${item.label}: ${item.done === null ? "not read" : `${item.done} of ${item.of}`}. Open the DSA log`}
                  className="after:absolute after:inset-0"
                >
                  {value}
                </Link>
              ) : (
                value
              )}
              {item.done === null && item.missing ? (
                <span className="relative z-[1] ml-1">
                  <InfoTip label={`About ${item.label}`}>{item.missing}</InfoTip>
                </span>
              ) : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function FocusBlock({ focus, gap, data }: { focus: FocusSkill | null; gap: ReturnType<typeof gapForSkill>; data: StudyData }) {
  const shell = "mt-4 p-5 sm:p-6";
  if (!focus) {
    return (
      <Card variant="wash" className={shell}>
        <h3 className="text-lead font-bold">Your focus appears after your first debrief</h3>
        <p className="mt-1 text-ui text-muted-foreground">Finish a round, and your lowest skill shows here.</p>
        <Button asChild variant="default" className="mt-4 h-10">
          <Link href="/">Start a round</Link>
        </Button>
      </Card>
    );
  }
  const key = gap ? startKey(gap.item.problemId, "guided", gap.gap) : null;
  const figure = focusFigure(focus.timing);
  return (
    <Card variant="wash" className={shell}>
      <p className="text-meta text-muted-foreground">Focus this week</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h3 className="text-title font-bold">{focus.name}</h3>
        <span className="flex items-center gap-2">
          <SkillMeter score={focus.score} weak label={`${focus.score} of 4`} />
          <span className="text-ui font-medium text-warning">{focus.score} of 4</span>
        </span>
      </div>
      <p className="mt-1 text-ui text-muted-foreground">Your lowest skill.{figure ? ` ${figure.text}.` : ""}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        {gap && key ? (
          <>
            <Button
              variant="default"
              className="h-10"
              busy={data.starting === key}
              disabled={data.starting !== null}
              aria-describedby="gap-why"
              onClick={() => data.start(gap.item.problemId, "guided", { title: gap.gap.title, goodLooksLike: gap.gap.goodLooksLike, sourceSessionId: gap.item.id })}
            >
              <PlayFilledIcon size={14} />
              Practise this gap
            </Button>
            <p id="gap-why" className="min-w-0 flex-1 basis-72 text-meta text-muted-foreground">
              A 20-minute guided round on {gap.item.title}, aimed at &ldquo;{gap.gap.title}&rdquo;. That gap is still open from your round on{" "}
              {shortDay(gap.item.endedAt ?? gap.item.createdAt)}, and it names {focus.name}.
            </p>
          </>
        ) : (
          <Button asChild variant="default" className="h-10">
            <Link href="/">Start a round</Link>
          </Button>
        )}
      </div>
    </Card>
  );
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Each bar is the minutes used and the tick on it is the plan, on one shared scale. */
function StepList({ timing, round }: { timing: NonNullable<FocusSkill["timing"]>; round: NonNullable<FocusSkill["timingRound"]> }) {
  const rows = stepRows(timing);
  const scale = Math.max(1, ...rows.map((r) => Math.max(r.planned, r.used)));
  const at = (minutes: number) => `${(minutes / scale) * 100}%`;
  return (
    <div>
      <h3 className="text-ui font-bold">Time per step</h3>
      <p className="mb-2 text-meta text-muted-foreground">
        {round.title}, {shortDay(round.createdAt)}
      </p>
      <ul aria-label="Used and planned minutes for each step of the round" className="divide-y divide-border">
        {rows.map((row) => (
          <li key={row.phase} className="grid h-10 grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_7rem] items-center gap-3 text-ui">
            <span className="truncate">{row.label}</span>
            <span className="relative block h-1 rounded-full bg-muted" aria-hidden="true">
              <span className={cn("absolute inset-y-0 left-0 rounded-full", row.over > 0 ? "bg-warning-fill" : "bg-faint")} style={{ width: at(row.used) }} />
              <span className="absolute -inset-y-1 w-0.5 -translate-x-full bg-foreground" style={{ left: at(row.planned) }} />
            </span>
            <span className={cn("whitespace-nowrap text-right tabular-nums", row.over > 0 ? "font-medium text-warning" : "text-muted-foreground")}>
              {row.reached ? `${round1(row.used)} of ${row.planned} min` : "Not reached"}
              {row.over > 0 ? <span className="sr-only">, {row.over} min over</span> : null}
              {row.reached ? null : <span className="sr-only">, plan {row.planned} min</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RedoDue({ entry, now }: { entry: RedoEntry; now: Date }) {
  const text = redoDueText(entry.dueOn, now, entry.due);
  if (entry.due) return <StandingPill standing={{ kind: "redo", label: text }} className="shrink-0" />;
  return <span className="shrink-0 text-meta text-muted-foreground">{text}</span>;
}

function Redos({ queue, now, onSeeAll }: { queue: RedoEntry[]; now: Date; onSeeAll: () => void }) {
  const next = queue.slice(0, 3);
  return (
    <div>
      <h3 className="text-ui font-bold">Next redos</h3>
      {next.length === 0 ? (
        <p className="mt-1 text-ui text-muted-foreground">A partly done round comes back here for a redo after 1 to 8 weeks.</p>
      ) : (
        <>
          <p className="mb-2 text-meta text-muted-foreground">Soonest first</p>
          <ul className="divide-y divide-border">
            {next.map((entry) => (
              <li key={entry.problem.id} className="flex h-10 items-center justify-between gap-3">
                <span className="truncate text-ui">{entry.problem.title}</span>
                <RedoDue entry={entry} now={now} />
              </li>
            ))}
          </ul>
        </>
      )}
      {queue.length > next.length ? (
        <Button variant="ghost" className="-ml-3.5 h-10 sm:h-9" onClick={onSeeAll}>
          See all {queue.length}
        </Button>
      ) : null}
    </div>
  );
}

function Skills({ history, loading, focus, gym, now }: { history: SessionHistoryItem[] | null; loading: boolean; focus: FocusSkill | null; gym: GymSummary | null; now: Date }) {
  const [chosen, setChosen] = useState<Mode | null>(null);
  const mode = chosen ?? focus?.mode ?? "interview";
  const scored = history ? scoredRounds(history).rounds : [];
  // The newest counted round says which type's list marks the focus skill, so amber appears once.
  const weakTrack = focus && focus.mode === mode ? scored[0]?.track : undefined;
  return (
    <>
      <SectionTitle
        id="skills-title"
        aside={
          scored.length > 0 ? (
            <span className="flex items-center gap-2">
              <InfoTip label="About the levels">
                <span className="block">The level is your last 3 rounds, plus drills from the last 30 days at a lower weight.</span>
                <span className="mt-2 block">Drills count in the Interview view, or in the Guided view when you have no interview round.</span>
                <span className="mt-2 block">
                  Scores run from 1 to 4: {[1, 2, 3, 4].map((n) => SCORE_WORD[n]?.toLowerCase()).join(", ")}. The dashed line is {BAR_SCORE} of 4.
                </span>
              </InfoTip>
              <Segmented
                label="Mode"
                size="sm"
                value={mode}
                onChange={setChosen}
                options={[
                  { value: "guided", label: "Guided" },
                  { value: "interview", label: "Interview" },
                ]}
              />
            </span>
          ) : undefined
        }
      >
        Skills
      </SectionTitle>
      {loading ? (
        <Skeleton className="h-60" role="status" />
      ) : scored.length === 0 ? (
        <p className="text-ui text-muted-foreground">Your skill levels over time appear after your first debrief. Finish a round to get one.</p>
      ) : (
        <>
          <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-2">
            {ROUND_TYPE_IDS.map((track) => (
              <TrackSkills key={track} track={track} mode={mode} history={history ?? []} gym={gym} now={now} weak={weakTrack === track ? focus?.id : undefined} />
            ))}
          </div>
          <p className="mt-2 text-meta text-muted-foreground">Oldest to newest, left to right. The dashed line is at bar, {BAR_SCORE} of 4.</p>
        </>
      )}
    </>
  );
}

function TrackSkills({
  track,
  mode,
  history,
  gym,
  now,
  weak,
}: {
  track: Track;
  mode: Mode;
  history: SessionHistoryItem[];
  gym: GymSummary | null;
  now: Date;
  weak: string | undefined;
}) {
  const { rows, rounds } = trackSkillRows(history, track, mode, gym?.points ?? [], now);
  const drills = rows.some((row) => row.drills.length > 0);
  return (
    <div>
      <h3 className="text-ui font-bold">{TRACK_TITLE_SHORT[track]}</h3>
      {rows.length === 0 ? (
        <p className="mt-1 text-ui text-muted-foreground">No scored {MODE_LABEL[mode].toLowerCase()} round yet. Its debrief adds the levels here.</p>
      ) : (
        <>
          <p className="mb-2 text-meta text-muted-foreground">
            {rounds} {MODE_LABEL[mode].toLowerCase()} {rounds === 1 ? "round" : "rounds"}
          </p>
          <table className="w-full border-collapse text-left text-ui">
            <thead>
              <tr className="border-b border-border text-meta text-muted-foreground">
                <th scope="col" className="py-1 pr-2 font-normal">
                  Skill
                </th>
                <th scope="col" className="w-28 py-1 font-normal">
                  Rounds
                </th>
                {drills ? (
                  <th scope="col" className="w-20 py-1 font-normal">
                    Drills
                  </th>
                ) : null}
                <th scope="col" className="w-12 py-1 text-right font-normal">
                  Level
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <SkillLine key={row.id} row={row} drills={drills} weak={row.id === weak} />
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

const PLOT_HEIGHT = 28;
const scoreY = (score: number) => 4 + ((4 - score) / 3) * (PLOT_HEIGHT - 8);

function BarLine({ width }: { width: number }) {
  return <line x1="0" x2={width} y1={scoreY(BAR_SCORE)} y2={scoreY(BAR_SCORE)} stroke="currentColor" strokeDasharray="2 3" className="text-border-strong" />;
}

function SkillLine({ row, drills, weak }: { row: SkillRow; drills: boolean; weak: boolean }) {
  const points = row.scores.map((score, i) => ({ x: 4 + i * 19, y: scoreY(score), score }));
  const level = row.level.toFixed(1);
  const tone = weak ? "text-warning" : "text-foreground";
  return (
    <tr className="h-11">
      <th scope="row" className="py-1 pr-2 font-normal">
        {row.name}
        {weak ? <span className="block text-meta text-warning">Lowest</span> : null}
      </th>
      <td>
        <svg width="104" height={PLOT_HEIGHT} role="img" aria-label={`${row.name}: ${row.scores.join(", then ")} of 4, newest last`} className={cn("block", tone)}>
          <BarLine width={104} />
          <polyline points={points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          {points.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={i === points.length - 1 ? 3.5 : 2} fill="currentColor">
              <title>{`${p.score} of 4`}</title>
            </circle>
          ))}
        </svg>
      </td>
      {drills ? (
        <td>
          <svg width="72" height={PLOT_HEIGHT} className="block text-muted-foreground">
            <BarLine width={72} />
            {row.drills.map((drill, i) => {
              const score = round1(drill.score);
              const x = 4 + i * 9;
              const y = scoreY(drill.score);
              const title = DRILL_INFO[drill.kind].title;
              return (
                <path key={i} d={`M${x} ${y - 4}l4 4-4 4-4-4z`} fill="currentColor" role="img" aria-label={`Drill, ${title}, ${score.toFixed(1)}, ${OUTCOME_LABEL[drill.outcome]}`}>
                  <title>{`${title}, ${score.toFixed(1)}`}</title>
                </path>
              );
            })}
          </svg>
        </td>
      ) : null}
      <td className={cn("text-right font-bold tabular-nums", tone)} aria-label={`${row.name} level ${level} of 4`}>
        {level}
      </td>
    </tr>
  );
}

const OUTCOME_HEIGHT: Record<DrillOutcome, string> = { needs_work: "h-1.5", getting_there: "h-3", ready: "h-[18px]" };
const OUTCOME_TEXT: Record<DrillOutcome, string> = { needs_work: "text-destructive", getting_there: "text-warning", ready: "text-success" };

function DrillKinds({ kinds, failed }: { kinds: DrillKindRow[] | null; failed: boolean }) {
  return (
    <div className="mt-8">
      <h3 className="mb-2 text-ui font-bold">Drills by kind</h3>
      {kinds === null && !failed ? (
        <div role="status">
          <span className="sr-only">Loading drill results…</span>
          <Skeleton className="h-24" />
        </div>
      ) : kinds === null ? (
        <p className="text-ui text-muted-foreground">The drill results could not be loaded.</p>
      ) : kinds.length === 0 ? (
        <p className="text-ui text-muted-foreground">
          Your results for each drill kind appear here after a drill is graded.{" "}
          <Link href="/practice/drills" className="text-primary-text hover:underline">
            Try a drill
          </Link>
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {kinds.map((row) => {
            const latest = row.outcomes[row.outcomes.length - 1];
            return (
              <li key={row.kind}>
                <Link
                  href="/practice/drills"
                  className="grid min-h-11 grid-cols-[minmax(0,1fr)_4.5rem_6.5rem] items-center gap-3 py-1.5 transition-colors hover:bg-muted sm:grid-cols-[14rem_minmax(0,1fr)_5rem_8rem]"
                >
                  <span className="truncate text-ui">{DRILL_INFO[row.kind].title}</span>
                  <span className="order-last col-span-3 text-meta text-muted-foreground sm:order-none sm:col-span-1">
                    {row.recent} {row.recent === 1 ? "attempt" : "attempts"} in 30 days
                    {row.share !== null ? `, ${Math.round(row.share * 100)}% ready on the first try` : ""}
                  </span>
                  <ol aria-label="Last results, oldest first" className="flex h-[18px] items-end gap-0.5">
                    {row.outcomes.map((outcome, index) => (
                      <li key={index} title={OUTCOME_LABEL[outcome]} className={cn("w-1.5 rounded-[1px] bg-faint", OUTCOME_HEIGHT[outcome])}>
                        <span className="sr-only">{OUTCOME_LABEL[outcome]}</span>
                      </li>
                    ))}
                  </ol>
                  <span className={cn("text-right text-meta font-medium", latest && OUTCOME_TEXT[latest])}>{latest ? OUTCOME_LABEL[latest] : null}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
