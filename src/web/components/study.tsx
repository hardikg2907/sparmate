import { useState, type MouseEvent, type ReactNode } from "react";
import type { Mode, Track } from "../../shared/phases";
import { hasCode } from "../../shared/roundTypes";
import { MODE_LABEL, TRACK_TITLE } from "../lib/format";
import { CodeIcon, CompassIcon, InfoIcon, MicIcon, NetworkIcon } from "./icons";
import { Segmented, TooltipContent, TooltipRoot, TooltipTrigger, cn } from "./ui";

export const GUIDED_HINT = "Step by step, with feedback and hints, no timer pressure. The problem always comes back as a redo.";
export const INTERVIEW_HINT = "A timed round. The interviewer answers questions and pushes deeper, and gives no hints. Scored at the end.";

/** An ⓘ that explains a term on hover or focus, so the surface stays free of the explanation. */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // A tooltip closes on a press and never opens on touch. This one holds text found nowhere else, so a press opens it.
  const openOnPress = (event: MouseEvent) => {
    event.preventDefault();
    setOpen(true);
  };
  return (
    <TooltipRoot open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild onPointerDown={(event) => event.preventDefault()} onClick={openOnPress}>
        <button
          type="button"
          aria-label={label}
          className="relative inline-flex rounded-full text-faint transition-colors after:absolute after:-inset-1 hover:text-foreground focus-visible:text-foreground max-sm:after:-inset-[13px]"
        >
          <InfoIcon size={14} />
        </button>
      </TooltipTrigger>
      <TooltipContent>
        <span>{children}</span>
      </TooltipContent>
    </TooltipRoot>
  );
}

export function TrackIcon({ track, size = 14 }: { track: Track; size?: number }) {
  return hasCode(track) ? <CodeIcon size={size} /> : <NetworkIcon size={size} />;
}

export function ModeIcon({ mode, size = 14, className }: { mode: Mode; size?: number; className?: string }) {
  return mode === "guided" ? <CompassIcon size={size} className={className} /> : <MicIcon size={size} className={className} />;
}

/** The track name as a small pill with its icon. */
export function TrackChip({ track, onMesh }: { track: Track; onMesh?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-meta font-semibold ring-1 ring-inset",
        onMesh ? "bg-white/10 text-foreground ring-white/25" : "bg-muted text-muted-foreground ring-border-strong/50",
      )}
    >
      <TrackIcon track={track} size={13} />
      {TRACK_TITLE_SHORT[track]}
    </span>
  );
}

export const TRACK_TITLE_SHORT: Record<Track, string> = { hld: "System design", lld: "Machine coding" };
export { TRACK_TITLE };

export function ModeSwitch({ value, onChange, disabled }: { value: Mode; onChange: (mode: Mode) => void; disabled?: boolean }) {
  return (
    <Segmented
      label="Mode"
      value={value}
      disabled={disabled}
      className="flex w-full [&>*]:flex-1 [&>*]:justify-center"
      options={[
        { value: "interview", label: MODE_LABEL.interview, icon: <MicIcon size={14} />, title: INTERVIEW_HINT },
        { value: "guided", label: MODE_LABEL.guided, icon: <CompassIcon size={14} />, title: GUIDED_HINT },
      ]}
      onChange={onChange}
    />
  );
}

/** Label over value in its own slot, in a row of slots divided by a hairline. Nothing is joined with dots. */
export function Facts({ items, className, onMesh }: { items: { label: ReactNode; value: ReactNode }[]; className?: string; onMesh?: boolean }) {
  return (
    <dl
      className={cn(
        "grid w-full auto-cols-fr grid-flow-col divide-x divide-border rounded-xl sm:inline-grid sm:w-auto sm:auto-cols-auto",
        onMesh ? "mesh-tile" : "bg-sunken ring-1 ring-inset ring-border",
        className,
      )}
    >
      {items.map((item, index) => (
        <div key={index} className="min-w-0 px-3 py-3 sm:px-5 sm:py-3.5">
          <dt className="text-meta text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 flex items-center gap-2 text-body font-semibold text-foreground sm:text-lead">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
