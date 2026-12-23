import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { blocksToSpeechText, segmentReply, stripBlockMarkers, type AnchorTarget } from "../../shared/blocks";
import { useVoiceInput } from "../hooks/useVoiceInput";
import { useVoiceOutput } from "../hooks/useVoiceOutput";
import { CHAT_MAX_CHARS } from "../lib/contract";
import { followAfterScroll, scrollsBack, showJumpToLatest, wheelReadsBack } from "../lib/chatScroll";
import { shortClock } from "./PlanTrack";
import { isPanelActiveAndVisible } from "../lib/panelVisibility";
import { useVoices, useVoiceSettings, type VoiceSettings } from "../lib/voiceSettings";
import type { AgentState, ChatItem } from "../session/types";
import { ChatBlocks } from "./blocks/ChatBlocks";
import { applyOptionChoice, applyPrefillToComposer, focusComposerInput, resolveOptionsState } from "./blocks/optionsState";
import { ChevronDownIcon, ExpandIcon, MicIcon, MicOffIcon, SendIcon, ShrinkIcon, VolumeXIcon } from "./icons";
import { Markdown } from "./Markdown";
import { Button, Tooltip, cn } from "./ui";

// Runs once when a message mounts. Streaming updates keep the same element, so they do not replay it.
// `duration-*` would also start a transition of every property, and a hidden chat would stay painted until it ended.
const ENTER = "animate-in fade-in-0 slide-in-from-bottom-1 animation-duration-200";

// A question this short is set large; a long reply with lists or code would be hard to read at that size.
const LARGE_MAX_CHARS = 280;

const NO_NUDGES: ReadonlySet<string> = new Set();

const SPEECH_NOTE_KEY = "sparmate-speech-note-dismissed";

function readDismissed(): boolean {
  try {
    return localStorage.getItem(SPEECH_NOTE_KEY) === "1";
  } catch {
    return false;
  }
}

/** The speech-pack note is asked once per browser: "Not now" keeps it away on later visits. */
function useSpeechNoteDismissed(): [boolean, () => void] {
  const [dismissed, setDismissed] = useState(readDismissed);
  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(SPEECH_NOTE_KEY, "1");
    } catch {
      // The note then returns on the next visit, which is harmless.
    }
  };
  return [dismissed, dismiss];
}

interface ChatPanelProps {
  heading: string;
  /** Name shown on the other side's messages. */
  speaker: string;
  items: ChatItem[];
  agent: AgentState;
  /** Returns false when the message could not be sent, so the draft stays in the box. */
  onSend: (text: string) => boolean;
  inputLabel: string;
  placeholder: string;
  disabled?: boolean;
  empty?: ReactNode;
  tools?: ReactNode;
  showTimes?: boolean;
  headerExtra?: ReactNode;
  /** A row between the header and the conversation. It sits in the flow, so it never adds a scroller of its own. */
  topSlot?: ReactNode;
  /** Shown under the conversation while the other side's opening message is the only one. */
  afterOpening?: ReactNode;
  /** Called whenever the draft changes, typed or dictated. */
  onDraft?: () => void;
  /** Jumps to a board element or code line range referenced by an anchor block. */
  onAnchor?: (target: AnchorTarget) => void;
  /** Shows a button in the header that fills the screen with this chat. The parent owns the layout change. */
  focus?: { on: boolean; onToggle: () => void };
  /** Keeps the heading for screen readers only, where each message already names the speaker. */
  hideHeading?: boolean;
  /** Messages that say a step's time is used. They are ringed, and never take the place of the latest question. */
  nudges?: ReadonlySet<string>;
}

export function ChatPanel({
  heading,
  speaker,
  items,
  agent,
  onSend,
  inputLabel,
  placeholder,
  disabled,
  empty,
  tools,
  showTimes,
  headerExtra,
  topSlot,
  afterOpening,
  onDraft,
  onAnchor,
  focus,
  hideHeading,
  nudges = NO_NUDGES,
}: ChatPanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const lastTop = useRef(0);
  const held = useRef(false);
  const [showJump, setShowJump] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [prefill, setPrefill] = useState<{ text: string; nonce: number } | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);
  const streaming = items.some((item) => item.state === "streaming");
  const busy = agent.state === "thinking" || streaming;

  // Track parent pane inert and hidden styling to silence inactive panels.
  useLayoutEffect(() => {
    const updateActive = () => {
      const visible = isPanelActiveAndVisible(panelRef.current);
      setIsActive(visible);
    };
    updateActive();

    if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
      const observer = new MutationObserver(updateActive);
      observer.observe(document.body, {
        attributes: true,
        attributeFilter: ["inert", "aria-hidden", "class", "style"],
        subtree: true,
      });
      return () => {
        observer.disconnect();
      };
    }
  }, []);

  const effectiveDisabled = disabled === true || !isActive;

  const [voiceSettings] = useVoiceSettings();
  const voices = useVoices();
  const { isSpeaking, stopSpeaking } = useVoiceOutput({
    items,
    disabled: effectiveDisabled,
    voiceSettings,
    voices,
  });

  // Escape key interrupts speaking immediately so the microphone resumes in half-duplex.
  useEffect(() => {
    if (!isSpeaking || !isActive) return;
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!isPanelActiveAndVisible(panelRef.current)) return;
        e.preventDefault();
        stopSpeaking();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSpeaking, isActive, stopSpeaking]);

  // A streaming reply changes many times a second, so the log is silent and a finished reply is read out once.
  const [announcement, setAnnouncement] = useState("");
  const seeded = useRef(false);
  const announced = useRef<string | null>(null);
  useEffect(() => {
    const last = items.findLast((item) => item.state === "done" && item.role !== "candidate" && item.role !== "system");
    if (!seeded.current) {
      seeded.current = true;
      announced.current = last?.id ?? null;
      return;
    }
    if (last && last.id !== announced.current) {
      announced.current = last.id;
      const prose = stripBlockMarkers(last.text).trim();
      const blockSpeech = blocksToSpeechText(last.blocks);
      const combined = [prose, blockSpeech].filter(Boolean).join(" ");
      if (combined) {
        setAnnouncement(`${speaker}: ${combined.slice(0, 500)}`);
      }
    }
  }, [items, speaker]);

  // The button needs both: following has stopped and he is well away from the end. Either alone flickers it.
  const syncJump = () => {
    const el = scroller.current;
    if (!el) return;
    setShowJump(showJumpToLatest(stick.current, el.scrollHeight - el.scrollTop - el.clientHeight));
  };

  const stopFollowing = () => {
    stick.current = false;
    syncJump();
  };

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    stick.current = followAfterScroll(stick.current, {
      prevTop: lastTop.current,
      top: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    });
    lastTop.current = el.scrollTop;
    syncJump();
  };

  // A streaming reply re-renders many times a second, and each render can land before the browser reports his
  // scroll. So intent is read from the input itself (wheel, key, a held pointer), not only from the scroll event.
  const onWheel = (e: { deltaX: number; deltaY: number }) => {
    if (wheelReadsBack(e.deltaX, e.deltaY)) stopFollowing();
  };
  const onLogKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (scrollsBack(e.key)) stopFollowing();
  };
  const onPointerDown = () => {
    held.current = true;
    const release = () => {
      held.current = false;
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
  };

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current && !held.current) {
      el.scrollTop = el.scrollHeight;
      lastTop.current = el.scrollTop;
    }
    // New text can grow the log under a reader who stopped following, and no scroll event reports that.
    syncJump();
  }, [items, busy]);

  const jumpToLatest = () => {
    const el = scroller.current;
    if (!el) return;
    stick.current = true;
    setShowJump(false);
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  };

  const handleSend = (text: string): boolean => {
    const sent = onSend(text);
    if (sent) stick.current = true;
    return sent;
  };

  const handleChoose = (text: string, action: "send" | "prefill"): boolean =>
    applyOptionChoice(text, action, {
      disabled: effectiveDisabled,
      onSend: handleSend,
      onPrefill: (incoming) => setPrefill((prev) => ({ text: incoming, nonce: (prev?.nonce ?? 0) + 1 })),
      onFocusComposer: () => setFocusSignal((n) => n + 1),
    });

  // Everything before the latest question is history and steps back.
  const latest = items.findLastIndex((item) => item.role !== "candidate" && item.role !== "system" && !nudges.has(item.id));

  return (
    <section ref={panelRef} aria-label={heading} className="flex h-full min-h-0 flex-col bg-card">
      <header className="flex h-9 shrink-0 items-center justify-between gap-2 px-5">
        <h2 className={hideHeading ? "sr-only" : "text-ui font-bold"}>{heading}</h2>
        <div className="ml-auto flex items-center gap-3">
          {isSpeaking ? (
            <Button type="button" variant="ghost" size="sm" onClick={stopSpeaking} className="h-7 text-primary-text" aria-label="Stop speaking">
              <VolumeXIcon size={14} />
              <span>Stop speaking</span>
            </Button>
          ) : null}
          {focus ? (
            <Tooltip content={focus.on ? "Back to the page" : "Fill the screen with the chat"} side="bottom">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={focus.onToggle}
                aria-pressed={focus.on}
                aria-label={focus.on ? "Leave full screen" : "Full screen"}
                className="size-7 px-0"
              >
                {focus.on ? <ShrinkIcon size={14} /> : <ExpandIcon size={14} />}
              </Button>
            </Tooltip>
          ) : null}
          <span className={cn("text-meta", agent.state === "error" ? "text-destructive" : busy ? "text-primary-text" : "text-muted-foreground")}>
            {agent.state === "error" ? "Not answering" : busy ? "Thinking" : "Ready"}
          </span>
        </div>
        {headerExtra}
      </header>

      {topSlot}

      <div className="relative min-h-0 flex-1">
        <div
          ref={scroller}
          onScroll={onScroll}
          onWheel={onWheel}
          onKeyDown={onLogKeyDown}
          onPointerDown={onPointerDown}
          role="log"
          aria-label={`${heading} conversation`}
          aria-live="off"
          className="relative h-full overflow-y-auto px-5 pb-4 pt-1"
        >
          {/* A short conversation sits at the bottom, next to the box the person types in. */}
          <div className="flex min-h-full flex-col justify-end">
            {items.length === 0 && !busy ? (
              <div className="my-auto px-2 py-8 text-center text-ui text-muted-foreground">{empty}</div>
            ) : (
              <ul className="space-y-4">
                {items.map((item, index) => {
                  const isAssistant = item.role !== "candidate" && item.role !== "system";
                  const optionsState = isAssistant && item.blocks?.length ? resolveOptionsState(items, index) : { settled: false, answeredText: null };
                  return (
                    <Message
                      key={item.id}
                      item={item}
                      speaker={speaker}
                      showTime={showTimes === true}
                      old={index < latest}
                      large={index === latest && item.state === "done" && item.text.length <= LARGE_MAX_CHARS}
                      nudge={nudges.has(item.id)}
                      settled={optionsState.settled}
                      answeredText={optionsState.answeredText}
                      blocksDisabled={effectiveDisabled || agent.state === "thinking"}
                      onChoose={handleChoose}
                      onAnchor={onAnchor}
                    />
                  );
                })}
              </ul>
            )}
            {busy ? <Typing speaker={speaker} early={streaming} /> : null}
            {afterOpening && items.length === 1 && items[0]?.role === "interviewer" ? <div className="mt-4">{afterOpening}</div> : null}
          </div>
        </div>
        <div className="sr-only" role="status" aria-live="polite">
          {announcement}
        </div>
        {showJump ? (
          <div className="pointer-events-none absolute bottom-3 right-5 flex justify-end">
            <Button type="button" variant="outline" size="sm" onClick={jumpToLatest} className="jump-latest pointer-events-auto pop-in rounded-full">
              <ChevronDownIcon size={14} />
              Jump to latest
            </Button>
          </div>
        ) : null}
      </div>

      <Composer
        label={inputLabel}
        placeholder={placeholder}
        disabled={effectiveDisabled}
        isActive={isActive}
        isSpeaking={isSpeaking}
        tools={tools}
        voiceSettings={voiceSettings}
        prefill={prefill}
        focusSignal={focusSignal}
        onBargeIn={stopSpeaking}
        onDraft={onDraft}
        onSend={handleSend}
      />
    </section>
  );
}

function Message({
  item,
  speaker,
  showTime,
  old,
  large,
  nudge,
  settled,
  answeredText,
  blocksDisabled,
  onChoose,
  onAnchor,
}: {
  item: ChatItem;
  speaker: string;
  showTime: boolean;
  old: boolean;
  large: boolean;
  nudge: boolean;
  settled: boolean;
  answeredText: string | null;
  blocksDisabled: boolean;
  onChoose: (text: string, action: "send" | "prefill") => boolean;
  onAnchor?: (target: AnchorTarget) => void;
}) {
  if (item.role === "system") {
    return (
      <li className={cn("flex items-center gap-3 text-meta text-muted-foreground", ENTER)} data-gap-divider={item.kind === "gap" ? item.text : undefined}>
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
        <span className="max-w-[80%] text-center">{item.text}</span>
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
      </li>
    );
  }
  const mine = item.role === "candidate";
  const time = showTime && item.at !== null ? <span className="tabular-nums">{shortClock(item.at)}</span> : null;
  if (mine) {
    return (
      // A sent message is replaced by the server's copy under a new key, so only the pending one slides in.
      <li
        className={cn("rounded-[10px] bg-muted px-3.5 py-2.5 text-ui leading-relaxed", old && "text-muted-foreground", item.state === "pending" && ENTER)}
        aria-busy={item.state === "streaming" ? true : undefined}
      >
        <div className="mb-0.5 flex items-center justify-between gap-2 text-meta text-muted-foreground">
          <span>You</span>
          {time}
        </div>
        <p className={cn("whitespace-pre-wrap break-words", item.state === "pending" && "opacity-70")}>{item.text}</p>
        {item.state === "pending" ? <span className="text-meta text-muted-foreground">Sending…</span> : null}
      </li>
    );
  }
  // The other side reads like a transcript rather than a bubble, so long replies with lists and code stay easy to scan.
  // The ring sits on an inner element because `attention` and the enter animation both set `animation`.
  const extension = item.kind === "extension";
  const blocks = item.blocks ?? [];
  const { segments, trailing } = segmentReply(item.text, blocks, item.state === "streaming");
  const hasProse = segments.length > 0;
  const blockProps = { settled, disabled: blocksDisabled, answeredText, onChoose, onAnchor };
  return (
    <li className={cn("flex flex-col", ENTER)} aria-busy={item.state === "streaming" ? true : undefined}>
      <div
        className={cn(
          "flex flex-col",
          (extension || nudge) && "rounded-[10px] border px-3.5 py-2.5",
          extension && "attention border-border-strong",
          nudge && "border-warning-fill/60",
        )}
      >
        <div className="mb-0.5 flex items-center gap-2 text-meta text-muted-foreground">
          <span>{speaker}</span>
          {extension ? <span className="font-medium text-primary-text">New requirement</span> : null}
          {item.kind === "hint" ? <span className="font-medium text-warning">Hint</span> : null}
          <span className="ml-auto">{time}</span>
        </div>
        {segments.map((segment, i) =>
          segment.kind === "text" ? (
            <Markdown
              key={i}
              text={segment.text}
              className={cn(large ? "text-[20px] leading-7! font-medium tracking-tight" : "text-ui", old ? "text-muted-foreground" : "text-foreground", i > 0 && "mt-2.5")}
            />
          ) : (
            <ChatBlocks key={i} blocks={[blocks[segment.index]!]} hasProse={i > 0} {...blockProps} />
          ),
        )}
        {trailing.length > 0 ? <ChatBlocks blocks={trailing.map((i) => blocks[i]!)} hasProse={hasProse} {...blockProps} /> : null}
      </div>
    </li>
  );
}

function Typing({ speaker, early }: { speaker: string; early: boolean }) {
  return (
    <div className={cn("mt-4 flex items-center", !early && "fade-in-late")} role="status">
      <div className="flex items-center gap-1 py-2" aria-hidden="true">
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted-foreground" />
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted-foreground" />
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-muted-foreground" />
      </div>
      <span className="sr-only">{speaker} is typing</span>
    </div>
  );
}

function Composer({
  label,
  placeholder,
  disabled,
  isActive,
  isSpeaking,
  tools,
  prefill,
  focusSignal,
  onSend,
  onBargeIn,
  onDraft,
  voiceSettings,
}: {
  label: string;
  placeholder: string;
  disabled: boolean;
  isActive: boolean;
  isSpeaking: boolean;
  tools?: ReactNode;
  prefill: { text: string; nonce: number } | null;
  focusSignal: number;
  onSend: (text: string) => boolean;
  onBargeIn: () => void;
  onDraft?: () => void;
  voiceSettings: VoiceSettings;
}) {
  const [draft, setDraft] = useState("");
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const onDraftRef = useRef(onDraft);
  onDraftRef.current = onDraft;
  // Dictation fills the box through setDraft as well, so the draft itself is watched rather than the key presses.
  useEffect(() => {
    if (draft) onDraftRef.current?.();
  }, [draft]);
  const input = useRef<HTMLTextAreaElement>(null);
  // The room stays mounted behind the debrief, so two chat boxes can exist at once and each needs its own id.
  const inputId = useId();
  const prefillSeen = useRef<number>(0);
  const lastPrefillRef = useRef<string | null>(null);
  const focusSeen = useRef<number>(0);
  const pendingCaret = useRef<number | null>(null);

  const voiceInput = useVoiceInput({
    disabled,
    isActive,
    isSpeaking,
    useHeadphones: voiceSettings.useHeadphones,
    sendMode: voiceSettings.sendMode,
    onSend: (text) => {
      const sent = onSend(text);
      if (sent) {
        lastPrefillRef.current = null;
        setDraft("");
        input.current?.focus();
      }
      return sent;
    },
    onBargeIn,
    draft,
    setDraft,
  });
  const { noteTypedDraft } = voiceInput;

  useEffect(() => {
    if (!prefill || prefill.nonce === prefillSeen.current) return;
    prefillSeen.current = prefill.nonce;
    const current = draftRef.current;
    const merged = applyPrefillToComposer(current, prefill.text, disabled, input.current, lastPrefillRef.current);
    lastPrefillRef.current = prefill.text.slice(0, CHAT_MAX_CHARS);
    draftRef.current = merged;
    // Controlled textarea values update on the next commit, so selection is also re-applied once `draft` lands.
    if (merged !== current) pendingCaret.current = merged.length;
    setDraft(merged);
    noteTypedDraft(merged);
  }, [prefill, disabled, noteTypedDraft]);

  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    const end = pendingCaret.current;
    pendingCaret.current = null;
    const el = input.current;
    if (el && !disabled) {
      el.focus();
      el.setSelectionRange(end, end);
    }
  }, [draft, disabled]);

  // An option button unmounts into a static card once sent, so focus moves to the composer instead of dropping to body.
  useEffect(() => {
    if (focusSignal === focusSeen.current) return;
    focusSeen.current = focusSignal;
    focusComposerInput(disabled, input.current);
  }, [focusSignal, disabled]);

  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [draft]);

  const submit = () => {
    if (disabled || draft.trim() === "") return;
    if (onSend(draft)) {
      lastPrefillRef.current = null;
      setDraft("");
      voiceInput.resetSpokenDraft();
    }
    // The box keeps focus so a run of short answers needs no mouse.
    input.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    submit();
  };

  const nearLimit = draft.length > CHAT_MAX_CHARS * 0.9;
  const [noteDismissed, dismissNote] = useSpeechNoteDismissed();
  const showSpeechNote = voiceInput.availability.status === "downloadable" && (!noteDismissed || voiceInput.isInstalling);

  return (
    <footer className="shrink-0 bg-background px-3.5 pb-3.5 pt-1">
      {showSpeechNote ? (
        <div className="mb-2 flex max-md:hidden items-center justify-between gap-2 px-1 text-meta" role="note">
          <span className="min-w-0 text-muted-foreground">Voice input needs the speech pack.</span>
          <span className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              className="rounded-sm font-medium text-primary-text hover:underline disabled:opacity-60"
              onClick={() => void voiceInput.installModel()}
              disabled={voiceInput.isInstalling || disabled}
            >
              {voiceInput.isInstalling ? "Downloading…" : "Install"}
            </button>
            {voiceInput.isInstalling ? null : (
              <button type="button" className="rounded-sm text-muted-foreground hover:text-foreground hover:underline" onClick={dismissNote}>
                Not now
              </button>
            )}
          </span>
        </div>
      ) : null}
      {tools ? <div className="mb-2 flex flex-wrap items-center gap-2">{tools}</div> : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="composer flex flex-col rounded-xl border border-border-strong"
      >
        <label className="sr-only" htmlFor={inputId}>
          {label}
        </label>
        <textarea
          id={inputId}
          ref={input}
          rows={1}
          value={draft}
          maxLength={CHAT_MAX_CHARS}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(event) => {
            if (event.target.value === "") lastPrefillRef.current = null;
            setDraft(event.target.value);
            voiceInput.noteTypedDraft(event.target.value);
          }}
          onKeyDown={onKeyDown}
          className="w-full resize-none bg-transparent px-3.5 pb-1 pt-3 text-ui text-foreground placeholder:text-muted-foreground focus:outline-none disabled:cursor-not-allowed"
        />
        <div className="flex items-center gap-1.5 px-1.5 pb-1.5">
          <Tooltip content={voiceInput.isListening ? "Turn the microphone off" : "Turn the microphone on"} shortcut={["Ctrl", "M"]} side="top">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={voiceInput.toggleListening}
              disabled={disabled || voiceInput.disabledReason !== null}
              aria-label={voiceInput.disabledReason ?? (voiceInput.isListening ? "Listening. Stop listening (Ctrl+M)" : "Mic is off. Voice input (Ctrl+M)")}
              // A disabled button never opens the tooltip, so the reason it is off needs the native title.
              title={voiceInput.disabledReason ?? undefined}
              className={cn("px-2 text-meta font-normal max-md:h-10", voiceInput.isListening && "text-primary-text hover:text-primary-text")}
            >
              {voiceInput.isListening ? <MicIcon size={16} className="animate-pulse" /> : <MicOffIcon size={16} />}
              {voiceInput.isListening ? "Listening" : "Mic is off"}
            </Button>
          </Tooltip>
          {nearLimit ? (
            <span className="ml-auto text-meta tabular-nums text-warning">
              {draft.length} / {CHAT_MAX_CHARS}
            </span>
          ) : null}
          <Tooltip content="Send. Shift+Enter for a new line" shortcut={["Enter"]} side="top">
            <Button
              type="submit"
              variant="ghost"
              size="icon-sm"
              disabled={disabled || draft.trim() === ""}
              className={cn("max-md:size-10", !nearLimit && "ml-auto")}
              aria-label="Send message"
            >
              <SendIcon size={16} />
            </Button>
          </Tooltip>
        </div>
      </form>
    </footer>
  );
}
