export const LEVEL_IDS = ["junior", "mid", "senior", "staff"] as const;
export type LevelId = (typeof LEVEL_IDS)[number];

export const DEFAULT_LEVEL: LevelId = "mid";

export interface LevelConfig {
  id: LevelId;
  /** Short name shown in Settings, History and scorecards. */
  label: string;
  /** Equivalent industry titles shown quietly under the label. */
  subtitle: string;
  /** One-sentence explanation of how the app behaves at this level. */
  summary: string;
  /** Verdict headline label at the chosen bar. */
  targetLabel: string;
  /** Verdict label one tier above the chosen bar. */
  stretchLabel: string;
  /** Verdict label one tier below the chosen bar, or null when there is no lower tier. */
  belowLabel: string | null;
  /** How many "Not yet" step checks in guided mode name a specific gap before switching to a count only. */
  namedChecks: number;
  /** Share of a step's checklist items that must be covered before a guided pass is allowed (clamped to at least 1). */
  passFloor: number;
  /** Failed nudges before the coach switches to a direct explanation. */
  coachNudges: number;
}

export const LEVELS: Readonly<Record<LevelId, Readonly<LevelConfig>>> = {
  junior: {
    id: "junior",
    label: "Junior",
    subtitle: "New grad · SDE-1",
    summary: "Focuses on working end-to-end design and clean code, with gentler pacing nudges and fundamentals-first coaching.",
    targetLabel: "Junior",
    stretchLabel: "Mid-level",
    belowLabel: null,
    namedChecks: 3,
    passFloor: 0.5,
    coachNudges: 1,
  },
  mid: {
    id: "mid",
    label: "Mid-level",
    subtitle: "SDE-2",
    summary: "Standard bar: you drive the core design, back key choices with rough numbers, and handle one solid deep dive and curveball.",
    targetLabel: "Mid-level",
    stretchLabel: "Senior",
    belowLabel: "Junior",
    namedChecks: 2,
    passFloor: 0.5,
    coachNudges: 2,
  },
  senior: {
    id: "senior",
    label: "Senior",
    subtitle: "SDE-3 · L5",
    summary: "Assumes fundamentals cold: you own the agenda, surface bottlenecks and failure modes early, and defend tradeoffs two levels deep.",
    targetLabel: "Senior",
    stretchLabel: "Staff+",
    belowLabel: "Mid-level",
    namedChecks: 2,
    passFloor: 0.65,
    coachNudges: 2,
  },
  staff: {
    id: "staff",
    label: "Staff+",
    subtitle: "L6+ · Principal",
    summary: "Peer design-review bar: open-ended framing, blast radius, migrations, operational reality, and aggressive simplification.",
    targetLabel: "Staff+",
    stretchLabel: "Principal",
    belowLabel: "Senior",
    namedChecks: 1,
    passFloor: 0.75,
    coachNudges: 2,
  },
};

export const LEVEL_LIST: readonly Readonly<LevelConfig>[] = LEVEL_IDS.map((id) => LEVELS[id]);

export function isLevelId(value: unknown): value is LevelId {
  return typeof value === "string" && (LEVEL_IDS as readonly string[]).includes(value);
}

/** Resolves a saved or optional level id, defaulting to Mid-level when absent or unknown. */
export function levelConfig(id?: LevelId | string | null): Readonly<LevelConfig> {
  return isLevelId(id) ? LEVELS[id] : LEVELS[DEFAULT_LEVEL];
}
