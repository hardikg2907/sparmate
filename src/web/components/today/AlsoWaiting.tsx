import type { ReactNode } from "react";
import type { GymDrillRow } from "../../../shared/drills";
import type { RedoEntry, UnfinishedRound } from "../../../shared/today";
import type { Settings } from "../../../shared/types";
import { Link } from "../../router";
import { shortDay } from "../../lib/dates";
import { redoCardTitle } from "../../lib/redoLabel";
import { redoDueText } from "../../lib/redoDue";
import { openStanding, shortTitle } from "../../lib/standing";
import { StandingPill } from "../StandingPill";
import { TRACK_TITLE_SHORT } from "../study";
import { Button, SectionTitle } from "../ui";
import { minutesFor } from "./minutes";

interface Row {
  id: string;
  title: string;
  detail: ReactNode;
  fact: ReactNode;
  href: string;
  action: string;
  /** Says which thing the action is for, because the same word repeats down the list. */
  name: string;
}

/** Everything else that waits, one row per kind. More of a kind changes its count and never adds a row. */
export function AlsoWaiting({
  rounds,
  drills,
  redos,
  heroIsRedo,
  durations,
  now,
}: {
  rounds: readonly UnfinishedRound[];
  drills: readonly GymDrillRow[];
  redos: readonly RedoEntry[];
  heroIsRedo: boolean;
  durations: Settings["durations"];
  now: Date;
}) {
  const rows: Row[] = [];

  const round = rounds[0];
  if (round) {
    const { item } = round;
    const more = rounds.length - 1;
    const when = item.pause ? `paused ${shortDay(item.pause.pausedAt ?? item.createdAt)}` : `started ${shortDay(item.createdAt)}`;
    rows.push({
      id: "round",
      title: shortTitle(item.title),
      detail: (
        <>
          {TRACK_TITLE_SHORT[item.track]}, {when}
          {more > 0 ? (
            <>
              {", "}
              <Link href="/progress#history" className="text-primary-text underline underline-offset-4 max-sm:-my-2.5 max-sm:inline-block max-sm:py-2.5">
                {more} more unfinished
              </Link>
            </>
          ) : null}
        </>
      ),
      fact: <StandingPill standing={openStanding(item, now)} />,
      href: `/session/${item.id}`,
      action: "Resume",
      name: `Resume ${item.title}`,
    });
  }

  const drill = drills[0];
  if (drill) {
    const minutes = drills.reduce((sum, d) => sum + d.minutes, 0);
    rows.push({
      id: "drills",
      title: `${drills.length} ${drills.length === 1 ? "drill" : "drills"} due`,
      detail: `First: ${drill.gapTitle}`,
      fact: `About ${minutes} min`,
      href: "/practice/drills",
      action: "Open",
      name: "Open the due drills",
    });
  }

  const redo = redos[0];
  if (redo) {
    const each = minutesFor(redo.problem.track, durations);
    const same = redos.every((r) => minutesFor(r.problem.track, durations) === each);
    const due = redo.dueOn ? `, ${redoDueText(redo.dueOn, now).replace(/^Due/, "due")}` : "";
    rows.push({
      id: "redos",
      title: redoCardTitle(redos.length, heroIsRedo),
      detail: `${shortTitle(redo.problem.title)}${redos.length > 1 ? " first" : ""}${due}`,
      fact: redos.length > 1 && same ? `${each} min each` : `${each} min`,
      href: "/practice",
      action: "Open",
      name: "Open the waiting redos",
    });
  }

  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="waiting-title">
      <SectionTitle id="waiting-title">Also waiting</SectionTitle>
      <ul className="divide-y divide-border tabular-nums">
        {rows.map((row) => (
          <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-2 sm:min-h-[50px] sm:grid-cols-[200px_minmax(0,1fr)_140px_92px] sm:py-1.5">
            <span className="min-w-0 text-body font-medium text-foreground max-sm:col-start-1">{row.title}</span>
            <span className="min-w-0 text-ui text-muted-foreground max-sm:col-start-1">{row.detail}</span>
            <span className="text-ui text-muted-foreground max-sm:col-start-1">{row.fact}</span>
            <span className="justify-self-end max-sm:col-start-2 max-sm:row-span-3 max-sm:row-start-1">
              <Button asChild size="sm" className="max-sm:h-10">
                <Link href={row.href} aria-label={row.name}>
                  {row.action}
                </Link>
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
