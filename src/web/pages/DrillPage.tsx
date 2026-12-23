import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  CONVERSATION_MOVED,
  DRILL_IN_PROGRESS,
  DRILL_INFO,
  OUTCOME_LABEL,
  READY_TO_CLOSE,
  type DrillOpen,
  type DrillOutcome,
  type DrillPrompt,
  type DrillResult,
  type DrillTarget,
  type DrillTurn,
  type DrillTurnResponse,
} from "../../shared/drills";
import { BAR_SCORE } from "../../shared/progress";
import { ApiError, api } from "../backend";
import { ConfirmModal } from "../components/ConfirmModal";
import { Markdown } from "../components/Markdown";
import { SkillMeter } from "../components/SkillMeter";
import { ArrowLeftIcon, CheckIcon, TrendIcon, WarnIcon } from "../components/icons";
import { InfoTip, TRACK_TITLE_SHORT } from "../components/study";
import { Alert, Button, Card, Disclosure, SectionTitle, Skeleton, Spinner, Textarea, cn } from "../components/ui";
import { parseDay, shortDay } from "../lib/dates";
import { testHooksEnabled } from "../session/testHooks";
import { countdownText, useCountdown } from "../lib/useCountdown";
import { clockStart, earlyNote } from "../lib/drillStart";
import { Link, drillPath, guardNavigation } from "../router";
import { HOW_A_GAP_CLOSES, Pips } from "./Gym";
import type { PageContext } from "./context";

const MAX_ANSWER = 8000;
const FOLLOW_UPS = "One or two follow-up questions come before the result.";

export interface Conversation {
  attemptId: string;
  turns: DrillTurn[];
  asked: number;
  of: number;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof ApiError && error.message ? error.message : fallback;
}

const asConversation = (open: DrillOpen): Conversation => ({ attemptId: open.attemptId, turns: open.turns, asked: open.asked, of: open.of });

/** When a resumed conversation began, never later than now. */
function openedAtMs(open: DrillOpen): number {
  const at = Date.parse(open.openedAt);
  return Number.isFinite(at) ? Math.min(at, Date.now()) : Date.now();
}

/** A failure that says the conversation on screen is not the one the server holds. */
const conversationGone = (failure: unknown) => failure instanceof ApiError && (failure.status === 404 || (failure.status === 409 && failure.message === CONVERSATION_MOVED));
const answerInProgress = (failure: unknown) => failure instanceof ApiError && failure.status === 409 && failure.message === DRILL_IN_PROGRESS;

/**
 * One drill, full screen like a round: a short start page, then the task on the left and the answer on the right, with a
 * soft timer that shows overtime and never blocks. Submitting swaps the screen for the result. The caller keys the page by its target, so a
 * page never outlives the drill it was opened for.
 */
export function DrillPage({ target }: { ctx: PageContext; target: DrillTarget }) {
  const [prompt, setPrompt] = useState<DrillPrompt | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [result, setResult] = useState<DrillResult | null>(null);
  const [answer, setAnswer] = useState("");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  // The answer that was graded. While revising, the box starts with it, and only a change counts as an unsent revision.
  const [graded, setGraded] = useState("");
  const [revising, setRevising] = useState(false);
  // A dialogue drill keeps its conversation here from the first question on. A reload reads it back from the prompt.
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [replyText, setReplyText] = useState("");
  const [restarting, setRestarting] = useState(false);
  const [started, setStarted] = useState(false);
  // Each call sends only the time since the previous one, so the server's sum over the calls is the real time.
  const segmentStart = useRef<number | null>(null);
  // False once the page is gone, so a response that lands late writes nothing.
  const live = useRef(true);
  const typed = answer.trim().length > 0;
  const dialogue = DRILL_INFO[target.drill].dialogue === true;

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  // Shows what the server holds for this drill: the prompt, and the open conversation when there is one.
  const loadPrompt = (onFail: (failure: unknown) => void, notice: string | null = null) => {
    api.gymPrompt(target).then(
      (p) => {
        if (!live.current) return;
        setPrompt(p);
        setConversation(p.open ? asConversation(p.open) : null);
        setReplyText("");
        setSubmitError(notice);
        setBusy(false);
        setRestarting(false);
        // A resumed conversation runs from when it opened; a new answer waits for its first change.
        if (p.open) {
          segmentStart.current = Date.now();
          setStarted(true);
        }
        setStartedAt((held) => (p.open ? openedAtMs(p.open) : held));
        document.title = `${p.title} · Sparmate`;
      },
      (failure: unknown) => {
        if (live.current) onFail(failure);
      },
    );
  };
  const reloadFailed = (failure: unknown) => {
    setSubmitError(messageOf(failure, "The drill could not be loaded."));
    setBusy(false);
  };

  useEffect(() => {
    loadPrompt((failure) => setLoadError(messageOf(failure, "The drill could not be loaded.")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.drill, target.problemId, target.drillId]);

  // Leaving with an unsent answer or an edited, unsent revision asks first. The result screen and an empty box leave freely.
  const pending = useRef<(() => void) | null>(null);
  const guarded = result === null ? (conversation ? replyText.trim().length > 0 : typed) : revising && answer.trim() !== graded.trim() && typed;
  useEffect(() => {
    if (!guarded) return;
    guardNavigation((to, proceed) => {
      setLeaving(to);
      pending.current = proceed;
    });
    return () => guardNavigation(null);
  }, [guarded]);

  // A new answer starts with an empty box, so its clock waits for the first change again.
  const clearClock = () => {
    segmentStart.current = null;
    setStartedAt(null);
  };

  const onAnswer = (text: string) => {
    setAnswer(text);
    const now = Date.now();
    segmentStart.current = clockStart(segmentStart.current, text, now);
    setStartedAt((held) => clockStart(held, text, now));
  };

  const sinceLastCall = () => {
    const from = segmentStart.current ?? startedAt;
    return from === null ? undefined : Math.min(7200, Math.max(0, Math.round((Date.now() - from) / 1000)));
  };

  // What the server answers to a submit or a reply: the next question, or the result that ends the drill.
  const take = (response: DrillTurnResponse, sent: string, previous: DrillTurn[]) => {
    segmentStart.current = Date.now();
    if (response.kind === "question") {
      setConversation({
        attemptId: response.attemptId,
        turns: [...previous, { role: "candidate", text: sent }, { role: "grader", text: response.question }],
        asked: response.asked,
        of: response.of,
      });
      setReplyText("");
    } else {
      setResult(response);
      setGraded(sent);
      setConversation(null);
    }
    setRevising(false);
    setBusy(false);
  };

  const submit = () => {
    if (!typed || busy) return;
    setBusy(true);
    setSubmitError(null);
    const elapsed = sinceLastCall();
    const sent = answer;
    if (revising && result) {
      api.gymRevise(result.attemptId, sent, elapsed).then(
        (r) => {
          if (live.current) take({ ...r, kind: "result" }, sent, []);
        },
        (failure: unknown) => {
          if (!live.current) return;
          setSubmitError(messageOf(failure, "The revision could not be graded. Try again."));
          setBusy(false);
        },
      );
      return;
    }
    api.gymSubmit(target, sent, elapsed, prompt?.variant?.id ?? null, prompt?.topic).then(
      (r) => {
        if (live.current) take(r, sent, []);
      },
      (failure: unknown) => {
        if (!live.current) return;
        // Another tab opened the conversation first: show it and carry on there.
        if (answerInProgress(failure)) return loadPrompt(reloadFailed);
        setSubmitError(messageOf(failure, "The answer could not be graded. Try again."));
        setBusy(false);
      },
    );
  };

  const sendReply = () => {
    if (!conversation || replyText.trim().length === 0 || busy) return;
    setBusy(true);
    setSubmitError(null);
    const sent = replyText;
    api.gymReply(conversation.attemptId, conversation.asked, sent, sinceLastCall()).then(
      (r) => {
        if (live.current) take(r, sent, conversation.turns);
      },
      (failure: unknown) => {
        if (!live.current) return;
        // The conversation ended or moved on elsewhere: show what the server holds instead of a dead end.
        if (conversationGone(failure)) {
          clearClock();
          return loadPrompt(reloadFailed, "That conversation changed in another window. This is how it stands now.");
        }
        setSubmitError(messageOf(failure, "The reply could not be sent. Try again."));
        setBusy(false);
      },
    );
  };

  const startOver = () => {
    if (!conversation) return;
    setRestarting(false);
    setBusy(true);
    api.gymAbandon(conversation.attemptId).then(
      () => {
        if (!live.current) return;
        clearClock();
        setConversation(null);
        setReplyText("");
        setAnswer("");
        setSubmitError(null);
        setBusy(false);
      },
      (failure: unknown) => {
        if (!live.current) return;
        if (failure instanceof ApiError && failure.status === 404) {
          clearClock();
          return loadPrompt(reloadFailed, "That conversation was already ended.");
        }
        setSubmitError(messageOf(failure, "The conversation could not be ended. Try again."));
        setBusy(false);
      },
    );
  };

  const startRevision = () => {
    setSubmitError(null);
    // Reading the feedback is not revision time.
    const now = Date.now();
    segmentStart.current = now;
    setStartedAt(now);
    setRevising(true);
  };

  const working = prompt !== null && !loadError && (result ? revising : conversation !== null || started);
  // Each stage is a new page to the reader, so none starts at the scroll position the last one was left at.
  const stage = result ? (revising ? "revise" : "result") : working ? "work" : "start";
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [stage]);
  return (
    <div ref={scroller} className="flex h-full min-h-0 flex-col overflow-y-auto bg-background">
      <DrillHeader
        prompt={prompt}
        heading={working}
        clock={working && !result ? { startedAt } : null}
        actions={conversation && !result ? <StartOverButton disabled={busy} onClick={() => setRestarting(true)} /> : null}
      />
      <main tabIndex={-1} className="flex flex-1 flex-col">
        {loadError ? (
          <Column>
            <Alert
              tone="bad"
              role="alert"
              icon={<WarnIcon size={16} />}
              title="This drill is not available"
              actions={
                <Button asChild>
                  <Link href="/practice/drills">Back to Practice</Link>
                </Button>
              }
            >
              {loadError}
            </Alert>
          </Column>
        ) : !prompt ? (
          <Column>
            <div role="status" className="space-y-4">
              <span className="sr-only">Loading the drill…</span>
              <Skeleton className="h-10 w-2/3" />
              <Skeleton className="h-24" />
            </div>
          </Column>
        ) : result && revising ? (
          <WorkSplit left={<FeedbackView result={result} />}>
            <AnswerView
              answer={answer}
              onAnswer={onAnswer}
              hint={prompt.answerHint}
              busy={busy}
              error={submitError}
              onSubmit={submit}
              submitLabel="Submit revision"
              busyLabel="Grading…"
            />
          </WorkSplit>
        ) : result ? (
          <ResultView prompt={prompt} result={result} onRevise={startRevision} />
        ) : conversation ? (
          <WorkSplit left={<TaskPane prompt={prompt} />}>
            <ConversationView conversation={conversation} reply={replyText} onReply={setReplyText} busy={busy} error={submitError} onSend={sendReply} />
          </WorkSplit>
        ) : started ? (
          <WorkSplit left={<TaskPane prompt={prompt} takeFocus />}>
            <AnswerView
              answer={answer}
              onAnswer={onAnswer}
              hint={prompt.answerHint}
              note={dialogue ? FOLLOW_UPS : undefined}
              busy={busy}
              busyText={dialogue ? "The interviewer is reading your answer." : undefined}
              error={submitError}
              onSubmit={submit}
            />
          </WorkSplit>
        ) : (
          <StartView prompt={prompt} onStart={() => setStarted(true)} />
        )}
      </main>
      {leaving ? (
        <ConfirmModal
          title="Leave this drill?"
          confirmLabel="Leave the drill"
          cancelLabel="Keep working"
          danger
          onCancel={() => {
            pending.current = null;
            setLeaving(null);
          }}
          onConfirm={() => {
            const go = pending.current;
            pending.current = null;
            setLeaving(null);
            go?.();
          }}
        >
          <p>
            {conversation
              ? "Your reply has not been sent, and it will be lost. The conversation stays open until the end of the day."
              : result
                ? "Your revision has not been graded, and it will be lost."
                : "Your answer has not been graded, and it will be lost."}
          </p>
        </ConfirmModal>
      ) : null}
      {restarting ? (
        <ConfirmModal title="Start this drill over?" confirmLabel="Start over" cancelLabel="Keep going" danger onCancel={() => setRestarting(false)} onConfirm={startOver}>
          <p>The conversation so far is deleted and nothing is graded. Your schedule does not change.</p>
        </ConfirmModal>
      ) : null}
    </div>
  );
}

const SMALL_HEADING = "text-ui font-semibold text-muted-foreground";
const TASK_TEXT = "mt-2 text-[20px] font-semibold leading-[30px] tracking-tight";

/** The centred column of the pages that are read rather than worked in. */
function Column({ children }: { children: ReactNode }) {
  return <div className="reveal-children mx-auto w-full max-w-[712px] px-4 pb-20 pt-8 sm:px-8 sm:pt-14">{children}</div>;
}

export function DrillHeader({
  prompt,
  heading,
  clock,
  actions,
}: {
  prompt: DrillPrompt | null;
  /** True when no heading below names the drill, so the name here is the page heading. */
  heading: boolean;
  clock: { startedAt: number | null } | null;
  actions?: ReactNode;
}) {
  const Name = heading ? "h1" : "span";
  return (
    <header className="sticky top-0 z-20 flex h-[52px] shrink-0 items-center gap-2 border-b border-border bg-background px-2 sm:gap-3 sm:px-4">
      <Button asChild variant="ghost" size="icon" className="max-sm:size-10">
        <Link href="/practice/drills" aria-label="Back to drills">
          <ArrowLeftIcon size={16} />
        </Link>
      </Button>
      {prompt ? (
        <div className="flex min-w-0 items-baseline gap-3">
          <Name className="truncate text-body font-semibold">{prompt.title}</Name>
          <span className="hidden truncate text-ui text-muted-foreground md:inline">{prompt.problem.title}</span>
        </div>
      ) : null}
      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
        {prompt && clock ? <DrillTimer minutes={prompt.minutes} startedAt={clock.startedAt} /> : null}
        {actions}
      </div>
    </header>
  );
}

export function StartOverButton({ disabled, onClick }: { disabled?: boolean; onClick: () => void }) {
  return (
    <Button variant="ghost" size="sm" className="max-sm:h-10" disabled={disabled} onClick={onClick}>
      Start over
    </Button>
  );
}

function DrillTimer({ minutes, startedAt }: { minutes: number; startedAt: number | null }) {
  const { remainingMs, over } = useCountdown(startedAt, minutes * 60_000);
  const waiting = startedAt === null;
  return (
    <div
      role="timer"
      aria-live="off"
      aria-label={waiting ? `${countdownText(remainingMs)}, starts when you type` : over ? `Over by ${countdownText(remainingMs)}` : `Time left ${countdownText(remainingMs)}`}
      className={cn("flex items-baseline gap-2", over && "text-warning")}
    >
      <span className="text-[22px] font-semibold leading-7 tracking-tight tabular-nums">{countdownText(remainingMs)}</span>
      <span className={cn("hidden text-meta sm:inline", !over && "text-muted-foreground")}>{waiting ? "starts when you type" : over ? "over" : "left"}</span>
    </div>
  );
}

/** Two parts side by side on a wide screen, split by a hairline like the room, and stacked on a narrow one. */
export function WorkSplit({ left, children }: { left: ReactNode; children: ReactNode }) {
  return (
    <div className="reveal-children grid flex-1 grid-cols-[minmax(0,1fr)] content-start lg:grid-cols-2 lg:content-stretch">
      <div className="px-4 pb-8 pt-8 sm:px-8 lg:pb-16">
        <div className="mx-auto max-w-[560px] lg:mr-0">{left}</div>
      </div>
      <div className="border-t border-border px-4 pb-16 pt-8 sm:px-8 lg:border-l lg:border-t-0">
        <div className="mx-auto max-w-[560px] lg:ml-0">{children}</div>
      </div>
    </div>
  );
}

function StartView({ prompt, onStart }: { prompt: DrillPrompt; onStart: () => void }) {
  const info = DRILL_INFO[prompt.drill];
  return (
    <Column>
      <h1 className="text-display font-bold">{prompt.title}</h1>
      <p className="mt-2 text-lead text-muted-foreground">{info.about}</p>
      <p className="mt-3 text-ui text-muted-foreground">
        {prompt.minutes} min, {TRACK_TITLE_SHORT[prompt.problem.track].toLowerCase()}, on <b className="font-semibold text-foreground">{prompt.problem.title}</b>
        {prompt.variant ? ", with a changed constraint" : ""}
      </p>
      <section className="mt-10">
        <h2 className={SMALL_HEADING}>Your task</h2>
        <p className={TASK_TEXT}>{prompt.task}</p>
      </section>
      <div className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button size="lg" variant="default" className="px-8" onClick={onStart}>
          Start
        </Button>
        <p className="text-ui text-muted-foreground">The clock starts when you type.</p>
      </div>
      {info.dialogue ? <p className="mt-3 text-ui text-muted-foreground">{FOLLOW_UPS}</p> : null}
      {prompt.early ? <p className="mt-3 text-ui text-muted-foreground">{earlyNote(prompt.early.dueOn, prompt.early.today)}</p> : null}
    </Column>
  );
}

export function TaskPane({ prompt, takeFocus }: { prompt: DrillPrompt; takeFocus?: boolean }) {
  const task = useRef<HTMLElement>(null);
  // The start button leaves the page with focus on it. The task takes it, without opening a phone keyboard.
  useEffect(() => {
    if (takeFocus) task.current?.focus({ preventScroll: true });
  }, [takeFocus]);
  return (
    <div className="space-y-8">
      <section ref={task} tabIndex={-1} aria-label="Your task" className="outline-none">
        <h2 className={SMALL_HEADING}>Your task</h2>
        <p className={TASK_TEXT}>{prompt.task}</p>
        {prompt.variant ? <p className="mt-3 text-ui text-muted-foreground">Changed constraint</p> : null}
        {prompt.early ? <p className="mt-2 text-ui text-muted-foreground">{earlyNote(prompt.early.dueOn, prompt.early.today)}</p> : null}
      </section>
      {prompt.material.map((block) => (
        <section key={block.heading}>
          <h2 className={SMALL_HEADING}>{block.heading}</h2>
          <Markdown text={block.markdown} className="mt-2 text-body" />
        </section>
      ))}
    </div>
  );
}

function sendOnShortcut(event: KeyboardEvent, send: () => void) {
  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) send();
}

function Waiting({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-2 text-ui text-muted-foreground" role="status">
      <Spinner label="" />
      {text}
    </p>
  );
}

function AnswerView({
  answer,
  onAnswer,
  hint,
  note,
  busy,
  busyText = "The grader is reading your answer.",
  error,
  onSubmit,
  submitLabel = "Submit answer",
  busyLabel = "Grading…",
}: {
  answer: string;
  onAnswer: (text: string) => void;
  hint: string;
  /** A second quiet line, for what happens after the answer. */
  note?: string | undefined;
  busy: boolean;
  busyText?: string | undefined;
  error: string | null;
  onSubmit: () => void;
  submitLabel?: string;
  busyLabel?: string;
}) {
  const ready = answer.trim().length > 0;
  return (
    <div className="space-y-3 lg:sticky lg:top-[84px]">
      <label htmlFor="drill-answer" className="block text-lead font-bold">
        Your answer
      </label>
      <p className="text-ui text-muted-foreground">
        {hint}
        {note ? ` ${note}` : ""}
      </p>
      <Textarea
        id="drill-answer"
        value={answer}
        maxLength={MAX_ANSWER}
        onChange={(event) => onAnswer(event.target.value)}
        onKeyDown={(event) => sendOnShortcut(event, onSubmit)}
        placeholder="Type here."
        spellCheck={false}
        className="min-h-[340px] resize-y font-mono text-ui leading-relaxed"
        disabled={busy}
      />
      {error ? (
        <Alert tone="bad" role="alert" icon={<WarnIcon size={16} />}>
          {error}
        </Alert>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <span className="text-meta text-muted-foreground">{answer.length > 0 ? `${answer.length} of ${MAX_ANSWER} characters` : ""}</span>
        <Button size="lg" variant="default" busy={busy} disabled={!ready} onClick={onSubmit}>
          {busy ? busyLabel : submitLabel}
        </Button>
      </div>
      {busy ? <Waiting text={busyText} /> : null}
    </div>
  );
}

/** The short thread of a dialogue drill: your answer, the interviewer's question, and the box for your reply. */
export function ConversationView({
  conversation,
  reply,
  onReply,
  busy,
  error,
  onSend,
}: {
  conversation: Conversation;
  reply: string;
  onReply: (text: string) => void;
  busy: boolean;
  error: string | null;
  onSend: () => void;
}) {
  const ready = reply.trim().length > 0;
  return (
    <div className="space-y-6">
      <h2 className="sr-only">Your conversation</h2>
      <Thread turns={conversation.turns} live />
      <div className="space-y-3">
        <label htmlFor="drill-reply" className="block text-ui font-semibold">
          Your reply
        </label>
        <Textarea
          id="drill-reply"
          value={reply}
          maxLength={MAX_ANSWER}
          onChange={(event) => onReply(event.target.value)}
          onKeyDown={(event) => sendOnShortcut(event, onSend)}
          placeholder="Reply to the interviewer"
          spellCheck={false}
          className="min-h-[140px] resize-y text-body"
          disabled={busy}
        />
        {error ? (
          <Alert tone="bad" role="alert" icon={<WarnIcon size={16} />}>
            {error}
          </Alert>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-ui text-muted-foreground">
            Question {conversation.asked} of up to {conversation.of}
          </span>
          <Button size="lg" variant="default" busy={busy} disabled={!ready} onClick={onSend}>
            {busy ? "Sending…" : "Send reply"}
          </Button>
        </div>
        {busy ? <Waiting text="The interviewer is reading your reply." /> : null}
      </div>
    </div>
  );
}

/**
 * Reads like the room's chat: own words in soft grey boxes, the interviewer's on the page. In a live conversation the
 * newest question stands out. Every line is shown as plain text, because the interviewer's words are model output.
 */
export function Thread({ turns, live = false }: { turns: readonly DrillTurn[]; live?: boolean }) {
  return (
    <ol className="space-y-4">
      {turns.map((turn, i) => {
        const own = turn.role === "candidate";
        const newest = live && !own && i === turns.length - 1;
        return (
          <li key={i} className={cn(own && "rounded-lg bg-muted px-3.5 py-2.5")}>
            <p className="text-meta text-muted-foreground">{own ? "You" : "Interviewer"}</p>
            <p className={cn("mt-1 whitespace-pre-wrap break-words", newest ? "text-[20px] font-semibold leading-7 tracking-tight" : "text-body text-muted-foreground")}>
              {turn.text}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

const OUTCOME_LOOK: Record<DrillOutcome, { tone: string; Icon: typeof CheckIcon }> = {
  ready: { tone: "text-success", Icon: CheckIcon },
  getting_there: { tone: "text-warning", Icon: TrendIcon },
  needs_work: { tone: "text-destructive", Icon: WarnIcon },
};

/** The outcome in words, in its colour and with its icon, sized by the text around it. */
export function OutcomeWord({ outcome, className }: { outcome: DrillOutcome; className?: string }) {
  const { tone, Icon } = OUTCOME_LOOK[outcome];
  return (
    <span className={cn("whitespace-nowrap", tone, className)}>
      <Icon className="mr-[0.3em] inline size-[0.9em] align-[-0.1em]" />
      {OUTCOME_LABEL[outcome]}
    </span>
  );
}

export function CriteriaList({ scores }: { scores: DrillResult["scores"] }) {
  // Amber marks one part only, the lowest one under the bar.
  const lowest = Math.min(...scores.map((k) => k.score));
  const weakest = lowest < BAR_SCORE ? scores.find((k) => k.score === lowest)?.id : undefined;
  return (
    <ul className="divide-y divide-border">
      {scores.map((k) => (
        <li key={k.id} className="flex min-h-10 items-center justify-between gap-4 py-2">
          <span className="min-w-0 text-ui">
            {k.label}
            {k.core ? (
              <span className="ml-2 text-meta text-muted-foreground">
                Core<span className="sr-only"> criterion</span>
              </span>
            ) : null}
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <SkillMeter score={k.score} weak={k.id === weakest} label={`${k.score} of 4`} />
            <span aria-hidden="true" className="w-12 text-right text-ui tabular-nums text-muted-foreground">
              {k.score} of 4
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Lines({ lines }: { lines: string[] }) {
  return (
    <ul className="mt-2 list-disc space-y-2 pl-5 text-body">
      {lines.map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ul>
  );
}

/** What to do better, what worked, then each part: the same reading order wherever a grade is shown. */
function Feedback({ result, slide }: { result: DrillResult; slide?: boolean }) {
  return (
    <>
      <section className={cn(slide && "drill-slide-in")}>
        <SectionTitle>What to improve</SectionTitle>
        <Lines lines={result.improve} />
      </section>
      <section>
        <SectionTitle>What went well</SectionTitle>
        {result.wentWell.length > 0 ? <Lines lines={result.wentWell} /> : <p className="text-body text-muted-foreground">Nothing stood out this time.</p>}
      </section>
      <section>
        <SectionTitle>How each part scored</SectionTitle>
        <CriteriaList scores={result.scores} />
      </section>
    </>
  );
}

/** The grade shown beside the answer box while the candidate revises. */
function FeedbackView({ result }: { result: DrillResult }) {
  return (
    <section aria-labelledby="feedback-heading" className="space-y-8">
      <div>
        <h2 id="feedback-heading" className="text-title font-bold">
          <OutcomeWord outcome={result.outcome} />
        </h2>
        <p className="mt-1 text-ui text-muted-foreground">Revise your answer once. The better result counts.</p>
      </div>
      <Feedback result={result} />
    </section>
  );
}

function ResultView({ prompt, result, onRevise }: { prompt: DrillPrompt; result: DrillResult; onRevise: () => void }) {
  const ready = result.outcome === "ready";
  const next = result.next;
  const motion = !testHooksEnabled();
  // A revision is only open today, so it comes before the next drill when both are on offer.
  const onward = result.canRevise ? "ghost" : "default";
  return (
    <Column>
      <Card variant="wash" className="p-5 sm:p-8">
        <h1 className={cn("w-fit origin-left text-display font-bold", ready && motion && "drill-settle")}>
          <OutcomeWord outcome={result.outcome} />
        </h1>
        <p className="mt-2 text-ui text-muted-foreground">
          {prompt.title} on <b className="font-semibold text-foreground">{prompt.problem.title}</b>
          {prompt.variant ? ", with a changed constraint" : ""}
        </p>
        {result.revised && result.firstOutcome ? <p className="mt-1 text-ui text-muted-foreground">After a revision. First try: {OUTCOME_LABEL[result.firstOutcome]}.</p> : null}
        <ScheduleFacts result={result} early={prompt.early !== undefined} />
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {result.canRevise ? (
            <Button size="lg" variant="default" onClick={onRevise}>
              Revise your answer
            </Button>
          ) : null}
          {next ? (
            <Button asChild size="lg" variant={onward}>
              <Link href={drillPath(next)}>Next drill</Link>
            </Button>
          ) : null}
          <Button asChild size="lg" variant={next ? "ghost" : onward}>
            <Link href="/practice/drills">Back to Practice</Link>
          </Button>
        </div>
      </Card>
      <div className="mt-10 space-y-10">
        <Feedback result={result} slide={!ready && motion} />
        <Disclosure summary={result.turns.length > 0 ? "Your line and the conversation" : "Your line"} className="[&>button]:min-h-10">
          <blockquote className="rounded-lg bg-muted px-3.5 py-2.5 text-body">{result.yourLine || "You left the answer empty."}</blockquote>
          {result.turns.length > 0 ? (
            <section className="mt-6">
              <SectionTitle>The conversation</SectionTitle>
              <Thread turns={result.turns} />
            </section>
          ) : null}
        </Disclosure>
      </div>
    </Column>
  );
}

function ScheduleFacts({ result, early }: { result: DrillResult; early: boolean }) {
  if (result.readyCount === null) {
    return <p className="mt-4 text-ui text-muted-foreground">{early ? "This was an early try." : "This was a free drill."} It does not change your schedule.</p>;
  }
  return (
    <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3">
      <div>
        <dt className="flex items-center gap-1 text-meta text-muted-foreground">
          Interview-ready results
          <InfoTip label="How a gap closes">{HOW_A_GAP_CLOSES}</InfoTip>
        </dt>
        <dd className="mt-0.5 flex items-center gap-2.5 text-body font-semibold">
          <span className="whitespace-nowrap">
            {result.readyCount} of {READY_TO_CLOSE}
          </span>
          <Pips filled={result.readyCount} />
        </dd>
      </div>
      <div>
        <dt className="text-meta text-muted-foreground">{result.closed ? "Status" : "Comes back"}</dt>
        <dd className="mt-0.5 text-body font-semibold">{result.nextDueOn ? shortDay(parseDay(result.nextDueOn)) : "Gap closed"}</dd>
      </div>
    </dl>
  );
}
