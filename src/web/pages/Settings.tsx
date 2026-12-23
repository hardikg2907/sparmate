import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { DsaStatus } from "../../shared/dsa";
import { LEVEL_LIST } from "../../shared/levels";
import type { Track } from "../../shared/phases";
import { ROUND_TYPE_IDS, ROUND_TYPES } from "../../shared/roundTypes";
import type { Effort, ModelId, Settings } from "../../shared/types";
import { DAY_KINDS, DEFAULT_WEEKLY_PLAN, DSA_GOAL_MAX, DSA_GOAL_MIN, LEETCODE_USERNAME_PATTERN, WEEKDAYS, isPastOrToday, localDay, type DayKind } from "../../shared/week";
import { CheckIcon, MinusIcon, PlusIcon } from "../components/icons";
import { PageHeader, PageShell } from "../components/PageShell";
import { Select } from "../components/Select";
import { TRACK_TITLE_SHORT } from "../components/study";
import { Button, Input, Segmented, Switch, cn } from "../components/ui";
import { DEFAULT_SETTINGS } from "../lib/contract";
import { scrollToInScroller } from "../lib/scrollInScroller";
import { DEFAULT_VOICE_SETTINGS, getVoiceSettings, saveVoiceSettings, type VoiceSettings } from "../lib/voiceSettings";
import type { Theme } from "../theme";
import { ConfirmModal } from "../components/ConfirmModal";
import { nextCountFrom } from "../lib/countFrom";
import { formatDate } from "../lib/format";
import { useDsa } from "../lib/useDsa";
import { guardNavigation, navigate, useHash } from "../router";
import type { PageContext } from "./context";

// Typed as records so a model or effort added to the settings schema is a compile error until it has a label.
const MODEL_LABEL: Record<ModelId, string> = { "claude-opus-5-6": "Opus 5.6", "claude-sonnet-5-6": "Sonnet 5.6" };
const MODEL_HINT: Record<ModelId, string> = { "claude-opus-5-6": "Most capable", "claude-sonnet-5-6": "Faster, high quality" };
const EFFORT_LABEL: Record<Effort, string> = { low: "Low", medium: "Medium", high: "High", xhigh: "Extra high", max: "Max" };
const MODEL_OPTIONS = (Object.keys(MODEL_LABEL) as ModelId[]).map((id) => ({ value: id, label: MODEL_LABEL[id], hint: MODEL_HINT[id] }));
const EFFORT_OPTIONS = (Object.keys(EFFORT_LABEL) as Effort[]).map((value) => ({ value, label: EFFORT_LABEL[value] }));

const SPEED_OPTIONS = [
  { value: "0.8", label: "0.8x", hint: "Slower" },
  { value: "0.9", label: "0.9x" },
  { value: "0.95", label: "0.95x", hint: "Default" },
  { value: "1", label: "1.0x", hint: "Normal" },
  { value: "1.1", label: "1.1x" },
  { value: "1.2", label: "1.2x", hint: "Faster" },
];

const ROLES = [
  { key: "interviewer", label: "Interviewer", hint: "Runs the round and the guide" },
  { key: "judge", label: "Judge", hint: "Scores the round" },
  { key: "coach", label: "Coach", hint: "Teaches the gaps" },
  { key: "scribe", label: "Study notes", hint: "Drafts tracker and notes edits" },
  { key: "grader", label: "Drill grader", hint: "Scores drill answers and asks the follow-ups" },
] as const;

const DAY_LABEL: Record<DayKind, string> = { hld: "HLD", lld: "LLD", dsa: "DSA", redo: "Redo", rest: "Rest" };
const DAY_OPTIONS = DAY_KINDS.map((value) => ({ value, label: DAY_LABEL[value] }));

// The minutes the settings schema accepts for each round type.
const ROUND_LENGTHS: { [T in Track]: readonly Settings["durations"][T][] } = { hld: [45, 60], lld: [90, 120] };

const SECTIONS = [
  { id: "level", label: "Target level" },
  { id: "plan", label: "Weekly plan" },
  { id: "dsa", label: "DSA and LeetCode" },
  { id: "rounds", label: "Rounds" },
  { id: "models", label: "Models" },
  { id: "voice", label: "Voice and theme" },
  { id: "folder", label: "Sparmate data" },
] as const;

/** How long the bar keeps saying "Saved" before it leaves. */
const SAVED_NOTE_MS = 2500;

interface SettingsViewProps {
  settings: Settings;
  studyDir: string;
  testMode: boolean;
  /** Throws an Error with a plain message when saving fails. */
  onSave: (settings: Settings) => Promise<void>;
  onApplyTheme: (theme: Theme) => void;
  /** What the last read of the saved LeetCode profile found, when it is known. */
  dsaStatus?: DsaStatus | null;
}

const sameDraft = (a: Settings, b: Settings) => JSON.stringify(a) === JSON.stringify(b);

function usernameProblem(value: string): string | null {
  if (value === "") return null;
  return LEETCODE_USERNAME_PATTERN.test(value) ? null : "Use 1 to 40 letters, digits, underscores or hyphens.";
}

/** Everything is edited in a draft and written once, by Save changes. */
export function SettingsView({ settings, studyDir, testMode, onSave, onApplyTheme, dsaStatus = null }: SettingsViewProps) {
  const [saved, setSaved] = useState<Settings>(settings);
  const [draft, setDraft] = useState<Settings>(settings);
  const [savedVoice, setSavedVoice] = useState<VoiceSettings>(getVoiceSettings);
  const [voice, setVoice] = useState<VoiceSettings>(savedVoice);
  const [username, setUsername] = useState(settings.leetcodeUsername ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  // True while the date box holds only part of a date. The box then shows what the user typed, and the saved day waits.
  const [datePartial, setDatePartial] = useState(false);
  const [active, setActive] = useState<string>(SECTIONS[0].id);
  const sections = useRef<Map<string, HTMLElement>>(new Map());

  const nameProblem = usernameProblem(username);
  const dateProblem = draft.dsaCountFrom !== undefined && !isPastOrToday(draft.dsaCountFrom) ? "Pick a day that is not in the future." : null;
  const next: Settings = { ...draft, leetcodeUsername: username === "" ? undefined : username };
  if (next.leetcodeUsername === undefined) delete next.leetcodeUsername;
  const dirty = !sameDraft(next, saved) || JSON.stringify(voice) !== JSON.stringify(savedVoice);

  useEffect(() => {
    if (typeof IntersectionObserver !== "function") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id.replace("settings-", ""));
      },
      { rootMargin: "-20% 0px -65% 0px" },
    );
    for (const el of sections.current.values()) observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const edit = (patch: Partial<Settings>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setStatus("idle");
  };
  const editVoice = (patch: Partial<VoiceSettings>) => {
    setVoice((v) => ({ ...v, ...patch }));
    setStatus("idle");
  };

  const save = async () => {
    if (nameProblem || dateProblem) return;
    setStatus("saving");
    setError(null);
    try {
      await onSave(next);
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : "The settings could not be saved.");
      setStatus("idle");
      return;
    }
    saveVoiceSettings(voice);
    if (next.theme !== saved.theme) onApplyTheme(next.theme);
    setSaved(next);
    setSavedVoice(voice);
    setStatus("saved");
  };

  const reset = () => {
    setDraft({ ...DEFAULT_SETTINGS, theme: draft.theme });
    setUsername("");
    setVoice({ ...DEFAULT_VOICE_SETTINGS });
    setStatus("idle");
  };

  // Leaving with unsaved changes asks first: in-app links through the router guard, a reload or a closed tab through the browser.
  const [leaving, setLeaving] = useState<string | null>(null);
  useEffect(() => {
    if (!dirty) return;
    guardNavigation((to) => setLeaving(to));
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      guardNavigation(null);
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty]);

  useEffect(() => {
    if (status !== "saved") return;
    const timer = setTimeout(() => setStatus("idle"), SAVED_NOTE_MS);
    return () => clearTimeout(timer);
  }, [status]);

  const goTo = (id: string) => {
    setActive(id);
    scrollToInScroller(sections.current.get(id), { behavior: "smooth" });
  };
  // A link such as /settings#models opens the page on that section.
  const hashNav = useHash();
  useEffect(() => {
    const id = hashNav.hash.slice(1);
    if (SECTIONS.some((section) => section.id === id)) goTo(id);
  }, [hashNav]);
  const register = (id: string) => (el: HTMLElement | null) => {
    if (el) sections.current.set(id, el);
    else sections.current.delete(id);
  };

  const barShown = dirty || status !== "idle";
  const controlTall = "max-sm:h-10";

  return (
    <PageShell testMode={testMode} className="max-w-[1104px]">
      <div className="reveal-children grid items-start gap-x-16 gap-y-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6 lg:sticky lg:top-[calc(var(--header-h,56px)+2rem)]">
          <PageHeader title="Settings" />
          <nav aria-label="Settings sections" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto p-1 lg:-mx-3 lg:flex-col lg:overflow-visible">
            {SECTIONS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-current={active === id ? "true" : undefined}
                onClick={() => goTo(id)}
                className={cn(
                  "flex h-10 shrink-0 items-center rounded-lg px-3 text-ui transition-colors",
                  active === id ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        {/* The margin keeps a focused control from hiding under the save bar. */}
        <div className={cn("flex min-w-0 flex-col gap-12 lg:pt-2", barShown && "[&_button]:scroll-mb-32 [&_input]:scroll-mb-32")}>
          <Section
            id="level"
            title="Target level"
            help="Sets how the interviewer probes, how guided checks and rubrics judge you, and how the coach teaches. Applies to new rounds and drills."
            refFor={register}
          >
            <RadioGroupPrimitive.Root
              aria-label="Target level"
              value={draft.level}
              onValueChange={(value) => edit({ level: value as Settings["level"] })}
              className="divide-y divide-border"
            >
              {LEVEL_LIST.map((lvl) => (
                <RadioGroupPrimitive.Item key={lvl.id} value={lvl.id} className="group flex w-full items-start gap-3 py-3 text-left transition-colors hover:bg-muted">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-input group-data-[state=checked]:border-foreground group-data-[state=checked]:border-[5px]"
                  />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-ui font-semibold text-foreground">{lvl.label}</span>
                      <span className="text-meta text-muted-foreground">{lvl.subtitle}</span>
                    </span>
                    <span className="mt-0.5 block text-ui text-muted-foreground">{lvl.summary}</span>
                  </span>
                </RadioGroupPrimitive.Item>
              ))}
            </RadioGroupPrimitive.Root>
          </Section>

          <Section id="plan" title="Weekly plan" help="Today picks its session from this. A new problem of the day's track comes before a redo." refFor={register}>
            <div className="py-3">
              <div className="grid gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {WEEKDAYS.map((day, index) => (
                  <div key={day} className="flex items-center justify-between gap-3 sm:block">
                    <span className="block text-meta text-muted-foreground sm:mb-1">{day}</span>
                    <Select
                      label={`${day} plan`}
                      className={cn("w-40 sm:w-full", controlTall)}
                      value={draft.weeklyPlan[index] ?? "rest"}
                      options={DAY_OPTIONS}
                      onChange={(value) => edit({ weeklyPlan: draft.weeklyPlan.map((d, i) => (i === index ? value : d)) })}
                    />
                  </div>
                ))}
              </div>
              <Button variant="link" className="mt-2 px-0 max-sm:min-h-10" onClick={() => edit({ weeklyPlan: [...DEFAULT_WEEKLY_PLAN] })}>
                Reset to default
              </Button>
            </div>
          </Section>

          <Section id="dsa" title="DSA and LeetCode" help="Your public LeetCode solves and the weekly goal they count towards." refFor={register}>
            <Field label="LeetCode username" hint="Public profile only, no login">
              <Input
                id="settings-leetcode"
                aria-label="LeetCode username"
                aria-invalid={nameProblem !== null}
                aria-describedby={nameProblem ? "settings-leetcode-error" : undefined}
                className={cn("w-full sm:w-[260px]", controlTall)}
                maxLength={40}
                autoComplete="off"
                spellCheck={false}
                value={username}
                onChange={(event) => {
                  setUsername(event.target.value.trim());
                  setStatus("idle");
                }}
              />
              {nameProblem ? (
                <p id="settings-leetcode-error" className="text-meta text-destructive">
                  {nameProblem}
                </p>
              ) : username !== "" && username === settings.leetcodeUsername && (dsaStatus === "ok" || dsaStatus === "stale") ? (
                <p className="text-meta text-muted-foreground">Profile found</p>
              ) : username !== "" && username === settings.leetcodeUsername && dsaStatus === "not_found" ? (
                <p className="text-meta text-warning">No public LeetCode profile has this name</p>
              ) : null}
            </Field>
            <Field label="Count solves from" hint="Earlier solves never show on the DSA page">
              <Input
                id="settings-count-from"
                type="date"
                aria-label="Count solves from"
                aria-invalid={dateProblem !== null}
                className={cn("w-full sm:w-[200px]", controlTall)}
                max={localDay(new Date())}
                // An empty value for a half-typed date stops React from writing the old day over the user's typing.
                value={datePartial ? "" : (draft.dsaCountFrom ?? "")}
                onChange={(event) => {
                  const partial = event.target.value === "" && event.target.validity.badInput;
                  setDatePartial(partial);
                  const day = nextCountFrom(event.target.value, partial, draft.dsaCountFrom);
                  if (day !== draft.dsaCountFrom) edit({ dsaCountFrom: day });
                }}
                onBlur={() => setDatePartial(false)}
              />
              {dateProblem ? <p className="text-meta text-destructive">{dateProblem}</p> : null}
              {datePartial ? <p className="text-meta text-muted-foreground">Finish the date to change it. The saved day stays until then.</p> : null}
              {!dateProblem && !datePartial && draft.dsaCountFrom !== undefined ? (
                <p className="text-meta text-muted-foreground">Counts from {formatDate(draft.dsaCountFrom)}</p>
              ) : null}
              {!dateProblem && !datePartial && draft.dsaCountFrom === undefined && username !== "" ? (
                <p className="text-meta text-muted-foreground">Starts on the day you save</p>
              ) : null}
            </Field>
            <Field label="Weekly goal" hint="Mediums a week">
              <div className="inline-flex items-center rounded-md border border-border">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="max-sm:size-10"
                  aria-label="Fewer a week"
                  disabled={draft.dsaWeeklyGoal <= DSA_GOAL_MIN}
                  onClick={() => edit({ dsaWeeklyGoal: draft.dsaWeeklyGoal - 1 })}
                >
                  <MinusIcon size={14} />
                </Button>
                <output aria-label="Mediums a week" className="w-10 text-center text-ui font-semibold tabular-nums">
                  {draft.dsaWeeklyGoal}
                </output>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="max-sm:size-10"
                  aria-label="More a week"
                  disabled={draft.dsaWeeklyGoal >= DSA_GOAL_MAX}
                  onClick={() => edit({ dsaWeeklyGoal: draft.dsaWeeklyGoal + 1 })}
                >
                  <PlusIcon size={14} />
                </Button>
              </div>
            </Field>
          </Section>

          <Section id="rounds" title="Rounds" help="Applies to rounds you start after the change. The step plan scales with it." refFor={register}>
            {ROUND_TYPE_IDS.map((track) => (
              <Field key={track} label={TRACK_TITLE_SHORT[track]} hint="Round length">
                <Segmented
                  label={`${ROUND_TYPES[track].label} round length`}
                  className="max-sm:[&>button]:h-10"
                  value={String(draft.durations[track])}
                  options={ROUND_LENGTHS[track].map((minutes) => ({ value: String(minutes), label: `${minutes} min` }))}
                  onChange={(value) => edit({ durations: { ...draft.durations, [track]: Number(value) } })}
                />
              </Field>
            ))}
          </Section>

          <Section id="models" title="Models" help="Higher effort thinks longer. The judge gains most from it." refFor={register}>
            <table className="w-full text-left text-ui max-sm:block">
              <thead className="max-sm:sr-only">
                <tr className="border-b border-border text-meta text-muted-foreground">
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Role
                  </th>
                  <th scope="col" className="w-44 py-2 pr-3 font-medium">
                    Model
                  </th>
                  <th scope="col" className="w-36 py-2 font-medium">
                    Effort
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border max-sm:block">
                {ROLES.map((role) => (
                  <tr key={role.key} className="max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-3 max-sm:gap-y-2 max-sm:py-3">
                    <th scope="row" className="py-2.5 pr-4 font-normal max-sm:col-span-2 max-sm:p-0">
                      <span className="block font-semibold text-foreground">{role.label}</span>
                      <span className="block text-meta text-muted-foreground">{role.hint}</span>
                    </th>
                    <td className="py-2.5 pr-3 max-sm:p-0">
                      <Select
                        label={`${role.label} model`}
                        className={cn("w-full", controlTall)}
                        value={draft.models[role.key]}
                        options={MODEL_OPTIONS}
                        onChange={(value) => edit({ models: { ...draft.models, [role.key]: value } })}
                      />
                    </td>
                    <td className="py-2.5 max-sm:p-0">
                      <Select
                        label={`${role.label} effort`}
                        className={cn("w-full", controlTall)}
                        value={draft.effort[role.key]}
                        options={EFFORT_OPTIONS}
                        onChange={(value) => edit({ effort: { ...draft.effort, [role.key]: value } })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>

          <Section id="voice" title="Voice and theme" help="How the app looks, and how you talk with the interviewer." refFor={register}>
            <Field label="Theme" hint="Applies when you save">
              <Segmented
                label="Theme"
                className="max-sm:[&>button]:h-10"
                value={draft.theme}
                options={[
                  { value: "light", label: "Light" },
                  { value: "dark", label: "Dark" },
                ]}
                onChange={(value) => edit({ theme: value })}
              />
            </Field>
            <Field label="Speak replies" hint="Speed shows when this is on">
              <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                {voice.speakReplies ? (
                  <Select
                    label="Speed"
                    className={cn("w-32", controlTall)}
                    value={String(voice.kokoroSpeed)}
                    options={SPEED_OPTIONS}
                    onChange={(value) => editVoice({ kokoroSpeed: Number(value) })}
                  />
                ) : null}
                <Segmented
                  label="Speak replies"
                  className="max-sm:[&>button]:h-10"
                  value={voice.speakReplies ? "on" : "off"}
                  options={[
                    { value: "off", label: "Off" },
                    { value: "on", label: "On" },
                  ]}
                  onChange={(value) => editVoice({ speakReplies: value === "on" })}
                />
              </div>
            </Field>
            <Field label="Voice input" hint={voice.sendMode === "review" ? "The transcript lands in the box for review." : "Sends after about 2 seconds of silence."}>
              <Segmented
                label="Voice input mode"
                className="max-sm:[&>button]:h-10"
                value={voice.sendMode}
                options={[
                  { value: "review", label: "Review before sending" },
                  { value: "pause", label: "Send after a pause" },
                ]}
                onChange={(value) => editVoice({ sendMode: value })}
              />
            </Field>
            <Field
              label="I use headphones"
              hint={
                voice.useHeadphones ? "The mic stays on while the interviewer speaks. Talk to interrupt." : "The mic pauses while the interviewer speaks. Press Esc to interrupt."
              }
            >
              <label className="inline-flex min-h-10 min-w-10 cursor-pointer items-center sm:justify-end">
                <Switch id="settings-headphones" aria-label="I use headphones" checked={voice.useHeadphones} onCheckedChange={(checked) => editVoice({ useHeadphones: checked })} />
              </label>
            </Field>
          </Section>

          <Section
            id="folder"
            title="Sparmate data"
            help="Sparmate keeps your tracker, review log, notes and attempts in its own folder. Edits are written here, only after you approve them."
            refFor={register}
          >
            <Field label="Folder">
              <code className="block break-all font-mono text-meta text-foreground">{studyDir}</code>
            </Field>
          </Section>

          <div className="border-t border-border pt-4">
            <Button variant="ghost" className="-ml-3.5 max-sm:h-10" onClick={reset}>
              Reset to defaults
            </Button>
          </div>

          {/* Always mounted, so a screen reader hears the status change. */}
          <div className={barShown ? "sticky bottom-[calc(var(--tabbar-h,0px)+0.75rem)] z-10 -mt-8" : "sr-only"}>
            <div
              className={cn(barShown && "surface-float flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-border bg-popover py-2.5 pl-4 pr-2.5")}
            >
              <div className="min-w-0 text-ui">
                <p className="flex items-center gap-1.5 text-muted-foreground" role="status">
                  {status === "saved" ? <CheckIcon size={14} className="text-success" /> : null}
                  {status === "saving" ? "Saving …" : status === "saved" ? "Saved" : dirty ? "You have unsaved changes." : ""}
                </p>
                {error && dirty ? (
                  <p role="alert" className="text-destructive">
                    {error}
                  </p>
                ) : null}
              </div>
              {dirty ? (
                <Button
                  variant="default"
                  className="ml-auto max-sm:h-10"
                  busy={status === "saving"}
                  disabled={nameProblem !== null || dateProblem !== null}
                  onClick={() => void save()}
                >
                  Save changes
                </Button>
              ) : status === "saved" ? (
                <span className="h-9" />
              ) : null}
            </div>
          </div>
        </div>
      </div>
      {leaving ? (
        <ConfirmModal
          title="Leave without saving?"
          confirmLabel="Leave"
          cancelLabel="Stay and keep editing"
          danger
          onCancel={() => setLeaving(null)}
          onConfirm={() => {
            const to = leaving;
            setLeaving(null);
            guardNavigation(null);
            navigate(to, { force: true });
          }}
        >
          <p>Your changes to the settings are not saved. Leaving now throws them away.</p>
        </ConfirmModal>
      ) : null}
    </PageShell>
  );
}

export function SettingsPage({
  ctx,
  studyDir,
  onSave,
  onApplyTheme,
}: {
  ctx: PageContext;
  studyDir: string;
  onSave: (settings: Settings) => Promise<void>;
  onApplyTheme: (theme: Theme) => void;
}) {
  useEffect(() => {
    document.title = "Settings · Sparmate";
  }, []);
  const dsa = useDsa(ctx.settings.leetcodeUsername !== undefined, ctx.settings.leetcodeUsername);
  return <SettingsView settings={ctx.settings} studyDir={studyDir} testMode={ctx.testMode} onSave={onSave} onApplyTheme={onApplyTheme} dsaStatus={dsa.response?.status ?? null} />;
}

function Section({
  id,
  title,
  help,
  refFor,
  children,
}: {
  id: string;
  title: string;
  help: string;
  refFor: (id: string) => (el: HTMLElement | null) => void;
  children: ReactNode;
}) {
  return (
    <section id={`settings-${id}`} ref={refFor(id)} aria-labelledby={`settings-${id}-title`} className="scroll-mt-[calc(var(--header-h,56px)+1.5rem)]">
      <h2 id={`settings-${id}-title`} className="text-lead font-bold text-foreground">
        {title}
      </h2>
      <p className="mt-0.5 text-ui text-muted-foreground">{help}</p>
      <div className="mt-3 divide-y divide-border border-t border-border">{children}</div>
    </section>
  );
}

/** A row: what the setting is on the left, its control on the right. On a phone the control goes under. */
function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <span className="block text-ui font-semibold text-foreground">{label}</span>
        {hint ? <p className="text-meta text-muted-foreground">{hint}</p> : null}
      </div>
      <div className="min-w-0 space-y-1 sm:flex sm:max-w-[60%] sm:shrink-0 sm:flex-col sm:items-end sm:text-right">{children}</div>
    </div>
  );
}
