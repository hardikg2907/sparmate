import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { stripBlockMarkers, type AnchorTarget } from "../../shared/blocks";
import { Board } from "../board/Board";
import { CodeEditor, type CodeReveal } from "../code/CodeEditor";
import { Console } from "../code/Console";
import { ChatPanel } from "../components/ChatPanel";
import { ChatResizeHandle, useChatWidth } from "../components/ChatWidth";
import { ConfirmModal } from "../components/ConfirmModal";
import { DiscardNote } from "../components/DiscardNote";
import { GraphPanel } from "../components/GraphPanel";
import { EndInterviewButton } from "../components/EndInterviewButton";
import {
  ArrowLeftIcon,
  BookIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  CrossIcon,
  InfoIcon,
  PauseIcon,
  PlayIcon,
  SpinnerIcon,
  TrashIcon,
  VolumeIcon,
  VolumeXIcon,
  WarnIcon,
} from "../components/icons";
import { Markdown } from "../components/Markdown";
import { ConnectionBanner, MessageBanners } from "../components/Notices";
import { OverflowMenu, type MenuItem } from "../components/OverflowMenu";
import { StepLine, StepList, shortClock } from "../components/PlanTrack";
import { StepChecklist, StepNeeds } from "../components/StepChecklist";
import { StepVerdictNote } from "../components/StepVerdictNote";
import { Timer } from "../components/Timer";
import { Banner, Button, EmptyState, Popover, PopoverContent, PopoverTrigger, Segmented, Tooltip, cn, toast } from "../components/ui";
import { phasesFor } from "../../shared/phases";
import { evidenceStepFor } from "../../shared/stepFrames";
import { armChime, playChime, useStepSound } from "../lib/chime";
import { NO_CUE, isTimedRound, nudgeIds, observeStep, stepPace } from "../lib/plan";
import { revealFor } from "../lib/reveal";
import { phaseSpentMs } from "../lib/timing";
import { useRoundMs } from "../hooks/useClock";
import { useDelayed } from "../hooks/useDelayed";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { MODE_LABEL, TRACK_TITLE, formatClock } from "../lib/format";
import { ERROR_PAUSE_TEXT, pauseText } from "../lib/pause";
import { activateRoomAnchor } from "../lib/roomAnchor";
import { Link, navigate } from "../router";
import type { SessionController } from "../session/types";
import type { PublicSession } from "../../shared/types";
import { hasCode } from "../../shared/roundTypes";
import type { Theme } from "../theme";

type Tab = "code" | "diagram";

// The guided step actions sit just above the composer.
const GUIDED_ACTION = "h-7 px-2.5 text-meta max-md:h-10";

interface RoomViewProps {
  ctl: SessionController;
  session: PublicSession;
  theme: Theme;
  studyDir: string | null;
}

export function RoomView({ ctl, session, theme, studyDir }: RoomViewProps) {
  const { state, actions } = ctl;
  const guided = session.mode === "guided";
  const lld = hasCode(session.track);
  const paused = session.status === "paused";
  // After time is up the round is frozen while the interviewer closes it; the debrief page takes over next.
  const ended = session.status === "ended";
  const agent = state.agent.interview;
  const [tab, setTab] = useState<Tab>(lld ? "code" : "diagram");
  const [graphOpen, setGraphOpen] = useState(false);
  // Which board view he last asked for; the board opens on the current step's frame.
  const [boardView, setBoardView] = useState<"step" | "board">("step");
  const [confirm, setConfirm] = useState<"end" | "leave" | "discard" | null>(null);
  const [reveal, setReveal] = useState<CodeReveal | null>(null);
  const [chatWidth, setChatWidth] = useChatWidth();
  // On a phone the chat shrinks to a strip while the work area shows, and the work area gives way while the chat is opened.
  const [phoneView, setPhoneView] = useState<"work" | "chat">("work");
  const phone = useMediaQuery("(width < 48rem)");
  const workHidden = phone && phoneView === "chat";

  const errored = agent.state === "error";
  // A model error offers Retry; every other pause is the user's to lift with Resume.
  const needsRetry = errored || (paused && session.pauseReason === "error");
  const chatLocked = errored || paused || ended;
  const connected = state.connection === "open";
  const speaker = guided ? "Guide" : "Interviewer";
  const timed = isTimedRound(session);
  const [problemOpen, setProblemOpen] = useState(false);
  const nudges = useMemo(() => (timed ? nudgeIds(session.transcript) : new Set<string>()), [timed, session.transcript]);
  const leaveNeedsConfirm = session.status === "live" && !guided;

  const jumpTo = (line: number, column: number) => {
    setTab("code");
    setReveal((prev) => ({ line, column, nonce: (prev?.nonce ?? 0) + 1 }));
  };

  const handleAnchor = (target: AnchorTarget) => {
    activateRoomAnchor(target, {
      lld,
      tab,
      phoneView,
      graphOpen,
      diagramFitted,
      focusBoardElement: (elementId) => ctl.boardRef.current?.focusElement(elementId) ?? "not_ready",
      setPhoneView,
      setGraphOpen,
      setTab,
      setReveal,
      notifyError: (message) => {
        toast.error(message);
      },
    });
  };

  const frameStep = evidenceStepFor(session.track, session.phase);
  const boardShown = !lld || tab === "diagram";
  const currentPhase = phasesFor(session.track).find((p) => p.id === session.phase);
  const phaseLabel = currentPhase?.label ?? session.phase;
  const verdict = session.stepVerdicts?.[session.phase];
  // A passed step turns the check button into "Move on"; the last step has nowhere to go, so it stays a check.
  const nextStep = verdict?.verdict === "pass" ? session.phasePlan[session.phasePlan.findIndex((p) => p.id === session.phase) + 1] : undefined;

  // The class diagram mounts hidden behind the code, so its first view is fitted when the tab is first opened.
  const diagramFitted = useRef(false);
  useEffect(() => {
    if (!lld || tab !== "diagram" || diagramFitted.current) return;
    diagramFitted.current = ctl.boardRef.current?.showStep(frameStep, false) ?? false;
  }, [lld, tab, frameStep, ctl.boardRef]);

  // A step's answer lives in its frame, so a step coming onto the rail brings that frame into view. In a
  // machine-coding round a step with no frame is answered in the code, so the editor comes forward instead.
  const showPhase = (phase: string) => {
    const target = revealFor(session.track, phase);
    if (target.view === "code") {
      setTab("code");
      return;
    }
    if (lld) {
      diagramFitted.current = true;
      setTab("diagram");
    }
    setBoardView("step");
    ctl.boardRef.current?.showStep(target.step);
  };

  // The guide and the interviewer move the rail as well as a click, and the board already opens on the first step.
  const shownPhase = useRef(session.phase);
  const revealPhase = useEffectEvent(showPhase);
  useEffect(() => {
    if (shownPhase.current === session.phase) return;
    shownPhase.current = session.phase;
    revealPhase(session.phase);
  }, [session.phase]);

  // A click moves the rail and the effect above reveals it; the step already on the rail has no move to react to.
  const selectPhase = (phase: string) => {
    // The rail stays in the header while the chat fills a phone, so a tap on it brings the work area back.
    setPhoneView("work");
    if (phase === session.phase) showPhase(phase);
    else actions.setPhase(phase);
  };

  const toggleProblem = () => {
    setPhoneView("work");
    setProblemOpen((open) => !open);
  };

  const errorCount = state.code?.diagnostics.filter((d) => d.severity === "error").length ?? 0;
  const warningCount = state.graph.warnings.length;

  const attemptPath = lld ? (session.code?.path ?? state.code?.path ?? null) : null;
  const copyAttemptPath = () => {
    if (!attemptPath) return;
    // The session keeps the path relative to the app's study folder, but the file endpoint can return an absolute one.
    const full = attemptPath.startsWith("/") || !studyDir ? attemptPath : `${studyDir.replace(/\/$/, "")}/${attemptPath}`;
    const copied = navigator.clipboard?.writeText(full);
    if (!copied) {
      toast.error("This browser cannot copy here");
      return;
    }
    copied.then(
      () => toast.success("Path copied"),
      () => toast.error("The path could not be copied"),
    );
  };

  const pauseCover = needsRetry ? (
    <PauseCover
      tone="bad"
      title="Paused by an error"
      body={`${agent.error ?? ERROR_PAUSE_TEXT} The clock is stopped.`}
      action="Retry"
      connected={connected}
      onAction={actions.resume}
    />
  ) : paused ? (
    <PauseCover tone="warn" session={session} offsetMs={state.clockOffsetMs} action="Resume" connected={connected} onAction={actions.resume} />
  ) : null;

  return (
    <div className="room-canvas flex h-full min-h-0 flex-col overflow-clip">
      <RoomHeader
        session={session}
        offsetMs={state.clockOffsetMs}
        connected={connected}
        frozen={ended}
        problemOpen={problemOpen}
        onProblem={toggleProblem}
        onLeave={() => (leaveNeedsConfirm ? setConfirm("leave") : navigate("/"))}
        onEnd={() => setConfirm("end")}
        onEndNow={actions.end}
        onDiscard={() => setConfirm("discard")}
        onCopyPath={attemptPath ? copyAttemptPath : undefined}
        onPause={actions.pause}
        onResume={actions.resume}
        onSelectPhase={selectPhase}
      />

      <ConnectionBanner status={state.connection} onRetry={actions.reconnect} />
      {ended ? <EndedBanner connected={connected} onStart={actions.retryDebrief} /> : null}
      <MessageBanners state={state} actions={actions} />

      <div className="flex shrink-0 justify-center border-b border-border px-3 py-1.5 md:hidden">
        <Segmented
          label="Room view"
          size="sm"
          value={phoneView}
          onChange={setPhoneView}
          options={[
            { value: "work", label: lld ? "Code and board" : "Board" },
            { value: "chat", label: `${speaker} chat` },
          ]}
        />
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col overflow-clip md:flex-row">
        <main
          className={cn("flex min-h-0 min-w-0 flex-1 flex-col overflow-clip", workHidden && "pane-hidden absolute inset-0")}
          tabIndex={-1}
          inert={pauseCover !== null || workHidden}
          aria-hidden={pauseCover !== null || workHidden}
        >
          <div className="room-toolbar flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-1.5 md:pl-5 xl:h-[46px] xl:flex-nowrap xl:py-0">
            <StepPrompt session={session} offsetMs={state.clockOffsetMs} onMove={selectPhase} />
            <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-x-3 gap-y-1.5 xl:shrink-0 xl:flex-nowrap">
              {lld ? <WorkTabs tab={tab} onChange={setTab} errorCount={errorCount} /> : null}
              {boardShown ? (
                <BoardViews
                  view={boardView}
                  canShowStep={frameStep !== null}
                  stepLabel={phaseLabel}
                  graphOpen={graphOpen}
                  warningCount={warningCount}
                  onStep={() => {
                    setBoardView("step");
                    ctl.boardRef.current?.showStep(frameStep);
                  }}
                  onWhole={() => {
                    setBoardView("board");
                    ctl.boardRef.current?.showStep(null);
                  }}
                  onGraph={() => setGraphOpen((open) => !open)}
                />
              ) : null}
              {lld && tab === "code" ? (
                <Button
                  variant="default"
                  size="sm"
                  className="min-w-20 max-md:h-10"
                  onClick={() => {
                    if (!state.code?.running) actions.runCode();
                  }}
                  disabled={!connected || ended || !state.code}
                  aria-disabled={state.code?.running || undefined}
                  title="Compile and run"
                >
                  {state.code?.running ? (
                    <>
                      <SpinnerIcon size={14} />
                      Running…
                    </>
                  ) : (
                    <>
                      <PlayIcon size={14} />
                      Run
                    </>
                  )}
                </Button>
              ) : null}
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 overflow-clip">
            {problemOpen ? <ProblemPane session={session} onClose={() => setProblemOpen(false)} /> : null}
            <div className="relative min-h-0 min-w-0 flex-1 overflow-clip bg-background">
              <Pane active={!lld || tab === "diagram"} id="pane-diagram" labelledBy={lld ? "tab-diagram" : undefined}>
                {state.board ? (
                  <Board
                    ref={ctl.boardRef}
                    sessionId={session.id}
                    initialElements={state.board.elements}
                    initialVersion={state.board.version}
                    track={session.track}
                    theme={theme}
                    readOnly={ended}
                    pins={session.pins}
                    initialStep={frameStep}
                    onSceneChange={actions.onBoardChange}
                  />
                ) : (
                  <LoadFailed what="board" onReload={ctl.reload} />
                )}
              </Pane>

              {lld ? (
                <Pane active={tab === "code"} id="pane-code" labelledBy="tab-code" column>
                  {state.code ? (
                    <>
                      <div className="relative min-h-0 flex-1">
                        <div className="absolute inset-0 [&>*]:h-full [&>*]:w-full">
                          <CodeEditor
                            value={state.code.content}
                            version={state.code.version}
                            diagnostics={state.code.diagnostics}
                            theme={theme}
                            readOnly={ended}
                            onChange={actions.editCode}
                            revealLine={reveal}
                          />
                        </div>
                      </div>
                      <div className="room-console flex max-h-56 shrink-0 flex-col overflow-clip max-md:max-h-28">
                        <Console
                          lastRun={state.code.lastRun}
                          running={state.code.running}
                          onRun={actions.runCode}
                          onJumpTo={jumpTo}
                          disabled={!connected || ended}
                          showRun={false}
                          path={attemptPath}
                          onCopyPath={copyAttemptPath}
                        />
                      </div>
                    </>
                  ) : (
                    <LoadFailed what="code file" onReload={ctl.reload} />
                  )}
                </Pane>
              ) : null}

              {/* It floats over the work area: shrinking the board below about 500 px tall flips Excalidraw into its phone layout. */}
              {graphOpen ? <GraphPanel graph={state.graph} actions={actions} onClose={() => setGraphOpen(false)} /> : null}
            </div>
          </div>
        </main>

        <ChatResizeHandle width={chatWidth} onChange={setChatWidth} />
        <aside
          style={{ "--chat-w": `${chatWidth}px` } as CSSProperties}
          className={cn(
            "room-side flex min-h-0 shrink-0 flex-col overflow-clip max-md:w-full md:w-(--chat-w)",
            phoneView === "chat" ? "max-md:flex-1" : "max-md:h-64 max-md:flex-none",
          )}
          inert={pauseCover !== null}
          aria-hidden={pauseCover !== null}
        >
          {guided ? <StepVerdictNote stepLabel={phaseLabel} verdict={verdict} className="shrink-0" /> : null}
          <div className="min-h-0 flex-1">
            <ChatPanel
              heading={speaker}
              speaker={speaker}
              hideHeading
              nudges={nudges}
              items={ctl.chat.interview}
              agent={agent}
              showTimes
              disabled={chatLocked}
              inputLabel={`Message to the ${speaker.toLowerCase()}`}
              placeholder={
                ended
                  ? "The round is over."
                  : needsRetry
                    ? "Retry to continue the round."
                    : chatLocked
                      ? "Resume to continue the round."
                      : guided
                        ? "Reply to the guide"
                        : "Reply to the interviewer"
              }
              empty={guided ? "The guide starts with the first step in a moment." : "The interviewer opens the conversation in a moment."}
              onSend={(text) => actions.sendChat("interview", text)}
              onDraft={actions.composing}
              onAnchor={handleAnchor}
              topSlot={!lld ? <StepChecklist step={session.steps[session.phase]} /> : null}
              afterOpening={lld && currentPhase ? <StepNeeds label={currentPhase.label} goal={currentPhase.goal} step={session.steps[session.phase]} /> : null}
              tools={
                guided ? (
                  <>
                    <Button
                      size="sm"
                      className={GUIDED_ACTION}
                      onClick={nextStep ? () => actions.setPhase(nextStep.id) : actions.guidedFeedback}
                      disabled={agent.state === "thinking" || chatLocked || !connected}
                    >
                      <CheckIcon size={13} />
                      {nextStep ? "Move on" : "Check this step"}
                    </Button>
                    <Button size="sm" className={GUIDED_ACTION} onClick={actions.guidedHint} disabled={agent.state === "thinking" || chatLocked || !connected}>
                      Hint
                    </Button>
                    <Button size="sm" className={GUIDED_ACTION} onClick={actions.guidedStuck} disabled={agent.state === "thinking" || chatLocked || !connected}>
                      I&apos;m stuck
                    </Button>
                    {session.hints.length > 0 ? (
                      <span className="ml-auto text-meta text-muted-foreground">
                        {session.hints.length} {session.hints.length === 1 ? "hint" : "hints"} used
                      </span>
                    ) : null}
                  </>
                ) : null
              }
            />
          </div>
        </aside>

        {pauseCover}
      </div>

      {confirm === "end" ? (
        <ConfirmModal
          title="End the interview now?"
          confirmLabel="End interview"
          cancelLabel="Keep going"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            actions.end();
          }}
        >
          <p>This ends the round and runs the scored debrief. You cannot return to the round after this.</p>
        </ConfirmModal>
      ) : null}
      {confirm === "discard" ? (
        <ConfirmModal
          title="Discard this round?"
          confirmLabel="Discard round"
          cancelLabel="Keep the round"
          danger
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            actions.discard();
          }}
        >
          <DiscardNote track={session.track} />
        </ConfirmModal>
      ) : null}
      {confirm === "leave" ? (
        <ConfirmModal
          title="Leave the room?"
          confirmLabel="Leave"
          cancelLabel="Stay"
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            navigate("/");
          }}
        >
          <p>The round pauses about a minute after you leave. Open it from the history list and press Resume to carry on.</p>
        </ConfirmModal>
      ) : null}
    </div>
  );
}

/**
 * The top bar and the step line under it. They and the step prompt are the only parts that follow the time, so the
 * clock ticking every quarter second re-renders them and nothing else on the page.
 */
function RoomHeader({
  session,
  offsetMs,
  connected,
  frozen,
  problemOpen,
  onProblem,
  onLeave,
  onEnd,
  onEndNow,
  onDiscard,
  onCopyPath,
  onPause,
  onResume,
  onSelectPhase,
}: {
  session: PublicSession;
  offsetMs: number;
  connected: boolean;
  /** The round is over: nothing in the header can change it any more. */
  frozen: boolean;
  problemOpen: boolean;
  onProblem: () => void;
  onLeave: () => void;
  onEnd: () => void;
  onEndNow: () => void;
  onDiscard: () => void;
  onCopyPath?: () => void;
  onPause: () => void;
  onResume: () => void;
  onSelectPhase: (phase: string) => void;
}) {
  const roundMs = useRoundMs(session, offsetMs);
  const paused = session.status === "paused";
  const guided = session.mode === "guided";
  const timed = isTimedRound(session);
  const phone = useMediaQuery("(width < 48rem)");
  const spent = phaseSpentMs(session.phaseHistory, session.phasePlan[0]?.id, session.phase, roundMs);
  const passed = guided
    ? new Set(
        Object.entries(session.stepVerdicts ?? {})
          .filter(([, v]) => v.verdict === "pass")
          .map(([id]) => id),
      )
    : undefined;
  const [soundOn, toggleSound] = useStepSound();
  const announcement = useStepCue(session, roundMs, soundOn);
  const soundName = soundOn ? "Step sound on" : "Step sound off";

  const menu: MenuItem[] = [];
  // A phone has no room for these in the bar.
  if (phone) {
    menu.push({ label: paused ? "Resume" : "Pause", icon: paused ? <PlayIcon size={14} /> : <PauseIcon size={14} />, disabled: !connected, onSelect: paused ? onResume : onPause });
    menu.push({ label: problemOpen ? "Hide the problem" : "Problem", icon: <BookIcon size={14} />, onSelect: onProblem });
    if (timed)
      menu.push({ label: soundOn ? "Turn step sound off" : "Turn step sound on", icon: soundOn ? <VolumeXIcon size={14} /> : <VolumeIcon size={14} />, onSelect: toggleSound });
  }
  if (onCopyPath) menu.push({ label: "Copy path", icon: <CopyIcon size={14} />, onSelect: onCopyPath });
  menu.push({ label: "Discard round", icon: <TrashIcon size={14} />, danger: true, disabled: !connected, onSelect: onDiscard });

  return (
    <>
      <header className="room-header flex h-[52px] shrink-0 items-center gap-1.5 px-2 md:px-3.5">
        <Tooltip content="Back to Today">
          <Link
            href="/"
            aria-label="Back to Today"
            onClick={(event) => {
              event.preventDefault();
              onLeave();
            }}
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground max-md:size-10"
          >
            <ArrowLeftIcon size={16} />
          </Link>
        </Tooltip>
        <h1 className="min-w-0 truncate text-body font-bold md:max-w-[28ch]" title={session.title}>
          {session.title}
        </h1>
        <span className="ml-1 shrink-0 text-ui text-muted-foreground max-lg:hidden" title={TRACK_TITLE[session.track]}>
          {MODE_LABEL[session.mode]}
        </span>
        <span className="min-w-0 flex-1" />
        <TimeButton session={session} roundMs={roundMs} spent={spent} passed={passed} frozen={frozen} onSelect={onSelectPhase} />
        <span className="min-w-0 flex-1" />
        <Timer timed={timed} roundMs={roundMs} durationMs={session.clock.durationMs} className="mr-2 max-lg:sr-only" />
        {passed ? (
          <span className="mr-2 whitespace-nowrap text-ui tabular-nums text-muted-foreground max-lg:sr-only" aria-live="polite">
            {passed.size} of {session.phasePlan.length} passed
          </span>
        ) : null}
        <Button variant="ghost" size="sm" className={cn("max-md:hidden", problemOpen && "bg-muted text-foreground")} aria-pressed={problemOpen} onClick={onProblem}>
          <BookIcon size={16} />
          <span className="max-lg:sr-only">Problem</span>
        </Button>
        {timed ? (
          <Tooltip content={soundName}>
            <Button variant="ghost" size="icon-sm" className="max-md:hidden" aria-label={soundName} aria-pressed={soundOn} onClick={toggleSound}>
              {soundOn ? <VolumeIcon size={16} /> : <VolumeXIcon size={16} />}
            </Button>
          </Tooltip>
        ) : null}
        <Tooltip content={paused ? "Resume the round" : "Pause the clock"}>
          <Button size="sm" className="ml-1 max-md:hidden" onClick={paused ? onResume : onPause} disabled={!connected || frozen}>
            {paused ? <PlayIcon size={14} /> : <PauseIcon size={14} />}
            {paused ? "Resume" : "Pause"}
          </Button>
        </Tooltip>
        <EndInterviewButton onConfirm={onEnd} onHoldEnd={onEndNow} disabled={frozen} />
        <OverflowMenu label="More round actions" disabled={frozen} items={menu} />
      </header>
      <StepLine plan={session.phasePlan} currentPhase={session.phase} spent={spent} roundMs={roundMs} timed={timed} />
      <span className="sr-only" role="status">
        {announcement}
      </span>
    </>
  );
}

/** Plays the end-of-step sound and words the same news for a screen reader, once for each step. */
function useStepCue(session: PublicSession, roundMs: number, soundOn: boolean): string {
  const state = useRef(NO_CUE);
  const [said, setSaid] = useState("");
  const timed = isTimedRound(session);

  useEffect(() => (timed ? armChime() : undefined), [timed]);

  const running = session.status === "live";
  const announce = useEffectEvent(() => {
    const pace = timed ? stepPace(session.phasePlan, session.phase, roundMs) : null;
    const result = observeStep(state.current, { step: session.phase, pace, running });
    state.current = result.state;
    if (result.cue) {
      if (soundOn) playChime();
      const label = session.phasePlan.find((p) => p.id === session.phase)?.label ?? session.phase;
      setSaid(`The planned time for ${label} is used. ${pace?.next?.label} is next.`);
    } else if (running && !result.state.over) {
      setSaid("");
    }
  });
  useEffect(() => announce(), [roundMs, session.phase, running]);

  return said;
}

/** The time of the step the person is in, and the way to every other step. */
function TimeButton({
  session,
  roundMs,
  spent,
  passed,
  frozen,
  onSelect,
}: {
  session: PublicSession;
  roundMs: number;
  spent: Record<string, number>;
  passed?: ReadonlySet<string>;
  frozen: boolean;
  onSelect: (phase: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const timed = isTimedRound(session);
  const pace = timed ? stepPace(session.phasePlan, session.phase, roundMs) : null;
  const over = pace !== null && pace.overMs > 0 && pace.next !== null && !frozen;
  const label = session.phasePlan.find((p) => p.id === session.phase)?.label ?? session.phase;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="flex h-9 shrink-0 items-center gap-2.5 rounded-lg px-3 transition-colors hover:bg-muted aria-expanded:bg-muted max-md:h-10 max-md:px-2">
          <span className={cn("text-[22px] font-bold leading-none tracking-tight tabular-nums", over && "text-warning")}>
            {!timed ? shortClock(roundMs) : over ? `+${shortClock(pace.overMs)}` : shortClock(pace?.leftMs ?? 0)}
          </span>
          <span className="sr-only">{!timed ? " elapsed, " : over ? " over the planned time, " : " left in this step, "}</span>
          <span className="max-w-[18ch] truncate text-ui text-muted-foreground max-md:sr-only">{label}</span>
          <span className="sr-only">. Show all steps</span>
          <ChevronDownIcon size={14} className="-ml-1 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[300px] max-w-[calc(100vw-1rem)] rounded-xl p-1.5"
        aria-label="Steps"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).querySelector<HTMLElement>('[aria-current="step"]')?.focus();
        }}
      >
        <StepList
          plan={session.phasePlan}
          track={session.track}
          currentPhase={session.phase}
          spent={spent}
          roundMs={roundMs}
          timed={timed}
          passed={passed}
          disabled={frozen}
          onSelect={(phase) => {
            setOpen(false);
            onSelect(phase);
          }}
        />
        <p className="border-t border-border px-2.5 pb-1 pt-2 text-meta text-muted-foreground lg:hidden">
          {passed
            ? `${passed.size} of ${session.phasePlan.length} passed`
            : timed
              ? `${shortClock(Math.max(0, session.clock.durationMs - roundMs))} left in the round`
              : `${shortClock(roundMs)} elapsed`}
        </p>
      </PopoverContent>
    </Popover>
  );
}

/**
 * What the current step must produce, and the way on to the next one. The app never moves him, so the button is there
 * for the whole step and only stands out once the step's time is used.
 */
function StepPrompt({ session, offsetMs, onMove }: { session: PublicSession; offsetMs: number; onMove: (phase: string) => void }) {
  const roundMs = useRoundMs(session, offsetMs);
  const ended = session.status === "ended";
  const pace = isTimedRound(session) && !ended ? stepPace(session.phasePlan, session.phase, roundMs) : null;
  const goal = phasesFor(session.track).find((p) => p.id === session.phase)?.goal;
  const at = session.phasePlan.findIndex((p) => p.id === session.phase);
  const next = ended || at < 0 ? undefined : session.phasePlan[at + 1];
  const over = pace?.next && pace.overMs > 0 ? pace : null;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 max-xl:basis-full">
      {over && next ? (
        <p className="min-w-0 flex-1 text-ui text-muted-foreground xl:truncate">
          Finish your thought first.{over.nextLeftMs >= 60_000 ? ` ${next.label} now has ${shortClock(over.nextLeftMs)}` : null}
        </p>
      ) : (
        <p className="min-w-0 flex-1 truncate text-ui text-muted-foreground" title={goal}>
          {goal}
        </p>
      )}
      {next ? (
        <Button variant={over ? "default" : "ghost"} size="sm" className="shrink-0 max-md:h-10" onClick={() => onMove(next.id)}>
          {over ? "Go to" : "Next:"} {next.label}
        </Button>
      ) : null}
    </div>
  );
}

/** What the interviewer opened with and what this step asks, from what the page already holds. */
function ProblemPane({ session, onClose }: { session: PublicSession; onClose: () => void }) {
  const opening = session.transcript.find((e) => e.channel === "interview" && e.role === "interviewer" && !e.hidden);
  const phase = phasesFor(session.track).find((p) => p.id === session.phase);
  return (
    <aside
      aria-label="Problem"
      className="w-[330px] shrink-0 overflow-y-auto border-r border-border bg-background p-5 max-md:absolute max-md:inset-0 max-md:z-40 max-md:w-full max-md:border-r-0"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lead font-bold">{session.title}</h2>
        <Button variant="ghost" size="icon-sm" className="-mr-2 -mt-1 max-md:size-10" aria-label="Close the problem" onClick={onClose}>
          <CrossIcon size={16} />
        </Button>
      </div>
      {opening ? <Markdown text={stripBlockMarkers(opening.text)} className="mt-2 text-ui" /> : null}
      {phase ? (
        <>
          <h3 className="mt-6 text-ui font-bold">{phase.label}</h3>
          <p className="mt-1 text-ui text-muted-foreground">{phase.goal}</p>
        </>
      ) : null}
    </aside>
  );
}

/** The board's views as one switch: this step's frame, the whole board, and the board as the interviewer reads it. */
function BoardViews({
  view,
  canShowStep,
  stepLabel,
  graphOpen,
  warningCount,
  onStep,
  onWhole,
  onGraph,
}: {
  view: "step" | "board";
  canShowStep: boolean;
  stepLabel: string;
  graphOpen: boolean;
  warningCount: number;
  onStep: () => void;
  onWhole: () => void;
  onGraph: () => void;
}) {
  return (
    <div role="group" aria-label="Board view" className="seg flex h-8 items-center max-md:h-10">
      <Tooltip content={`Bring the ${stepLabel} frame into view`}>
        <button
          type="button"
          className="seg__item"
          data-active={(view === "step" && !graphOpen) || undefined}
          aria-pressed={view === "step" && !graphOpen}
          disabled={!canShowStep}
          onClick={onStep}
        >
          This step
        </button>
      </Tooltip>
      <Tooltip content="Zoom out to every step's frame">
        <button type="button" className="seg__item" data-active={(view === "board" && !graphOpen) || undefined} aria-pressed={view === "board" && !graphOpen} onClick={onWhole}>
          Whole board
        </button>
      </Tooltip>
      <Tooltip
        content={
          <>
            {graphOpen ? "Hide" : "Show"} the board as the interviewer reads it.
            {warningCount > 0 ? ` ${warningCount} ${warningCount === 1 ? "problem" : "problems"} in how the board reads.` : null}
          </>
        }
      >
        <button type="button" className="seg__item" data-active={graphOpen || undefined} aria-pressed={graphOpen} onClick={onGraph}>
          Interviewer&apos;s view
          {warningCount > 0 ? `, ${warningCount} ${warningCount === 1 ? "note" : "notes"}` : null}
        </button>
      </Tooltip>
    </div>
  );
}

/**
 * A pause covers the work as well as stopping the clock, so a timed round stays honest, and the one way
 * forward is a single large button. The top bar stays live, so Resume is there as well.
 */
function PauseCover({
  tone,
  title,
  body,
  session,
  offsetMs,
  action,
  connected,
  onAction,
}: {
  tone: "warn" | "bad";
  title?: string;
  body?: string;
  session?: PublicSession;
  offsetMs?: number;
  action: string;
  connected: boolean;
  onAction: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const focused = useRef(false);
  useEffect(() => {
    // Focus inside the hidden work area is lost when it turns inert, so it moves to the only control left.
    // The button is disabled until the socket is up, so the move waits for the connection.
    if (focused.current || !connected) return;
    if (document.activeElement?.closest("[role=dialog], [role=alertdialog]")) return;
    focused.current = true;
    button.current?.focus();
  }, [connected]);
  return (
    // The board under the cover is inert and still while paused, so the blur costs nothing while he works.
    <div className="pause-cover absolute inset-0 z-50 flex items-center justify-center p-6 animate-in fade-in-0 animation-duration-300">
      <div role={tone === "bad" ? "alert" : "status"} className="flex w-full max-w-md flex-col items-center gap-3 text-center">
        {tone === "bad" ? (
          <>
            <h2 className="text-title font-bold text-destructive">{title}</h2>
            <p className="text-body text-muted-foreground">{body}</p>
          </>
        ) : (
          <h2 className="text-title font-bold">Paused</h2>
        )}
        <Button ref={button} id="pause-action" variant="default" size="lg" className="mt-2 min-w-40" onClick={onAction} disabled={!connected}>
          {tone === "bad" ? null : <PlayIcon size={18} />}
          {action}
        </Button>
        {tone === "warn" && session ? <PausedAt session={session} offsetMs={offsetMs ?? 0} /> : null}
        {!connected ? <p className="text-ui text-muted-foreground">Waiting for the connection to come back.</p> : null}
      </div>
    </div>
  );
}

/** Says when the clock stopped, from the same round time as the timer; it is still while paused, so nothing ticks here. */
function PausedAt({ session, offsetMs }: { session: PublicSession; offsetMs: number }) {
  const roundMs = useRoundMs(session, offsetMs);
  const away = session.pauseReason === "away" || session.pauseReason === "restart";
  return (
    <p className="text-ui text-muted-foreground">
      {away ? `${pauseText(session.pauseReason)} ` : null}You paused <span className="font-mono tabular-nums">{formatClock(roundMs)}</span> into the round. The clock is stopped.
    </p>
  );
}

/**
 * Both work panes stay mounted: Excalidraw and Monaco lose their state and take seconds to start,
 * so the hidden one is only made invisible and inert.
 */
function Pane({ active, id, labelledBy, column, children }: { active: boolean; id: string; labelledBy?: string; column?: boolean; children: ReactNode }) {
  return (
    <div
      id={id}
      role={labelledBy ? "tabpanel" : undefined}
      aria-labelledby={labelledBy}
      inert={!active}
      aria-hidden={!active}
      className={cn("absolute inset-0", column ? "flex flex-col" : "[&>*]:h-full [&>*]:w-full", !active && "pane-hidden")}
    >
      {children}
    </div>
  );
}

function WorkTabs({ tab, onChange, errorCount }: { tab: Tab; onChange: (tab: Tab) => void; errorCount: number }) {
  const tabs: { id: Tab; label: string }[] = [
    { id: "code", label: "Code" },
    { id: "diagram", label: "Class diagram" },
  ];
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next: Tab = event.key === "ArrowRight" || event.key === "End" ? "diagram" : "code";
    onChange(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  return (
    <div role="tablist" aria-label="Work area" onKeyDown={onKeyDown} className="seg flex h-8 items-center max-md:h-10">
      {tabs.map((item) => (
        <button
          key={item.id}
          id={`tab-${item.id}`}
          type="button"
          role="tab"
          aria-selected={tab === item.id}
          aria-controls={`pane-${item.id}`}
          tabIndex={tab === item.id ? 0 : -1}
          onClick={() => onChange(item.id)}
          title={item.id === "code" ? "Edits in your editor appear here. Ctrl+Shift+M lets Tab leave the editor." : undefined}
          className="seg__item flex items-center gap-2"
          data-active={tab === item.id || undefined}
        >
          {item.label}
          {item.id === "code" && errorCount > 0 ? <span className="text-destructive">{errorCount === 1 ? "1 error" : `${errorCount} errors`}</span> : null}
        </button>
      ))}
    </div>
  );
}

function EndedBanner({ connected, onStart }: { connected: boolean; onStart: () => void }) {
  // The debrief normally starts within seconds. If it has not, offer the same retry a failed debrief gets.
  const waitedLong = useDelayed(true, 20_000);
  return (
    <Banner
      tone="info"
      className="border-b border-border bg-background text-muted-foreground"
      actions={
        waitedLong ? (
          <Button size="sm" variant="default" onClick={onStart} disabled={!connected}>
            Start the debrief
          </Button>
        ) : null
      }
    >
      <InfoIcon size={16} />
      <span>The round is over. The debrief starts next.</span>
    </Banner>
  );
}

function LoadFailed({ what, onReload }: { what: string; onReload: () => void }) {
  // The pane stretches its direct child to full size, so the wrapper stops the empty state from filling the pane.
  return (
    <div className="flex h-full items-center justify-center p-8">
      <EmptyState className="w-full max-w-sm" icon={<WarnIcon size={18} />} title={`The ${what} could not be loaded.`} action={<Button onClick={onReload}>Try again</Button>} />
    </div>
  );
}
