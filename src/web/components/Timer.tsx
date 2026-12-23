import { useEffect, useState } from "react";
import { formatClock } from "../lib/format";
import { shortClock } from "./PlanTrack";
import { cn } from "./ui";

const FIVE_MINUTES = 5 * 60_000;

/**
 * The round's clock. A timed round shows the time left; any other round has no limit, so only a screen reader is
 * offered the elapsed time here and the header shows it elsewhere.
 */
export function Timer({ timed, roundMs, durationMs, className }: { timed: boolean; roundMs: number; durationMs: number; className?: string }) {
  const remaining = Math.max(0, durationMs - roundMs);
  const level = !timed ? "ok" : remaining <= 0 ? "over" : remaining < FIVE_MINUTES ? "low" : "ok";

  // The countdown itself is silent for screen readers; only the two moments that matter are spoken.
  const [spoken, setSpoken] = useState("");
  useEffect(() => {
    if (level === "low") setSpoken("Five minutes left.");
    else if (level === "over") setSpoken("Time is up.");
    else setSpoken("");
  }, [level]);

  return (
    <>
      <span
        role="timer"
        aria-live="off"
        aria-label={timed ? `Time left ${formatClock(remaining)}` : `Elapsed ${formatClock(roundMs)}`}
        className={cn(
          "whitespace-nowrap text-ui tabular-nums",
          level === "over" ? "text-destructive" : level === "low" ? "text-warning" : "text-muted-foreground",
          timed ? className : "sr-only",
        )}
      >
        {!timed ? shortClock(roundMs) : level === "over" ? "Time is up" : `${shortClock(remaining)} left`}
      </span>
      <span className="sr-only" role="status">
        {spoken}
      </span>
    </>
  );
}
