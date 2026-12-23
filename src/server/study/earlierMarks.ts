import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import type { Problem } from "../../shared/problem";
import type { ProblemProgress } from "../../shared/types";
import { writeFileAtomic } from "../engine/fsutil";
import type { Logger } from "../engine/log";
import { resolveInside } from "./files";
import { findBullet } from "./tracker";

export interface EarlierMark {
  progress: ProblemProgress;
  /** Newest date noted beside the mark, or null when none was. */
  date: string | null;
}

export type EarlierMarks = ReadonlyMap<string, EarlierMark>;

const FileSchema = z.object({
  version: z.literal(1),
  marks: z.record(
    z.string(),
    z.object({
      progress: z.enum(["partly", "done"]),
      date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable(),
    }),
  ),
});

const isMissing = (err: unknown) => (err as NodeJS.ErrnoException).code === "ENOENT";

/**
 * Marks of problems practised outside the app, taken once from the study folder's TRACKER.md and then kept in the data
 * folder, so later edits of the tracker change nothing. The tracker itself is only read. No failure here stops a start.
 */
export async function loadEarlierMarks(dataDir: string, studyDir: string, problems: readonly Problem[], log: Logger): Promise<EarlierMarks> {
  const file = join(dataDir, "earlier-marks.json");
  try {
    return new Map(Object.entries(FileSchema.parse(JSON.parse(await readFile(file, "utf8"))).marks));
  } catch (err) {
    if (!isMissing(err)) {
      log.warn("Could not read earlier-marks.json", err);
      return new Map();
    }
  }

  // Without problems nothing can match, and saving that result would end the import with every mark lost.
  if (problems.length === 0) return new Map();

  const marks = new Map<string, EarlierMark>();
  try {
    const tracker = await readFile(await resolveInside(studyDir, "TRACKER.md"), "utf8");
    for (const { meta, custom } of problems) {
      if (custom || !meta.tracker) continue;
      const bullet = findBullet(tracker, meta.tracker.section, meta.tracker.bullet);
      if (!bullet || bullet.mark === "[ ]") continue;
      marks.set(meta.id, { progress: bullet.mark === "[x]" ? "done" : "partly", date: newestDate(bullet.suffix) });
    }
  } catch (err) {
    if (!isMissing(err)) log.warn("Could not read TRACKER.md", err);
    return new Map();
  }

  try {
    await writeFileAtomic(file, JSON.stringify({ version: 1, marks: Object.fromEntries(marks) }, null, 2));
  } catch (err) {
    log.warn("Could not write earlier-marks.json", err);
  }
  return marks;
}

function newestDate(text: string | null): string | null {
  return (
    text
      ?.match(/\b\d{4}-\d{2}-\d{2}\b/g)
      ?.sort()
      .at(-1) ?? null
  );
}
