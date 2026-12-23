import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { hasCode } from "../../shared/roundTypes";
import { api } from "../backend";
import { GROUP_LABEL, buildItems, filterItems, type PaletteAction, type PaletteGroup, type PaletteInput, type PaletteItem } from "../lib/palette";
import { navigate } from "../router";
import { ClockIcon, CodeIcon, CompassIcon, NetworkIcon, PauseIcon, PlayIcon, SlidersIcon } from "./icons";
import { StandingPill } from "./StandingPill";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "./ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Kbd } from "./ui/kbd";

const OPEN_EVENT = "sparmate-open-palette";

/** Opens the palette from a button, the same as the shortcut does. */
export function openPalette(): void {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
export const PALETTE_KEYS = isMac ? ["⌘", "K"] : ["Ctrl", "K"];

/** Where the palette reads its rows from. A fixture page swaps this for static data. */
export interface PaletteSource {
  load: () => Promise<PaletteInput>;
}

const liveSource: PaletteSource = {
  async load() {
    const [problems, history, settings] = await Promise.all([api.problems(), api.history(), api.settings()]);
    return { now: new Date(), plan: settings.weeklyPlan, problems, history };
  },
};

export const PaletteSourceContext = createContext<PaletteSource>(liveSource);

const GROUP_ICON: Record<Exclude<PaletteGroup, "problems">, typeof PauseIcon> = {
  continue: PauseIcon,
  start: PlayIcon,
  rounds: ClockIcon,
  pages: CompassIcon,
  settings: SlidersIcon,
};

/** Another dialog (a confirm, the shortcuts list) owns the keyboard while it is open. */
function otherDialogOpen(): boolean {
  return document.querySelector("[role=dialog]:not([data-palette]), [role=alertdialog]") !== null;
}

export function CommandPalette() {
  const source = useContext(PaletteSourceContext);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [input, setInput] = useState<PaletteInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The palette has no trigger element for the dialog to hand focus back to, so it remembers where focus was.
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const remember = () => {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && !focused.closest("[data-palette]")) opener.current = focused;
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      if (otherDialogOpen()) return;
      event.preventDefault();
      remember();
      setOpen((value) => !value);
    };
    const onOpen = () => {
      if (otherDialogOpen()) return;
      remember();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  // Read the lists each time the palette opens, so a round paused a moment ago shows under Continue.
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setError(null);
    let alive = true;
    source.load().then(
      (loaded) => alive && setInput(loaded),
      () => alive && setInput((previous) => previous ?? { now: new Date(), plan: [], problems: [], history: [] }),
    );
    return () => {
      alive = false;
    };
  }, [open, source]);

  const items = useMemo(() => filterItems(input ? buildItems(input) : [], query), [input, query]);

  const run = useCallback((action: PaletteAction) => {
    const leave = (href: string) => {
      // The next page decides where focus goes.
      opener.current = null;
      setOpen(false);
      navigate(href);
    };
    if (action.kind === "go") {
      leave(action.href);
      return;
    }
    setBusy(true);
    setError(null);
    api.createSession({ problemId: action.problemId, mode: action.mode }).then(
      ({ sessionId }) => {
        setBusy(false);
        leave(`/session/${sessionId}`);
      },
      () => {
        setBusy(false);
        setError("The round could not be started.");
      },
    );
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        hideClose
        data-palette=""
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
        }}
        className="top-[14%] max-h-[min(34rem,calc(86dvh-1rem))] max-w-[640px] translate-y-0 gap-0 overflow-hidden p-0 data-[state=closed]:zoom-out-[0.98] data-[state=closed]:animation-duration-100 data-[state=open]:zoom-in-[0.98] data-[state=open]:animation-duration-[140ms] data-[state=open]:slide-in-from-bottom-0 motion-reduce:data-[state=closed]:zoom-out-100 motion-reduce:data-[state=open]:zoom-in-100 max-sm:bottom-0 max-sm:left-0 max-sm:top-auto max-sm:max-h-[80dvh] max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:rounded-b-none max-sm:data-[state=closed]:zoom-out-100 max-sm:data-[state=open]:zoom-in-100"
      >
        <DialogTitle className="sr-only">Jump to</DialogTitle>
        <DialogDescription className="sr-only">Search rounds, problems, pages and settings. Use the arrow keys to move and Enter to open.</DialogDescription>
        {/* The rows are filtered and ranked here, and Ctrl+K stays the key that closes the palette. */}
        <Command label="Jump to a round, a problem or a page" shouldFilter={false} vimBindings={false} loop>
          <CommandInput autoFocus placeholder="Jump to a round, a problem or a page" value={query} onValueChange={setQuery} />
          <CommandList label="Results">
            {input === null ? (
              <p className="px-3 py-8 text-center text-ui text-muted-foreground" role="status">
                Loading…
              </p>
            ) : items.length === 0 ? (
              <CommandEmpty>
                <span role="status">Nothing matches &ldquo;{query.trim()}&rdquo;.</span>
              </CommandEmpty>
            ) : (
              groupRows(items).map((group) => (
                <CommandGroup key={group.id} heading={GROUP_LABEL[group.id]}>
                  {group.rows.map((item) => (
                    <CommandItem key={item.id} value={item.id} onSelect={() => !busy && run(item.action)}>
                      <PaletteRow item={item} />
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))
            )}
          </CommandList>
        </Command>
        <div className={`flex shrink-0 items-center gap-4 border-t border-border px-4 py-2.5 text-meta text-muted-foreground ${error ? "" : "max-sm:hidden"}`}>
          {error ? (
            <span role="alert" className="text-destructive">
              {error}
            </span>
          ) : (
            <>
              <span className="flex items-center gap-1.5">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd>
                move
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd>Enter</Kbd>
                open
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd>Esc</Kbd>
                close
              </span>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The rows split into their groups, in the order they were ranked. */
function groupRows(items: PaletteItem[]): { id: PaletteGroup; rows: PaletteItem[] }[] {
  const groups: { id: PaletteGroup; rows: PaletteItem[] }[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.id === item.group) last.rows.push(item);
    else groups.push({ id: item.group, rows: [item] });
  }
  return groups;
}

function RowIcon({ item }: { item: PaletteItem }) {
  if (item.group === "problems") return item.track && hasCode(item.track) ? <CodeIcon size={16} /> : <NetworkIcon size={16} />;
  const Icon = GROUP_ICON[item.group];
  return <Icon size={16} />;
}

function PaletteRow({ item }: { item: PaletteItem }) {
  return (
    <>
      <span className="text-muted-foreground" aria-hidden="true">
        <RowIcon item={item} />
      </span>
      <span className="flex min-w-0 flex-1 items-baseline gap-x-3 max-sm:flex-col">
        <span className="max-w-full truncate">{item.label}</span>
        {item.hint ? <span className="max-w-full truncate text-meta text-muted-foreground sm:ml-auto">{item.hint}</span> : null}
      </span>
      {item.standing !== undefined ? (
        // A fixed column keeps the grey text of every problem row on one line.
        <span className="flex shrink-0 justify-end sm:w-32">
          <StandingPill standing={item.standing} />
        </span>
      ) : null}
    </>
  );
}
