import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import type { AnchorTarget } from "../../shared/blocks";
import { gapDividerText, teachMessage } from "../../shared/gaps";
import { stepOfElement } from "../../shared/graph/frames";
import { levelConfig } from "../../shared/levels";
import type { PublicSession, Scorecard } from "../../shared/types";
import { ApiError, api } from "../backend";
import { findStepFrame } from "../board/stepFrames";
import type { CodeReveal } from "../code/CodeEditor";
import { ChatPanel } from "../components/ChatPanel";
import { ChatResizeHandle, useChatWidth } from "../components/ChatWidth";
import { FixFirst, OtherGaps, sortedGaps, type GapActions } from "../components/debrief/Gaps";
import { JudgeSaw } from "../components/debrief/JudgeSaw";
import { DebriefFailed, DebriefProgress } from "../components/debrief/Progress";
import { ReferenceAnswer } from "../components/debrief/Reference";
import { Result } from "../components/debrief/Result";
import { TestResults } from "../components/debrief/Scenarios";
import { Scores } from "../components/debrief/Scores";
import { toggled } from "../components/debrief/shared";
import { Steps, thumbStep } from "../components/debrief/Steps";
import { TimingRows } from "../components/debrief/Timing";
import { ArrowLeftIcon, SendIcon, WarnIcon } from "../components/icons";
import { ConnectionBanner, MessageBanners } from "../components/Notices";
import { OverflowMenu } from "../components/OverflowMenu";
import { SidePanel } from "../components/SidePanel";
import { Badge, Banner, Button, Card, SectionTitle, cn } from "../components/ui";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { nextAction } from "../lib/debriefNext";
import { levelNames, timeUsedText } from "../lib/debriefResult";
import { MODE_LABEL, TRACK_LABEL, TRACK_TITLE } from "../lib/format";
import { currentGap, gapMarks, type GapMark } from "../lib/gapMarks";
import { scrollToInScroller } from "../lib/scrollInScroller";
import { finalRoundMs, phaseSpentMs } from "../lib/timing";
import { useUrlFlag } from "../lib/useUrlFlag";
import { withViewTransition } from "../lib/viewTransition";
import { Link, navigate } from "../router";
import type { ChatItem, SessionController } from "../session/types";
import type { Theme } from "../theme";

type Panel = "judge" | "reference";

const PANEL_TITLE: Record<Panel, string> = { judge: "What the judge saw", reference: "Reference answer" };
const HEADER_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });

/** Runs after React and the chat have caught up with a change of what is on screen. */
const afterPaint = (run: () => void) => requestAnimationFrame(() => requestAnimationFrame(run));

interface DebriefViewProps {
  ctl: SessionController;
  session: PublicSession;
  theme: Theme;
  boardImageUrl: string;
}

export function DebriefView({ ctl, session, theme, boardImageUrl }: DebriefViewProps) {
  const { state, actions } = ctl;
  const [chatWidth, setChatWidth] = useChatWidth(400);
  // Both are kept in the address, so a reload keeps the tab and the full screen.
  const [coachSide, setCoachSide] = useUrlFlag("side", "coach");
  const [coachFocus, setCoachFocus] = useUrlFlag("focus", "coach");
  const stacked = useMediaQuery("(width < 48rem)");
  const scorecard = session.scorecard;
  // Without a scorecard there is nothing to sit beside, so the page is one centred column.
  const full = coachFocus && scorecard !== null;
  const tabbed = !stacked && !full;
  const chatShown = !tabbed || coachSide;
  const debriefed = session.status === "debriefed";
  const connected = state.connection === "open";
  const coach = state.agent.coach;

  const [panel, setPanel] = useState<Panel | null>(null);
  const [codeReveal, setCodeReveal] = useState<CodeReveal | null>(null);
  const [openSteps, setOpenSteps] = useState<ReadonlySet<string>>(new Set());
  const [focusedElementId, setFocusedElementId] = useState<string | null>(null);

  const mainRef = useRef<HTMLElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const savedScroll = useRef({ main: 0, page: 0 });
  const focusCoach = (on: boolean) => {
    // The scorecard is not rendered while the chat fills the screen, so where it was scrolled to is kept here.
    if (on) savedScroll.current = { main: mainRef.current?.scrollTop ?? 0, page: pageRef.current?.scrollTop ?? 0 };
    withViewTransition(() => setCoachFocus(on), "pane");
  };
  useLayoutEffect(() => {
    if (full) {
      // Leaving the full screen lands on the chat, not on the scores.
      setCoachSide(true);
      return;
    }
    if (mainRef.current) mainRef.current.scrollTop = savedScroll.current.main;
    if (pageRef.current) pageRef.current.scrollTop = savedScroll.current.page;
  }, [full, setCoachSide]);

  // Escape leaves the full screen unless the chat used it to stop speech, which marks the event handled first.
  useEffect(() => {
    if (!full) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) withViewTransition(() => setCoachFocus(false), "pane");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full, setCoachFocus]);

  /** A hidden chat cannot scroll to a message or take focus, so it is shown before anything else happens. */
  const showCoach = () => {
    if (tabbed) flushSync(() => setCoachSide(true));
  };

  // A reply that arrives behind the scores is announced on the tab until the chat is opened.
  const latestReply = ctl.chat.coach.findLast((item) => item.role !== "candidate" && item.role !== "system")?.id ?? null;
  const [seenReply, setSeenReply] = useState(latestReply);
  if (chatShown && seenReply !== latestReply) setSeenReply(latestReply);
  const unread = !chatShown && seenReply !== latestReply;

  // A "Now on" divider or a part of a failed opening is not a start, so the button stays until the opening lands.
  const candidateSpoke = ctl.chat.coach.some((item) => item.role === "candidate");
  const coachStarted = candidateSpoke || (ctl.chat.coach.some((item) => item.role !== "system") && coach.state !== "error");
  const startCoach =
    debriefed && !coachStarted ? (
      <div className="flex flex-col items-center gap-3">
        <p>The coach sums up the round and teaches the gaps, starting with the one you pick. Press Teach me this on a gap, ask a question, or start here.</p>
        <Button variant="outline" disabled={!connected || coach.state === "thinking"} onClick={() => actions.openCoach()}>
          Start with the coach
        </Button>
      </div>
    ) : null;

  const marks = useGapMarks(scorecard, session, ctl.chat.coach);
  const gaps = scorecard ? sortedGaps(scorecard) : [];
  const current = currentGap(gaps, marks);
  const next = nextAction({ gaps, marks, mode: session.mode, readiness: scorecard?.readiness?.call ?? null });

  const [practising, setPractising] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const start = (body: Parameters<typeof api.createSession>[0], fallback: string, onFail: () => void) => {
    setStartError(null);
    api.createSession(body).then(
      ({ sessionId }) => navigate(`/session/${sessionId}`),
      (error: unknown) => {
        onFail();
        setStartError(error instanceof ApiError && error.message ? error.message : fallback);
      },
    );
  };
  const gapActions: GapActions = {
    canSend: debriefed && connected,
    practising,
    onTeach: (gap) => {
      showCoach();
      actions.sendChat("coach", teachMessage(gap));
      revealCoach();
    },
    onContinue: (gap) => {
      showCoach();
      afterPaint(() => showGapInChat(gap.title));
    },
    onPractise: (gap) => {
      setPractising(gap.title);
      start(
        { problemId: session.problemId, mode: "guided", focus: { title: gap.title, goodLooksLike: gap.whatGoodLooksLike, sourceSessionId: session.id } },
        "The practice round could not start.",
        () => setPractising(null),
      );
    },
  };
  const act = () => {
    if (next.kind === "practise_gap") gapActions.onPractise(next.gap);
    else if (next.kind === "try_interview") {
      setStarting(true);
      start({ problemId: session.problemId, mode: "interview" }, "The interview could not be started.", () => setStarting(false));
    }
  };

  const banners = (
    <>
      <ConnectionBanner status={state.connection} onRetry={actions.reconnect} />
      <MessageBanners state={state} actions={actions} />
    </>
  );

  const handleAnchor = (target: AnchorTarget) => {
    if (!scorecard) return;
    // An anchor points into the scorecard, which is not on screen while the chat fills it.
    if (full) withViewTransition(() => setCoachFocus(false), "pane");
    if (target.kind === "code") {
      if (session.track !== "lld") return;
      setPanel("judge");
      // The editor must be mounted before the reveal changes, or it takes the reveal as already done.
      afterPaint(() => {
        setCodeReveal((prev) => ({
          line: target.line,
          column: 1,
          ...(target.endLine !== undefined ? { endLine: target.endLine } : {}),
          nonce: (prev?.nonce ?? 0) + 1,
        }));
        afterPaint(() => scrollToInScroller(document.getElementById("final-code")));
      });
      return;
    }
    const elements = state.board?.elements ?? null;
    const raw = elements ? (stepOfElement(elements, target.elementId) ?? (findStepFrame(elements, target.elementId) ? target.elementId : null)) : null;
    const step = raw && thumbStep(elements, session.track, raw);
    if (!step) {
      setPanel("judge");
      return;
    }
    setOpenSteps((open) => new Set(open).add(step));
    setFocusedElementId(target.elementId);
    afterPaint(() => scrollToInScroller(document.getElementById(`step-${step}`), { behavior: "smooth" }));
  };

  const hasReference = (session.reference?.sections.length ?? 0) > 0;
  const panels: Panel[] = scorecard ? (hasReference ? ["judge", "reference"] : ["judge"]) : [];
  const roundMs = finalRoundMs(session);
  const levelLabel = session.level && scorecard ? levelConfig(session.level).label : null;
  const about = [
    `${TRACK_LABEL[session.track]} ${MODE_LABEL[session.mode].toLowerCase()}`,
    scorecard && levelLabel !== levelNames(scorecard.verdict, session.level).target ? levelLabel : null,
    HEADER_DAY.format(new Date(session.createdAt)),
    roundMs !== null ? timeUsedText(session.mode === "guided", roundMs, session.clock.durationMs) : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="fade-in flex h-full min-h-0 flex-col overflow-clip">
      {full ? null : (
        <header className="relative z-10 flex h-[52px] shrink-0 items-center gap-3 border-b border-border bg-background px-3 sm:px-4">
          <Link href="/" aria-label="Back to Today" className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
            <ArrowLeftIcon size={16} />
          </Link>
          <h1 className="min-w-0 max-w-[60%] shrink-0 truncate text-body font-bold" title={session.title}>
            {session.title}
          </h1>
          <span className="hidden min-w-0 truncate text-ui text-muted-foreground sm:inline" title={TRACK_TITLE[session.track]}>
            {about}
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {debriefed ? null : <StatusChip status={session.status} />}
            {panels.length === 0 ? null : stacked ? (
              // The menu hands focus back to its button first, so the panel can return it there when it closes.
              <OverflowMenu label="More" items={panels.map((id) => ({ label: PANEL_TITLE[id], onSelect: () => requestAnimationFrame(() => setPanel(id)) }))} />
            ) : (
              panels.map((id) => (
                <Button key={id} variant="ghost" size="sm" onClick={() => setPanel(id)}>
                  {PANEL_TITLE[id]}
                </Button>
              ))
            )}
          </div>
        </header>
      )}

      {full ? null : banners}

      <div ref={pageRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-clip">
        {full ? null : (
          <main ref={mainRef} className="page-canvas relative min-w-0 flex-1 overflow-y-auto max-md:flex-none max-md:overflow-visible" tabIndex={-1}>
            <div className={cn("reveal-children @container mx-auto space-y-6 px-4 pb-10 pt-8 sm:px-8", scorecard ? "max-w-[calc(760px+8rem)] xl:px-16" : "max-w-2xl")}>
              {session.status === "debriefing" ? (
                <DebriefProgress track={session.track} debrief={state.debrief}>
                  <WhileYouWait session={session} />
                </DebriefProgress>
              ) : null}
              {session.status === "failed" ? <DebriefFailed onRetry={actions.retryDebrief} connected={connected} /> : null}
              {scorecard ? (
                <>
                  <Result scorecard={scorecard} level={session.level} gapRound={session.focus !== null} />
                  <div>
                    <FixFirst
                      key={current?.title}
                      gap={current}
                      mark={current ? marks.get(current.title) : undefined}
                      hasGaps={gaps.length > 0}
                      next={next}
                      busy={starting || practising !== null}
                      onNext={act}
                      actions={gapActions}
                    />
                    {startError ? (
                      <Banner tone="bad" role="alert" className="mt-3">
                        <WarnIcon size={16} />
                        <span>{startError}</span>
                      </Banner>
                    ) : null}
                    {stacked ? (
                      <section aria-labelledby="scores-heading" className="mt-6">
                        <h2 id="scores-heading" className="mb-1.5 text-body font-semibold">
                          Scores
                        </h2>
                        <Scores scorecard={scorecard} level={session.level} gapRound={session.focus !== null} />
                      </section>
                    ) : null}
                    <div className={stacked ? "mt-6" : "mt-3.5"}>
                      <OtherGaps gaps={gaps} current={current} marks={marks} problemId={session.problemId} actions={gapActions} />
                    </div>
                  </div>
                  <Steps
                    session={session}
                    scorecard={scorecard}
                    elements={state.board?.elements ?? null}
                    open={openSteps}
                    onToggle={(step) => setOpenSteps((open) => toggled(open, step))}
                    focusedElementId={focusedElementId}
                  />
                  {session.track === "lld" ? <TestResults scorecard={scorecard} /> : null}
                </>
              ) : debriefed ? (
                <Card className="p-6 text-ui text-muted-foreground">The scorecard is not available for this session.</Card>
              ) : null}
            </div>
          </main>
        )}

        {scorecard === null ? null : (
          <>
            {full ? null : (
              <div className="hidden md:flex">
                <ChatResizeHandle width={chatWidth} onChange={setChatWidth} />
              </div>
            )}
            {/* Below the md breakpoint the coach is the last section of one scrolling page, and the scores sit higher up in it. */}
            <aside
              data-nested-scroll={stacked ? "" : undefined}
              style={{ "--chat-width": `${chatWidth}px` } as CSSProperties}
              className={cn(
                "coach-pane flex min-h-0 shrink-0 flex-col",
                full ? "w-full min-w-0 flex-1" : "h-[80dvh] border-t border-border md:h-auto md:w-[min(var(--chat-width),45vw)] md:border-l md:border-t-0",
              )}
            >
              {full ? banners : null}
              {tabbed ? <SideTabs coach={coachSide} unread={unread} onSelect={setCoachSide} /> : null}
              <div className="relative min-h-0 flex-1">
                {tabbed ? (
                  <div
                    id="side-scores"
                    role="tabpanel"
                    aria-labelledby="side-scores-tab"
                    inert={coachSide}
                    className={cn("absolute inset-0 flex flex-col", coachSide && "invisible")}
                  >
                    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
                      <Scores scorecard={scorecard} level={session.level} gapRound={session.focus !== null} />
                    </div>
                    <button
                      type="button"
                      className="mx-3.5 mb-3.5 flex shrink-0 items-center justify-between gap-3 rounded-xl border border-border-strong px-3.5 py-3 text-left text-ui text-muted-foreground hover:bg-muted"
                      onClick={() => {
                        showCoach();
                        afterPaint(() => document.querySelector<HTMLTextAreaElement>('section[aria-label="Coach"] textarea')?.focus({ preventScroll: true }));
                      }}
                    >
                      Ask the coach about this round
                      <SendIcon size={16} />
                    </button>
                  </div>
                ) : null}
                {/* Kept mounted behind the scores: `inert` turns its microphone and speech off, and `invisible` keeps its scroll place. */}
                <div
                  id="side-coach"
                  role={tabbed ? "tabpanel" : undefined}
                  aria-labelledby={tabbed ? "side-coach-tab" : undefined}
                  inert={!chatShown}
                  className={cn("absolute inset-0 flex flex-col", !chatShown && "invisible")}
                >
                  {coach.state === "error" ? (
                    <Banner tone="bad" role="alert">
                      <WarnIcon size={16} />
                      <span>
                        {coach.error ?? "The coach could not answer."} {coachStarted ? "Send your message again." : "Press Start with the coach to try again."}
                      </span>
                    </Banner>
                  ) : null}
                  <div className="min-h-0 flex-1">
                    <ChatPanel
                      heading="Coach"
                      hideHeading={tabbed}
                      focus={{ on: full, onToggle: () => focusCoach(!full) }}
                      speaker="Coach"
                      items={ctl.chat.coach}
                      agent={coach}
                      disabled={!debriefed || !connected}
                      inputLabel="Message to the coach"
                      placeholder={debriefed ? "Ask the coach about a gap…" : "Waiting for the scorecard…"}
                      empty={debriefed ? startCoach : "The coach joins when the scorecard is ready."}
                      topSlot={ctl.chat.coach.length > 0 && startCoach ? <div className="px-2 py-4 text-center text-ui text-muted-foreground">{startCoach}</div> : undefined}
                      onSend={(text) => actions.sendChat("coach", text)}
                      onAnchor={handleAnchor}
                    />
                  </div>
                </div>
              </div>
            </aside>
          </>
        )}
      </div>

      {panel && scorecard ? (
        <SidePanel size="wide" kicker={session.title} title={PANEL_TITLE[panel]} onClose={() => setPanel(null)}>
          {panel === "judge" ? (
            <JudgeSaw
              imageUrl={boardImageUrl}
              graphText={state.graph.text}
              code={state.code}
              lld={session.track === "lld"}
              theme={theme}
              track={session.track}
              answers={session.stepNotes}
              lint={scorecard.lintIssues ?? []}
              codeReveal={codeReveal}
            />
          ) : session.reference ? (
            <ReferenceAnswer reference={session.reference} />
          ) : null}
        </SidePanel>
      ) : null}
    </div>
  );
}

const SIDES = [
  { id: "scores", label: "Scores", coach: false },
  { id: "coach", label: "Coach", coach: true },
] as const;

function SideTabs({ coach, unread, onSelect }: { coach: boolean; unread: boolean; onSelect: (coach: boolean) => void }) {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    onSelect(!coach);
    document.getElementById(`side-${coach ? "scores" : "coach"}-tab`)?.focus();
  };
  return (
    <div role="tablist" aria-label="Scores and coach" onKeyDown={onKeyDown} className="flex h-12 shrink-0 gap-[18px] border-b border-border px-5">
      {SIDES.map((side) => {
        const selected = side.coach === coach;
        const news = side.coach && unread;
        return (
          <button
            key={side.id}
            id={`side-${side.id}-tab`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`side-${side.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(side.coach)}
            className={cn(
              "border-b-2 text-ui font-medium transition-colors hover:text-foreground",
              selected ? "border-foreground text-foreground" : "border-transparent",
              !selected && (news ? "text-primary-text" : "text-muted-foreground"),
            )}
          >
            {news ? "Coach, new reply" : side.label}
          </button>
        );
      })}
    </div>
  );
}

function StatusChip({ status }: { status: PublicSession["status"] }) {
  return status === "failed" ? <Badge tone="bad">Debrief failed</Badge> : <Badge tone="accent">Debriefing</Badge>;
}

/**
 * What each gap has with the coach, from the session's records. A round saved before records existed has none,
 * so its coach chat is read for "Teach me this" messages instead.
 */
function useGapMarks(scorecard: Scorecard | null, session: PublicSession, coach: ChatItem[]): Map<string, GapMark> {
  return useMemo(() => {
    const texts = coach.filter((item) => item.role === "candidate").map((item) => item.text);
    return gapMarks(scorecard?.gaps ?? [], session.gapProgress, texts, session.gapPractice ?? {});
  }, [scorecard, session.gapProgress, session.gapPractice, coach]);
}

/** The plan against the clock, worked out from the phase history while the judge is still busy. */
function WhileYouWait({ session }: { session: PublicSession }) {
  const roundMs = finalRoundMs(session);
  if (roundMs === null || session.phasePlan.length === 0) return null;
  const spent = phaseSpentMs(session.phaseHistory, session.phasePlan[0]?.id, session.phase, roundMs);
  const rows = session.phasePlan.map((phase) => ({
    phase: phase.id,
    label: phase.label,
    plannedMinutes: phase.minutes,
    actualMinutes: Math.round(((spent[phase.id] ?? 0) / 60_000) * 10) / 10,
  }));
  return (
    <section aria-labelledby="wait-timing-heading">
      <SectionTitle id="wait-timing-heading" aside="Your plan against what happened">
        Where the time went
      </SectionTitle>
      <TimingRows rows={rows} />
    </section>
  );
}

/** On a phone the coach is the last section of a scrolling page, so the page itself moves to it. Beside the scorecard there is nothing to move. */
function revealCoach(): HTMLElement | null {
  const coach = document.querySelector<HTMLElement>('section[aria-label="Coach"]');
  scrollToInScroller(coach, { behavior: "smooth", block: "start" });
  return coach;
}

/**
 * Brings the coach chat to the divider where the gap began, or to the chat itself when the round has no divider.
 * The gap's newest divider is often already on screen at the foot of the chat, so scrolling alone shows no change.
 * The divider flashes to show which lesson is meant, and the cursor lands in the coach's box, ready for an answer.
 */
function showGapInChat(title: string): void {
  const text = gapDividerText(title);
  const coach = revealCoach();
  const dividers = [...document.querySelectorAll<HTMLElement>("[data-gap-divider]")].filter((el) => el.dataset.gapDivider === text);
  const divider = dividers.at(-1);
  scrollToInScroller(divider ?? coach, { behavior: "smooth", block: divider ? "nearest" : "start" });
  if (divider) {
    divider.classList.remove("chat-flash");
    void divider.offsetWidth;
    divider.classList.add("chat-flash");
  }
  coach?.querySelector<HTMLTextAreaElement>("textarea")?.focus({ preventScroll: true });
}
