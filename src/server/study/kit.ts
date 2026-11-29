import { copyFile, mkdir, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";

export interface StudyKitOptions {
  studyDir: string;
  templateDir: string;
}

export async function isDirectoryEmpty(dir: string): Promise<boolean> {
  try {
    const entries = await readdir(dir);
    const visible = entries.filter((e) => e !== ".DS_Store");
    return visible.length === 0;
  } catch {
    return true;
  }
}

/** Populates an empty study folder with the starter tracker, review log and compiler flags. */
export async function initStudyKit(options: StudyKitOptions): Promise<{ created: string[] }> {
  const { studyDir, templateDir } = options;
  await mkdir(studyDir, { recursive: true });
  const empty = await isDirectoryEmpty(studyDir);
  if (!empty) {
    return { created: [] };
  }

  const files = ["TRACKER.md", "REVIEW.md", "lld/compile_flags.txt"];

  const created: string[] = [];
  for (const rel of files) {
    const src = join(templateDir, rel);
    const dest = join(studyDir, rel);
    await mkdir(dirname(dest), { recursive: true });
    await copyFile(src, dest);
    created.push(rel);
  }

  return { created };
}
