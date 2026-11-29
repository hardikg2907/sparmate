import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { initStudyKit, isDirectoryEmpty } from "./kit";

const here = dirname(fileURLToPath(import.meta.url));
const templateDir = resolve(here, "..", "..", "..", "study-kit");

describe("study kit creation", () => {
  it("populates an empty study directory with the tracker, the review log and the compiler flags only", async () => {
    const studyDir = await mkdtemp(join(tmpdir(), "ir-kit-empty-"));
    try {
      expect(await isDirectoryEmpty(studyDir)).toBe(true);
      const res = await initStudyKit({ studyDir, templateDir });
      expect(res.created).toEqual(["TRACKER.md", "REVIEW.md", "lld/compile_flags.txt"]);
      expect(existsSync(join(studyDir, "TRACKER.md"))).toBe(true);
      expect(existsSync(join(studyDir, "REVIEW.md"))).toBe(true);
      expect(existsSync(join(studyDir, "lld", "compile_flags.txt"))).toBe(true);
      expect((await readdir(studyDir)).sort()).toEqual(["REVIEW.md", "TRACKER.md", "lld"]);
    } finally {
      await rm(studyDir, { recursive: true, force: true });
    }
  });

  it("does not overwrite or create files if directory is not empty", async () => {
    const studyDir = await mkdtemp(join(tmpdir(), "ir-kit-nonempty-"));
    try {
      const existingFile = join(studyDir, "MY_NOTES.md");
      await writeFile(existingFile, "already here\n");
      const res = await initStudyKit({ studyDir, templateDir });
      expect(res.created).toEqual([]);
      expect(existsSync(join(studyDir, "TRACKER.md"))).toBe(false);
    } finally {
      await rm(studyDir, { recursive: true, force: true });
    }
  });
});
