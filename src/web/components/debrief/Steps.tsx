import { useEffect, useState } from "react";
import { phasesFor, type Track } from "../../../shared/phases";
import { evidenceStepFor } from "../../../shared/stepFrames";
import type { BoardPin, PublicSession, Scorecard, StepSummary } from "../../../shared/types";
import { frameImageUrl } from "../../board/frameImage";
import { PIN_TONE_LABEL, pinAnchor } from "../../board/PinLayer";
import { elementBounds, findStepFrame } from "../../board/stepFrames";
import { momentsByStep, shortAt } from "../../lib/debriefResult";
import { formatMinutes } from "../../lib/format";
import { isUnchecked } from "../../lib/steps";
import { overPlan, shortClock } from "../PlanTrack";
import { cn } from "../ui";
import { EvidenceItem } from "./Evidence";
import { ExpandRow } from "./shared";

type Raw = Record<string, unknown>;

/**
 * The step whose frame image belongs to this step, or null. A step that borrows another step's frame shows none of
 * its own, and a frame with nothing drawn in it is not shown.
 */
export function thumbStep(elements: readonly Raw[] | null, track: Track, step: string): string | null {
  if (!elements || evidenceStepFor(track, step) !== step) return null;
  const frame = findStepFrame(elements, step);
  if (!frame) return null;
  const box = elementBounds(frame);
  const drawn = elements.some((el) => {
    if (el === frame || el.isDeleted === true || el.type === "frame") return false;
    if (el.frameId === frame.id) return true;
    const at = elementBounds(el);
    const x = at.x + at.w / 2;
    const y = at.y + at.h / 2;
    return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
  });
  return drawn ? step : null;
}

/** One row per step of the plan: its time and coverage, and on opening it what the judge read there. */
export function Steps({
  session,
  scorecard,
  elements,
  open,
  onToggle,
  focusedElementId,
}: {
  session: PublicSession;
  scorecard: Scorecard;
  /** The saved board, for each step's frame; null when it could not be loaded. */
  elements: readonly Raw[] | null;
  open: ReadonlySet<string>;
  onToggle: (step: string) => void;
  focusedElementId: string | null;
}) {
  const judged = new Map(scorecard.steps.map((s) => [s.phase, s]));
  // A gap round leaves most steps out on purpose, so a row for each of them would read as work not done.
  const phases = phasesFor(session.track).filter(
    (p) =>
      session.focus === null ||
      p.id === session.focus.source?.step ||
      judged.has(p.id) ||
      (session.steps?.[p.id]?.covered ?? 0) > 0 ||
      (session.stepNotes[p.id] ?? "").trim() !== "",
  );
  const timing = new Map((scorecard.phaseTiming ?? []).map((row) => [row.phase, row]));
  const checks = new Map((scorecard.stepQuoteChecks ?? []).map((c) => [`${c.phase}:${c.index}`, c.verified]));
  const moments = momentsByStep(
    scorecard.timeline,
    phases.map((p) => p.id),
    session.phaseHistory,
  );
  // Pins are numbered once across the board, in step order, so a number means the same pin everywhere.
  const order = new Map(phases.map((p, i) => [p.id, i]));
  const numbered = [...session.pins].sort((a, b) => (order.get(a.phase ?? "") ?? 99) - (order.get(b.phase ?? "") ?? 99) || a.at - b.at);
  const numberOf = new Map(numbered.map((pin, i) => [pin.id, i + 1]));

  return (
    <section id="steps" aria-labelledby="steps-heading">
      <h2 id="steps-heading" className="mb-1.5 text-body font-semibold">
        Step by step
      </h2>
      <ul className="divide-y divide-border border-t border-border">
        {phases.map((phase) => {
          const judgedStep = judged.get(phase.id);
          const step = session.steps?.[phase.id];
          const took = (judgedStep?.took ?? []).map((t, i) => ({ ...t, verified: checks.get(`${phase.id}:${i}`) }));
          const held = took.filter((t) => t.evidence.polarity === "plus");
          const against = took.filter((t) => t.evidence.polarity === "minus");
          // Without the judge's reading of a step, the checklist's open items say what is missing.
          const missing = judgedStep ? judgedStep.missing : (step?.items ?? []).filter((i) => i.state !== "covered").map((i) => i.label);
          const pins = numbered.filter((pin) => pin.phase === phase.id);
          const keyMoments = moments.get(phase.id) ?? [];
          const text = (session.stepNotes[phase.id] ?? "").trim();
          const summary = session.stepSummaries[phase.id];
          const noteLines = summary?.status === "done" && summary.proposed.length + summary.agreed.length > 0 ? summary : null;
          const thumb = thumbStep(elements, session.track, phase.id);
          const row = timing.get(phase.id);
          const hasText = held.length + against.length + missing.length + pins.length + keyMoments.length > 0 || text !== "" || noteLines !== null;
          const covered = step && step.total > 0 && !isUnchecked(step) ? `${step.covered} of ${step.total} covered` : null;
          return (
            <ExpandRow
              key={phase.id}
              id={`step-${phase.id}`}
              open={open.has(phase.id)}
              onToggle={() => onToggle(phase.id)}
              name={phase.label}
              columns="@[30rem]:grid-cols-[minmax(0,1fr)_8.125rem_8.125rem_1.5rem]"
              cells={
                <>
                  <span className={cn(row && overPlan(row) && "text-warning")}>
                    {row ? (
                      <>
                        {shortClock(row.actualMinutes * 60_000)} of {formatMinutes(row.plannedMinutes)} min
                        {overPlan(row) ? <span className="sr-only">, over plan</span> : null}
                      </>
                    ) : null}
                  </span>
                  <span>{covered}</span>
                </>
              }
            >
              {hasText || thumb ? (
                <div className={cn("grid gap-5", thumb && "@[36rem]:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]")}>
                  {thumb && elements ? (
                    <FrameThumb elements={elements} step={thumb} pins={pins} numberOf={numberOf} label={phase.label} focusedElementId={focusedElementId} />
                  ) : null}
                  <div className="min-w-0 space-y-3">
                    {held.length > 0 ? (
                      <Part title="What held">
                        <ul className="space-y-2">
                          {held.map((t, i) => (
                            <EvidenceItem key={i} evidence={t.evidence} verified={t.verified} point={t.point} />
                          ))}
                        </ul>
                      </Part>
                    ) : null}
                    {missing.length + against.length > 0 ? (
                      <Part title="What was missing">
                        {missing.length > 0 ? (
                          <ul className="list-disc space-y-1 pl-4 text-ui text-muted-foreground">
                            {missing.map((line, i) => (
                              <li key={i} className="break-words">
                                {line}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        {against.length > 0 ? (
                          <ul className={cn("space-y-2", missing.length > 0 && "mt-2")}>
                            {against.map((t, i) => (
                              <EvidenceItem key={i} evidence={t.evidence} verified={t.verified} point={t.point} />
                            ))}
                          </ul>
                        ) : null}
                      </Part>
                    ) : null}
                    {pins.length > 0 ? (
                      <Part title="Pinned on the board">
                        <ol className="space-y-1.5">
                          {pins.map((pin) => (
                            <li key={pin.id} className="flex gap-2 text-ui">
                              <span className="ir-pin ir-pin--inline" data-tone={pin.tone} aria-hidden="true">
                                {numberOf.get(pin.id)}
                              </span>
                              <span className="min-w-0 break-words text-muted-foreground">
                                <span className="font-semibold text-foreground">{PIN_TONE_LABEL[pin.tone]}.</span> {pin.note}
                              </span>
                            </li>
                          ))}
                        </ol>
                      </Part>
                    ) : null}
                    {keyMoments.length > 0 ? (
                      <Part title="Key moments">
                        <ol className="space-y-1">
                          {keyMoments.map((moment, i) => (
                            <li key={i} className="flex gap-3 text-ui">
                              <span className="w-11 shrink-0 tabular-nums text-muted-foreground">{shortAt(moment.at)}</span>
                              <span className="min-w-0 break-words">{moment.note}</span>
                            </li>
                          ))}
                        </ol>
                      </Part>
                    ) : null}
                    <RoundNotes text={text} summary={noteLines} />
                  </div>
                </div>
              ) : null}
            </ExpandRow>
          );
        })}
      </ul>
    </section>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-1 text-meta font-semibold text-foreground">{title}</h3>
      {children}
    </div>
  );
}

/** One frame of the saved board with its pins at the places they were attached. */
function FrameThumb({
  elements,
  step,
  pins,
  numberOf,
  label,
  focusedElementId,
}: {
  elements: readonly Raw[];
  step: string;
  pins: readonly BoardPin[];
  numberOf: ReadonlyMap<string, number>;
  label: string;
  focusedElementId: string | null;
}) {
  const frame = findStepFrame(elements, step);
  const frameId = frame ? String(frame.id) : null;
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!frameId) return;
    let live = true;
    let made: string | null = null;
    frameImageUrl(elements, frameId).then(
      (u) => {
        made = u;
        if (live) setUrl(u);
        else URL.revokeObjectURL(u);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [elements, frameId]);

  if (!frame) return null;
  const box = elementBounds(frame);
  const byId = new Map(elements.map((el) => [String(el.id), el]));
  const spot = (elementId: string) => {
    const el = byId.get(elementId);
    if (!el) return null;
    const a = pinAnchor(el);
    const left = ((a.x - box.x) / Math.max(1, box.w)) * 100;
    const top = ((a.y - box.y) / Math.max(1, box.h)) * 100;
    return left >= 0 && left <= 100 && top >= 0 && top <= 100 ? { left: `${left}%`, top: `${top}%` } : null;
  };
  const focusSpot = focusedElementId ? spot(focusedElementId) : null;
  return (
    <figure className="step-well m-0 self-start">
      <div className="step-thumb" style={{ aspectRatio: `${Math.max(1, box.w)} / ${Math.max(1, box.h)}` }}>
        {url ? <img src={url} alt={`The ${label} frame of your board`} /> : <div className={cn("size-full", !failed && "skeleton")} />}
        {url && focusSpot ? (
          <span
            aria-hidden="true"
            style={focusSpot}
            className="pointer-events-none absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-primary/15"
          />
        ) : null}
        {url
          ? pins.map((pin) => {
              const at = spot(pin.elementId);
              return at ? (
                <span key={pin.id} className="ir-pin" data-tone={pin.tone} style={at} aria-hidden="true">
                  {numberOf.get(pin.id)}
                </span>
              ) : null;
            })
          : null}
      </div>
      {failed ? <figcaption className="mt-1 text-meta text-muted-foreground">The image of this frame could not be drawn.</figcaption> : null}
    </figure>
  );
}

/** Text written for the step and the notepad of the step, for a round that holds them. */
function RoundNotes({ text, summary }: { text: string; summary: StepSummary | null }) {
  if (!summary && !text) return null;
  return (
    <Part title="Your notes from the round">
      {summary && summary.proposed.length > 0 ? <NoteList title="You proposed" lines={summary.proposed} /> : null}
      {summary && summary.agreed.length > 0 ? <NoteList title="Agreed" lines={summary.agreed} /> : null}
      {text ? <p className="whitespace-pre-wrap break-words text-ui text-muted-foreground">{text}</p> : null}
    </Part>
  );
}

function NoteList({ title, lines }: { title: string; lines: readonly string[] }) {
  return (
    <div className="mb-1.5">
      <p className="text-meta text-muted-foreground">{title}</p>
      <ul className="list-disc space-y-0.5 pl-4 text-ui text-muted-foreground">
        {lines.map((line, i) => (
          <li key={i} className="break-words">
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}
