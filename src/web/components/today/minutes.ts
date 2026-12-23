import { BASE_MINUTES } from "../../../shared/phases";
import type { ProblemSummary, Settings } from "../../../shared/types";

export function minutesFor(track: ProblemSummary["track"], durations: Settings["durations"]): number {
  return durations[track] ?? BASE_MINUTES[track];
}
