import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DEFAULT_LEVEL, levelConfig, type LevelId } from "../../shared/levels";
import { phasesFor, phasePlan, EXTENSION_LEAD_MINUTES, type Mode, type Track } from "../../shared/phases";
import { requiredSections } from "../../shared/problem";

export class PromptError extends Error {
  override name = "PromptError";
}

const PLACEHOLDER = /\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g;

/**
 * Plain `{{name}}` replacement. Unknown names are checked against the template before anything is replaced,
 * so braces inside an inserted value (a brief, a C++ snippet) can never be mistaken for a placeholder.
 */
export function renderPrompt(template: string, vars: Readonly<Record<string, string>>, name = "prompt"): string {
  const unknown = new Set<string>();
  for (const m of template.matchAll(PLACEHOLDER)) {
    const key = m[1] ?? "";
    if (!Object.hasOwn(vars, key)) unknown.add(key);
  }
  if (unknown.size > 0) {
    throw new PromptError(`Unknown placeholder in ${name}: ${[...unknown].map((n) => `{{${n}}}`).join(", ")}`);
  }
  return template.replace(PLACEHOLDER, (_m, key: string) => vars[key] ?? "");
}

export const COMMON_VARS = ["date", "problem_title", "track", "mode", "duration_min", "candidate_profile", "level_id", "target_level", "stretch_level", "below_level"] as const;

/** Each prompt file and the variables it may use, besides the common ones. */
export const PROMPT_VARS = {
  "interviewer-hld": ["problem_brief", "extension_minute", "phase_plan"],
  "interviewer-lld": ["problem_brief", "extension_minute", "phase_plan"],
  "guide-hld": ["problem_brief", "phase_plan", "focus", "chat_voice"],
  "guide-lld": ["problem_brief", "phase_plan", "focus", "chat_voice"],
  "tester-lld": ["problem_brief"],
  "judge-hld": ["problem_brief", "rubric"],
  "judge-lld": ["problem_brief", "rubric"],
  coach: ["problem_brief", "teaching_md", "scorecard_json", "chat_voice"],
  scribe: ["teaching_md", "max_ops"],
  "brief-writer": ["section_list", "example_problem"],
  "brief-checker": ["example_problem"],
  checker: [],
  "drill-grader": [],
  "drill-follow-up": [],
} as const;

export type PromptName = keyof typeof PROMPT_VARS;
export type PromptVars = Record<(typeof COMMON_VARS)[number], string> & Record<string, string>;

/** Which section of `content/levels/<level>.md` calibrates each prompt. */
export const LEVEL_PROMPT_SECTION: Partial<Record<PromptName, string>> = {
  "interviewer-hld": "Interviewer (HLD)",
  "interviewer-lld": "Interviewer (LLD)",
  "guide-hld": "Guide (HLD)",
  "guide-lld": "Guide (LLD)",
  coach: "Coach",
  "brief-writer": "Brief writer",
  "drill-grader": "Drills",
  "drill-follow-up": "Drills",
};

const LEVEL_RUBRIC_SECTION: Partial<Record<PromptName, string>> = {
  "judge-hld": "Rubric (HLD)",
  "judge-lld": "Rubric (LLD)",
};

export const REQUIRED_LEVEL_SECTIONS = [
  "Interviewer (HLD)",
  "Interviewer (LLD)",
  "Guide (HLD)",
  "Guide (LLD)",
  "Rubric (HLD)",
  "Rubric (LLD)",
  "Coach",
  "Drills",
  "Brief writer",
] as const;

const ORDINALS: Record<number, string> = { 1: "first", 2: "second", 3: "third" };

/** Splits a level calibration markdown file into a map of `## Heading` -> trimmed body. */
export function parseLevelSections(markdown: string): Record<string, string> {
  const sections: Record<string, string> = {};
  let current: string | null = null;
  let lines: string[] = [];
  const flush = () => {
    if (current !== null) sections[current] = lines.join("\n").trim();
  };
  for (const line of markdown.split(/\r?\n/)) {
    const match = /^##\s+(.+?)\s*$/.exec(line);
    if (match?.[1]) {
      flush();
      current = match[1];
      lines = [];
    } else if (current !== null) {
      lines.push(line);
    }
  }
  flush();
  return sections;
}

function levelDerivedVars(levelId: string | undefined, guidance: string): Record<string, string> {
  const cfg = levelConfig(levelId);
  const namedChecksOrdinal = ORDINALS[cfg.namedChecks] ?? String(cfg.namedChecks);
  const coachNudgesPhrase = cfg.coachNudges === 1 ? "one nudge doesn't" : "two nudges don't";
  const belowVerdictRule =
    cfg.belowLabel !== null
      ? `- \`verdict.below\`: the call at the ${cfg.belowLabel} bar, from the rubric's third column. \`verdict.belowLevel\` is "${cfg.belowLabel}", written exactly like that. Always give both.`
      : `- \`verdict.below\` and \`verdict.belowLevel\`: there is no level below ${cfg.targetLabel}, so leave both out.`;
  const belowSummaryRule =
    cfg.belowLabel !== null
      ? ` When the ${cfg.targetLabel} call is lean_no_hire or no_hire, end the summary with one sentence that gives the ${cfg.belowLabel} call and the main reason for it, for example "At ${cfg.belowLabel} this is a hire: your design met the requirements, and depth was the gap."`
      : "";
  return {
    level_guidance: guidance,
    named_checks_ordinal: namedChecksOrdinal,
    coach_nudges_phrase: coachNudgesPhrase,
    below_verdict_rule: belowVerdictRule,
    below_summary_rule: belowSummaryRule,
  };
}

function rubricVars(levelId: string | undefined, rubricGuidance: string): Record<string, string> {
  const cfg = levelConfig(levelId);
  return {
    target_level: cfg.targetLabel,
    stretch_level: cfg.stretchLabel,
    below_level: cfg.belowLabel ?? "",
    below_column_header: cfg.belowLabel ?? "Lower level (unused)",
    below_rubric_note:
      cfg.belowLabel !== null
        ? `The ${cfg.belowLabel} column uses the same scores, which measure against the ${cfg.targetLabel} bar. A 2 there means short of ${cfg.targetLabel}, which is often enough for ${cfg.belowLabel}.`
        : `There is no level below ${cfg.targetLabel}, so ignore the third column and leave \`verdict.below\` and \`verdict.belowLevel\` out.`,
    rubric_level_guidance: rubricGuidance,
  };
}

export class PromptLoader {
  constructor(
    private readonly contentDir: string,
    private readonly studyRoot: string,
  ) {}

  /** Read fresh on every role start so edited prompt files apply without a restart. */
  async template(name: PromptName): Promise<string> {
    return this.readContent(join("prompts", `${name}.md`), `prompt file content/prompts/${name}.md`);
  }

  async levelSections(level: LevelId): Promise<Record<string, string>> {
    const raw = await this.readContent(join("levels", `${level}.md`), `level calibration file content/levels/${level}.md`);
    return parseLevelSections(raw);
  }

  async render(name: PromptName, vars: PromptVars): Promise<string> {
    const allowed = new Set<string>([...COMMON_VARS, ...PROMPT_VARS[name]]);
    const scoped: Record<string, string> = {};
    for (const [k, v] of Object.entries(vars)) if (allowed.has(k)) scoped[k] = v;

    const cfg = levelConfig(scoped.level_id);
    const promptSection = LEVEL_PROMPT_SECTION[name];
    const rubricSection = LEVEL_RUBRIC_SECTION[name];
    const sections = promptSection || rubricSection ? await this.levelSections(cfg.id) : {};

    const guidance = promptSection ? sections[promptSection] : "";
    if (promptSection && !guidance) {
      throw new PromptError(`Missing section "## ${promptSection}" in content/levels/${cfg.id}.md`);
    }
    Object.assign(scoped, levelDerivedVars(cfg.id, guidance ?? ""));

    // The rubric is inserted as a value, so its own level placeholders need filling before it goes in.
    if (scoped.rubric !== undefined) {
      const rubricGuidance = rubricSection ? sections[rubricSection] : "";
      if (rubricSection && !rubricGuidance) {
        throw new PromptError(`Missing section "## ${rubricSection}" in content/levels/${cfg.id}.md`);
      }
      scoped.rubric = renderPrompt(scoped.rubric, rubricVars(cfg.id, rubricGuidance ?? ""), "rubric");
    }
    // The study folder's TEACHING.md is the learner's own copy and can lag behind, so the chat writing rules ship with the app.
    if ((PROMPT_VARS[name] as readonly string[]).includes("chat_voice")) scoped.chat_voice = await this.readContent("voice.md", "content/voice.md");
    return renderPrompt(await this.template(name), scoped, `content/prompts/${name}.md`);
  }

  async candidateProfile(): Promise<string> {
    try {
      return await readFile(join(this.studyRoot, "ABOUT_ME.md"), "utf8");
    } catch {
      return this.readContent("candidate.example.md", "content/candidate.example.md");
    }
  }

  rubric(track: Track): Promise<string> {
    return this.readContent(join("rubrics", `${track}.md`), `content/rubrics/${track}.md`);
  }

  async teachingMd(): Promise<string> {
    try {
      return await readFile(join(this.studyRoot, "TEACHING.md"), "utf8");
    } catch {
      throw new PromptError("TEACHING.md is missing from the study folder");
    }
  }

  private async readContent(relative: string, label: string): Promise<string> {
    try {
      return await readFile(join(this.contentDir, relative), "utf8");
    } catch {
      throw new PromptError(`Missing ${label}`);
    }
  }
}

export function formatPhasePlan(track: Track, durationMin: number): string {
  const plan = phasePlan(track, durationMin);
  return phasesFor(track)
    .map((p, i) => `- ${p.label}: about ${plan[i]?.minutes ?? p.baseMinutes} min — ${p.goal}`)
    .join("\n");
}

/** The guide's focus paragraph for a round on one gap; empty for every other round. */
export function focusText(focus: { title: string; goodLooksLike: string } | null, stepLabel: string | null = null): string {
  if (!focus) return "";
  const step = stepLabel
    ? ` The gap belongs to the ${stepLabel} step: the gap counts as practised when that step passes with no "I'm stuck" on it, so judge that step by the same evidence rules as any other.`
    : "";
  return [
    `**Focus for this session.** He came back to practise one gap from an earlier round on this problem: "${focus.title}". The session is short, about 20 minutes. Run the steps as usual, but steer each one toward this gap, and spend your teaching on it.${step} What good looks like, in the judge's words:`,
    "",
    `> ${focus.goodLooksLike.replace(/\n+/g, " ")}`,
    "",
    "Judge his steps against that standard before any other. When he handles it well, say so and stop drilling it.",
  ].join("\n");
}

export function extensionMinute(track: Track, durationMin: number): number {
  return durationMin - EXTENSION_LEAD_MINUTES[track];
}

export function sectionList(track: Track): string {
  return requiredSections(track)
    .map((s) => `## ${s}`)
    .join("\n");
}

export function commonVars(input: {
  date: string;
  problemTitle: string;
  track: Track;
  mode: Mode;
  durationMin: number;
  candidateProfile: string;
  level?: LevelId;
}): Record<(typeof COMMON_VARS)[number], string> {
  const cfg = levelConfig(input.level ?? DEFAULT_LEVEL);
  return {
    date: input.date,
    problem_title: input.problemTitle,
    track: input.track,
    mode: input.mode,
    duration_min: String(input.durationMin),
    candidate_profile: input.candidateProfile,
    level_id: cfg.id,
    target_level: cfg.targetLabel,
    stretch_level: cfg.stretchLabel,
    below_level: cfg.belowLabel ?? "",
  };
}
