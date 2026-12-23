import type { PhaseDef } from "./phases";

/** In display order: lists of round types are built from this. */
export const ROUND_TYPE_IDS = ["hld", "lld"] as const;
export type Track = (typeof ROUND_TYPE_IDS)[number];

/** A "code" round has a code file, a compiler and a Run button beside the board. */
export type WorkArea = "board" | "code";

export interface RoundType {
  id: Track;
  label: string;
  title: string;
  workArea: WorkArea;
  steps: readonly PhaseDef[];
  baseMinutes: number;
  /** Minutes before the end at which the interviewer introduces the extension. */
  extensionLeadMinutes: number;
  /** The brief section the extension is chosen from. */
  extensionSection: string;
}

export const ROUND_TYPES: Readonly<Record<Track, RoundType>> = {
  hld: {
    id: "hld",
    label: "HLD",
    title: "High-level design",
    workArea: "board",
    // The five-step HLD delivery order: requirements first, numbers only inside the deep dives where one decides something.
    steps: [
      { id: "requirements", label: "Requirements", baseMinutes: 5, goal: "3 core functional requirements; non-functional ones each with a number or a rule; scale as numbers" },
      { id: "entities", label: "Core entities", baseMinutes: 2, goal: "The few nouns the API and the storage revolve around" },
      { id: "api", label: "API", baseMinutes: 5, goal: "The external endpoints with request, response and status codes" },
      {
        id: "design",
        label: "High-level design",
        baseMinutes: 13,
        goal: "Boxes and arrows that meet the functional requirements; walk one request through every box, cache miss included",
      },
      {
        id: "deep_dives",
        label: "Deep dives",
        baseMinutes: 20,
        goal: "One per hard non-functional requirement; math only where a number decides something; then the curveball",
        passNeeds: "one",
      },
    ],
    baseMinutes: 45,
    extensionLeadMinutes: 10,
    extensionSection: "Curveballs",
  },
  lld: {
    id: "lld",
    label: "LLD",
    title: "Low-level design in C++",
    workArea: "code",
    // The candidate's own seven-step machine-coding method.
    steps: [
      { id: "clarify", label: "Clarify", baseMinutes: 5, goal: "Requirements, failure and ordering questions, what is out of scope", codeScope: "step" },
      { id: "entities", label: "Entities", baseMinutes: 10, goal: "Nouns sorted into class, enum, field or not stored; find the hidden noun", codeScope: "step" },
      { id: "behaviour", label: "Behaviour", baseMinutes: 10, goal: "Methods, states and the transition table", codeScope: "step" },
      { id: "skeleton", label: "Skeleton", baseMinutes: 10, goal: "Classes and signatures that compile", codeScope: "file" },
      { id: "thin_slice", label: "Thin slice", baseMinutes: 15, goal: "One happy path running end to end from main()", codeScope: "file" },
      { id: "fill_out", label: "Fill out", baseMinutes: 25, goal: "Every requirement and edge case, with scenarios in main()", codeScope: "file" },
      // The extension is done only when the demo runs after the change, not when the new requirement is restated.
      { id: "extend", label: "Extension", baseMinutes: 15, goal: "The new requirement, then the demo", passNeeds: "all", codeScope: "file" },
    ],
    baseMinutes: 90,
    extensionLeadMinutes: 15,
    extensionSection: "Extensions",
  },
};

export function hasCode(track: Track): boolean {
  return ROUND_TYPES[track].workArea === "code";
}

export function isTrack(value: unknown): value is Track {
  return (ROUND_TYPE_IDS as readonly unknown[]).includes(value);
}

/** One fact of every round type, as the table that per-type lookups read. */
export function byTrack<T>(fact: (type: RoundType) => T): Record<Track, T> {
  return Object.fromEntries(ROUND_TYPE_IDS.map((id) => [id, fact(ROUND_TYPES[id])])) as Record<Track, T>;
}
