import { useState } from "react";
import { levelConfig } from "../../shared/levels";
import { isOpenRound } from "../../shared/today";
import type { SessionHistoryItem } from "../../shared/types";
import { ConfirmModal } from "../components/ConfirmModal";
import { DiscardNote } from "../components/DiscardNote";
import { CheckIcon, ClockIcon, CrossIcon, MinusIcon, WarnIcon } from "../components/icons";
import { StandingPill } from "../components/StandingPill";
import { TRACK_TITLE_SHORT } from "../components/study";
import { Alert, Badge, Button, SectionTitle, Skeleton, Tooltip, cn } from "../components/ui";
import { shortDay } from "../lib/dates";
import { MODE_LABEL, formatDateTime } from "../lib/format";
import { openStanding } from "../lib/standing";
import type { StudyData } from "../lib/useStudyData";
import { attemptBadge } from "../lib/verdict";
import { Link } from "../router";

const SHOWN = 15;

const RESULT_ICON = { good: CheckIcon, warn: MinusIcon, bad: CrossIcon } as const;

function Result({ item, now }: { item: SessionHistoryItem; now: Date }) {
  if (isOpenRound(item)) return <StandingPill standing={openStanding(item, now)} />;
  const attempt = attemptBadge(item);
  if (attempt && (attempt.tone === "good" || attempt.tone === "warn" || attempt.tone === "bad")) {
    const Icon = RESULT_ICON[attempt.tone];
    return (
      <Badge tone={attempt.tone}>
        <Icon size={13} />
        {attempt.label}
      </Badge>
    );
  }
  if (item.status === "failed") {
    return (
      <Badge tone="bad">
        <WarnIcon size={13} />
        Debrief failed
      </Badge>
    );
  }
  if (item.status === "debriefing") {
    return (
      <Badge tone="accent">
        <ClockIcon size={13} />
        Debriefing
      </Badge>
    );
  }
  return <span className="text-meta text-muted-foreground">{item.status === "ended" ? "Round ended" : "Debriefed"}</span>;
}

/** The History section of the Progress page: every round, with the action that fits its state. */
export function HistorySection({ data, now }: { data: StudyData; now: Date }) {
  const { history } = data;
  const [all, setAll] = useState(false);
  const [confirm, setConfirm] = useState<SessionHistoryItem | null>(null);
  const shown = history ? (all ? history : history.slice(0, SHOWN)) : [];

  return (
    <section id="history" aria-labelledby="history-title" className="scroll-mt-[calc(var(--header-h)+4rem)]">
      <SectionTitle id="history-title" aside={history && history.length > 0 ? `${history.length} ${history.length === 1 ? "round" : "rounds"}` : undefined}>
        History
      </SectionTitle>
      {data.actionError ? (
        <Alert tone="bad" role="alert" icon={<WarnIcon size={16} />} className="mb-4">
          {data.actionError}
        </Alert>
      ) : null}
      {history === null ? (
        data.error ? null : (
          <div className="space-y-3" role="status">
            <span className="sr-only">Loading rounds…</span>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        )
      ) : history.length === 0 ? (
        <p className="text-ui text-muted-foreground">Every round you start is listed here, and its row opens the debrief.</p>
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((item) => (
            <Row key={item.id} item={item} data={data} now={now} onDiscard={() => setConfirm(item)} />
          ))}
        </ul>
      )}
      {history && history.length > SHOWN ? (
        <Button variant="ghost" className="-ml-3.5 mt-1 h-10 sm:h-9" onClick={() => setAll((value) => !value)}>
          {all ? "Show fewer" : `Show all ${history.length}`}
        </Button>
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
            {confirm.title}, {formatDateTime(confirm.createdAt)}
          </p>
          <DiscardNote track={confirm.track} />
        </ConfirmModal>
      ) : null}
    </section>
  );
}

function Row({ item, data, now, onDiscard }: { item: SessionHistoryItem; data: StudyData; now: Date; onDiscard: () => void }) {
  const open = isOpenRound(item);
  const label = `${item.title}, ${formatDateTime(item.createdAt)}`;
  const openLabel = open ? "Finish" : item.status === "debriefed" ? "Open debrief" : "Open";
  const busy = data.working === item.id;
  const about = [
    TRACK_TITLE_SHORT[item.track],
    MODE_LABEL[item.mode].toLowerCase(),
    item.level ? levelConfig(item.level).label.toLowerCase() : null,
    item.focus ? "gap practice" : null,
    item.status === "debriefed" ? (item.notesSaved ? "notes saved" : "notes not saved") : null,
  ]
    .filter(Boolean)
    .join(", ");
  const discard = (
    <Button
      variant="ghost"
      className="h-10 hover:text-destructive sm:h-8"
      aria-label={`Discard: ${label}`}
      disabled={item.status === "debriefing" || data.working !== null}
      busy={busy}
      onClick={onDiscard}
    >
      Discard
    </Button>
  );
  return (
    <li className="group relative grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 py-2 transition-colors hover:bg-muted lg:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_5.5rem_8.5rem_9rem] lg:py-1">
      <Link href={`/session/${item.id}`} aria-label={`${openLabel}: ${label}`} className="truncate text-ui font-medium after:absolute after:inset-0">
        {item.title}
      </Link>
      <span className="col-start-1 text-meta text-muted-foreground lg:col-start-auto">{about}</span>
      <span className="col-start-1 whitespace-nowrap text-meta text-muted-foreground lg:col-start-auto">{shortDay(item.createdAt)}</span>
      <span className="col-start-2 row-start-1 justify-self-end lg:col-start-auto lg:row-start-auto lg:justify-self-start">
        <Result item={item} now={now} />
      </span>
      <span className="relative col-start-2 row-span-2 row-start-2 flex items-center justify-end gap-1 lg:col-start-auto lg:row-span-1 lg:row-start-auto">
        {open ? (
          <Button asChild variant="outline" className="h-10 sm:h-8">
            <Link href={`/session/${item.id}`} tabIndex={-1} aria-hidden="true">
              Finish
            </Link>
          </Button>
        ) : null}
        {/* Hidden only where a pointer can hover, so touch screens keep it in view. */}
        <span className={cn("inline-flex", !busy && "[@media(hover:hover)]:opacity-0 group-focus-within:opacity-100 group-hover:opacity-100")}>
          {item.status === "debriefing" ? (
            // A disabled button takes no pointer events, so the hover target is the wrapper.
            <Tooltip content="The debrief is running. Discard is possible once it finishes.">
              <span className="inline-flex">{discard}</span>
            </Tooltip>
          ) : (
            discard
          )}
        </span>
      </span>
    </li>
  );
}
