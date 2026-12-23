import { useEffect, useMemo, useState } from "react";
import type { DsaResponse } from "../../shared/dsa";
import type { GymSummary } from "../../shared/drills";
import type { Mode } from "../../shared/phases";
import { isAttempt, selectToday } from "../../shared/today";
import type { SessionHistoryItem } from "../../shared/types";
import { ConfirmModal } from "../components/ConfirmModal";
import { DiscardNote } from "../components/DiscardNote";
import { WarnIcon } from "../components/icons";
import { PageShell } from "../components/PageShell";
import { SetupCard } from "../components/SetupCard";
import { AlsoWaiting } from "../components/today/AlsoWaiting";
import { FirstRunHero, Hero } from "../components/today/Hero";
import { PlanPanel } from "../components/today/PlanPanel";
import { WeekStrip } from "../components/today/WeekStrip";
import { Alert, Button, Skeleton } from "../components/ui";
import { longDate } from "../lib/dates";
import { formatDate } from "../lib/format";
import { useStudyData, type StudyData } from "../lib/useStudyData";
import { useDsa } from "../lib/useDsa";
import { useGym } from "../lib/useGym";
import { useNow } from "../lib/useNow";
import { daysUntilNextPlanned, weekDays } from "../lib/weekDays";
import type { PageContext } from "./context";

/** An error on a page with no boxes is a red line, not a tinted panel. */
const QUIET_ALERT = "border-0 bg-transparent px-0 py-0";

export function TodayView({
  data,
  ctx,
  now: fixedNow,
  dsa = null,
  dsaLoading = false,
  gym = null,
}: {
  data: StudyData;
  ctx: PageContext;
  now?: Date;
  dsa?: DsaResponse | null;
  dsaLoading?: boolean;
  gym?: GymSummary | null;
}) {
  const liveNow = useNow();
  const now = fixedNow ?? liveNow;
  const { problems, history, error } = data;
  const [confirm, setConfirm] = useState<SessionHistoryItem | null>(null);
  const [planMode, setPlanMode] = useState<Mode | null>(null);
  const plan = ctx.settings.weeklyPlan;

  const pick = useMemo(
    () => (problems && history ? selectToday({ now, plan, problems, history }) : null),
    // `now` changes only when the tab shows again or the local day turns, which is when the day's pick can change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [problems, history, plan, now.getTime()],
  );
  const rawWeek = useMemo(() => weekDays(plan, history ?? [], dsa, now), [plan, history, dsa, now]);
  const due = useMemo(() => gym?.queue.filter((d) => d.due) ?? [], [gym]);
  // Nothing played yet, not even a paused round: the page teaches the first steps in place of the usual picks.
  const firstRun = history !== null && !history.some((h) => isAttempt(h) && h.status !== "failed");
  // Days before the first round were never missed, so a new user's week starts clean.
  const week = useMemo(
    () => (firstRun ? { days: rawWeek.days.map((d) => (d.state === "missed" ? { ...d, state: "planned" as const } : d)), known: 0, done: 0 } : rawWeek),
    [firstRun, rawWeek],
  );

  return (
    <PageShell testMode={ctx.testMode} className="page-wash max-w-none sm:pt-11">
      <div className="reveal-children mx-auto max-w-[920px]">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <p className="text-ui text-muted-foreground">{longDate(now)}</p>
          <WeekStrip summary={week} />
        </div>

        {ctx.setup.length > 0 ? <SetupCard checks={ctx.setup} /> : null}
        {data.startError ? (
          <Alert tone="bad" role="alert" icon={<WarnIcon size={16} />} className={`mt-6 ${QUIET_ALERT}`}>
            {data.startError}
          </Alert>
        ) : null}
        {data.actionError ? (
          <Alert tone="bad" role="alert" icon={<WarnIcon size={16} />} className={`mt-6 ${QUIET_ALERT}`}>
            {data.actionError}
          </Alert>
        ) : null}
        {error ? (
          <Alert
            tone="bad"
            role="alert"
            icon={<WarnIcon size={16} />}
            title="The problem list could not be loaded"
            actions={<Button onClick={data.reload}>Try again</Button>}
            className={`mt-6 ${QUIET_ALERT}`}
          >
            {error}
          </Alert>
        ) : null}

        {!pick && !error ? (
          <TodaySkeleton />
        ) : pick ? (
          <div className="today-grid space-y-14 pt-10 sm:space-y-[72px] sm:pt-[76px]">
            {firstRun ? (
              <FirstRunHero pick={pick.hero} data={data} ctx={ctx} />
            ) : (
              <>
                <Hero
                  hero={pick.hero}
                  data={data}
                  ctx={ctx}
                  now={now}
                  dsa={dsa}
                  dsaLoading={dsaLoading}
                  due={due}
                  next={daysUntilNextPlanned(plan, now)}
                  onSeePlan={setPlanMode}
                  onDiscard={setConfirm}
                />
                <AlsoWaiting
                  rounds={pick.unfinished}
                  drills={due}
                  redos={pick.moreRedos}
                  heroIsRedo={pick.hero.kind === "problem" && pick.hero.reason === "redo"}
                  durations={ctx.settings.durations}
                  now={now}
                />
              </>
            )}
          </div>
        ) : null}
      </div>

      {planMode && pick?.hero.kind === "problem" ? (
        <PlanPanel hero={{ ...pick.hero, mode: planMode }} history={history ?? []} data={data} durations={ctx.settings.durations} onClose={() => setPlanMode(null)} />
      ) : null}

      {confirm ? (
        <ConfirmModal
          title="Discard this round?"
          confirmLabel="Discard round"
          cancelLabel="Keep the round"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const item = confirm;
            setConfirm(null);
            void data.discard(item.id);
          }}
        >
          <p className="mb-2 font-semibold">
            {confirm.title}, {formatDate(confirm.createdAt)}
          </p>
          <DiscardNote track={confirm.track} />
        </ConfirmModal>
      ) : null}
    </PageShell>
  );
}

export function TodayPage({ ctx }: { ctx: PageContext }) {
  const data = useStudyData();
  const dsa = useDsa(ctx.settings.leetcodeUsername !== undefined, ctx.settings.leetcodeUsername);
  const { gym } = useGym();
  useEffect(() => {
    document.title = "Today · Sparmate";
  }, []);
  return <TodayView data={data} ctx={ctx} dsa={dsa.response} dsaLoading={dsa.loading} gym={gym} />;
}

/** The shape of the block that is coming, so the page does not jump when it lands. */
function TodaySkeleton() {
  return (
    <div role="status" className="space-y-4 pt-10 sm:pt-[76px]">
      <span className="sr-only">Loading today's session…</span>
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-12 w-72 max-w-full" />
      <Skeleton className="h-5 w-[28rem] max-w-full" />
      <Skeleton className="mt-7 h-11 w-64" />
    </div>
  );
}
