import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadPrivacyGuard } from "../guard/privacy";
import { applyProposal, planProposal } from "./bookkeeping";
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

  it("takes a first notes file even though the kit has no notes folder", async () => {
    const studyDir = await mkdtemp(join(tmpdir(), "ir-kit-notes-"));
    try {
      await initStudyKit({ studyDir, templateDir });
      expect(existsSync(join(studyDir, "notes"))).toBe(false);
      const guard = await loadPrivacyGuard({ claudeJsonPath: join(studyDir, "none.json"), denylistPath: join(studyDir, "none.txt") });
      const proposal = await planProposal(
        studyDir,
        "s1",
        [
          {
            kind: "notes_create",
            path: "notes/c2-url-shortener.md",
            content: (await readFile(join(templateDir, "..", "content", "notes-template.md"), "utf8")).replace("<Topic ID> — <Topic name>", "C2 — URL Shortener"),
          },
        ],
        guard,
      );
      expect(proposal.ops[0]).toMatchObject({ blocked: null });
      const result = await applyProposal(studyDir, proposal, ["op-1"], guard);
      expect(result).toMatchObject({ applied: ["op-1"], failed: [] });
      expect(existsSync(join(studyDir, "notes", "c2-url-shortener.md"))).toBe(true);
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
