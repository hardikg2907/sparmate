import { useEffect, useRef, useState, type ReactNode } from "react";
import { ROUND_TYPE_IDS, isTrack, type Track } from "../../shared/roundTypes";
import { ChecksIcon, PlusIcon } from "../components/icons";
import { PageShell } from "../components/PageShell";
import { TRACK_TITLE_SHORT, TrackIcon } from "../components/study";
import { cn } from "../components/ui";
import { dueCount, plannedType } from "../lib/library";
import { useDsa, type DsaData } from "../lib/useDsa";
import { useGym, type GymData } from "../lib/useGym";
import { useNow } from "../lib/useNow";
import { useStudyData, type StudyData } from "../lib/useStudyData";
import { Link, navigate, practicePath, useHash } from "../router";
import type { PageContext } from "./context";
import { RecentAttempts } from "./DrillHistory";
import { DsaPane } from "./Dsa";
import { DrillsPane } from "./Gym";
import { TypePane, type TypeView } from "./Library";

/** What Practice shows beside its rail. `null` is the bare address: the round type planned today. */
export type PracticeSection = Track | "dsa" | "drills" | null;

const RAIL_LINK = "flex h-10 shrink-0 items-center gap-3 whitespace-nowrap rounded-[9px] px-3 text-ui transition-colors hover:bg-muted lg:h-[39px]";

function RailLink({
  href,
  current,
  icon,
  due = 0,
  className,
  children,
}: {
  href: string;
  current: boolean;
  icon: ReactNode;
  due?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} instant aria-current={current ? "page" : undefined} className={cn(RAIL_LINK, current ? "bg-muted font-medium" : "", className)}>
      <span className="flex w-5 justify-center text-muted-foreground">{icon}</span>
      {children}
      {due > 0 ? <span className="text-meta font-medium text-warning lg:ml-auto">{due} due</span> : null}
    </Link>
  );
}

/** The frame every Practice page shares: the rail of round types beside one column of content. */
export function PracticeFrame({
  ctx,
  active,
  study,
  gym,
  now,
  children,
}: {
  ctx: PageContext;
  active: Track | "dsa" | "drills" | "new";
  study: StudyData;
  gym: GymData;
  now: Date;
  children: ReactNode;
}) {
  const rail = useRef<HTMLElement>(null);
  // On a phone the rail is a row that scrolls sideways, so the current type may start out of sight. Only the row moves,
  // never the page.
  useEffect(() => {
    const row = rail.current;
    const link = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (row && link) row.scrollLeft = link.offsetLeft - (row.clientWidth - link.offsetWidth) / 2;
  }, [active]);

  return (
    <PageShell testMode={ctx.testMode} className="max-w-[1104px] lg:pt-11">
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-[52px] gap-y-5 lg:grid-cols-[236px_minmax(0,1fr)]">
        <div className="min-w-0">
          <h1 className="text-display font-bold">Practice</h1>
          <nav
            ref={rail}
            aria-label="Round types"
            className="no-scrollbar relative -mx-3 mt-3 flex gap-1 overflow-x-auto p-1 lg:mr-0 lg:mt-3 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:p-0"
          >
            {ROUND_TYPE_IDS.map((id) => (
              <RailLink
                key={id}
                href={practicePath(id)}
                current={active === id}
                icon={<TrackIcon track={id} size={16} />}
                due={dueCount(id, study.problems ?? [], study.history ?? [], gym.gym, now)}
              >
                {TRACK_TITLE_SHORT[id]}
              </RailLink>
            ))}
            <RailLink href="/practice/dsa" current={active === "dsa"} icon={<ChecksIcon size={16} />}>
              DSA
            </RailLink>
            <RailLink href="/practice/new" current={active === "new"} icon={<PlusIcon size={16} />} className={cn("lg:mt-3", active === "new" ? "" : "text-muted-foreground")}>
              Practise any question
            </RailLink>
          </nav>
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </PageShell>
  );
}

export function PracticeView({
  section,
  study,
  gym,
  dsa,
  ctx,
  now: fixedNow,
}: {
  section: PracticeSection;
  study: StudyData;
  gym: GymData;
  dsa: DsaData;
  ctx: PageContext;
  now?: Date;
}) {
  const liveNow = useNow();
  const now = fixedNow ?? liveNow;
  const shown = section ?? plannedType(ctx.settings.weeklyPlan, now);
  // Held here, so the filter and the chosen problem of one type survive a visit to another.
  const [views, setViews] = useState<Partial<Record<Track, TypeView>>>({});
  const hashNav = useHash();
  const applied = useRef<unknown>(null);
  const { problems } = study;

  // A link such as /practice#<problem id> opens the list of that problem's type with it chosen. Each link applies once,
  // so a later reload of the list does not undo what the user chose since.
  useEffect(() => {
    if (applied.current === hashNav || !problems) return;
    const target = hashNav.hash.length > 1 ? problems.find((p) => p.id === hashNav.hash.slice(1)) : undefined;
    if (target && target.track !== shown) {
      navigate(`${practicePath(target.track)}${hashNav.hash}`, { replace: true, instant: true });
      return;
    }
    applied.current = hashNav;
    if (target) setViews((all) => ({ ...all, [target.track]: { filter: "all", selected: target.id, expanded: ["again", "fresh", "passed"] } }));
  }, [hashNav, problems, shown]);

  return (
    <PracticeFrame ctx={ctx} active={shown} study={study} gym={gym} now={now}>
      <div key={shown} className="reveal">
        {isTrack(shown) ? (
          <TypePane track={shown} data={study} gym={gym.gym} ctx={ctx} now={now} view={views[shown]} onView={(view) => setViews((all) => ({ ...all, [shown]: view }))} />
        ) : shown === "dsa" ? (
          <DsaPane ctx={ctx} data={dsa} now={fixedNow} />
        ) : (
          <div className="space-y-10">
            <DrillsPane data={gym} />
            {gym.gym ? <RecentAttempts /> : null}
          </div>
        )}
      </div>
    </PracticeFrame>
  );
}

export function PracticePage({ section, ctx }: { section: PracticeSection; ctx: PageContext }) {
  const study = useStudyData();
  const gym = useGym();
  const username = ctx.settings.leetcodeUsername;
  const dsa = useDsa(section === "dsa" && username !== undefined, username);
  useEffect(() => {
    document.title = "Practice · Sparmate";
  }, []);
  return <PracticeView section={section} study={study} gym={gym} dsa={dsa} ctx={ctx} />;
}
