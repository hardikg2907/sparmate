import type { ReactNode } from "react";
import type { GymDrillRow } from "../../../shared/drills";
import type { RedoEntry, UnfinishedRound } from "../../../shared/today";
import type { Settings } from "../../../shared/types";
import { Link } from "../../router";
import { shortDay } from "../../lib/dates";
import { redoCardTitle } from "../../lib/redoLabel";
import { redoDueText } from "../../lib/redoDue";
import { openStanding, shortTitle } from "../../lib/standing";
import { ClockIcon, PauseIcon, RedoIcon, TargetIcon } from "../icons";
import { TRACK_TITLE_SHORT } from "../study";
import { Button, SectionTitle } from "../ui";
import { minutesFor } from "./minutes";
import { Tile } from "./Tile";

interface Row {
  id: string;
  icon: ReactNode;
  tone: "accent" | "warn";
  title: string;
  detail: ReactNode;
  fact: string;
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
      icon: item.pause ? <PauseIcon size={17} /> : <ClockIcon size={17} />,
      tone: "accent",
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
      fact: openStanding(item, now).label,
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
      icon: <TargetIcon size={17} />,
      tone: "warn",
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
      icon: <RedoIcon size={17} />,
      tone: "warn",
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
          <li key={row.id} className="flex items-center gap-3.5 py-3">
            <Tile tone={row.tone}>{row.icon}</Tile>
            <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold text-foreground">{row.title}</p>
                <p className="text-ui text-muted-foreground">{row.detail}</p>
              </div>
              <p className="shrink-0 text-ui text-muted-foreground">{row.fact}</p>
            </div>
            <Button asChild size="sm" className="shrink-0 max-sm:h-10 sm:min-w-[76px]">
              <Link href={row.href} aria-label={row.name}>
                {row.action}
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
