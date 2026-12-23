const HEADING = /^(#{1,6})\s+\S/;
const BULLET = /^- \[( |~|x)\] (.*)$/;
const FENCE = /^\s*(```|~~~)/;
const RULE = /^---\s*$/;

export interface BulletMatch {
  mark: "[ ]" | "[~]" | "[x]";
  text: string;
  /** What follows " → " on the bullet line. */
  suffix: string | null;
}

/** Finds the one top-level bullet `bullet` in the section whose heading starts with `section`. Null when absent or ambiguous. */
export function findBullet(tracker: string, section: string, bullet: string): BulletMatch | null {
  const lines = tracker.split("\n");
  const range = findSection(lines, section);
  if (range === null) return null;
  const wanted = bullet.trim();
  const fenced = fenceMask(lines);
  const matches: BulletMatch[] = [];
  for (let i = range.start + 1; i < range.end; i++) {
    const match = fenced[i] ? null : BULLET.exec(lines[i] ?? "");
    if (!match) continue;
    const rest = match[2] ?? "";
    const arrow = rest.indexOf(" → ");
    const trailingArrow = arrow === -1 && rest.endsWith(" →");
    const text = (arrow !== -1 ? rest.slice(0, arrow) : trailingArrow ? rest.slice(0, -2) : rest).trim();
    if (text !== wanted) continue;
    const suffix = arrow !== -1 ? rest.slice(arrow + 3).trim() : "";
    matches.push({ mark: `[${match[1]}]` as BulletMatch["mark"], text, suffix: suffix === "" ? null : suffix });
  }
  return matches.length === 1 ? matches[0]! : null;
}

/**
 * A section runs from the heading to the next heading of the same or a higher level, or to a `---` line.
 * The heading matches when it starts with `section` (real headings carry emoji and status notes after the title).
 */
function findSection(lines: readonly string[], section: string): { start: number; end: number } | null {
  const wanted = section.trim();
  if (wanted === "" || !wanted.startsWith("#")) return null;
  const fenced = fenceMask(lines);

  const candidates: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (!fenced[i] && HEADING.test(line) && line.startsWith(wanted)) candidates.push(i);
  }
  // Two headings can share a prefix; an exact heading is the unambiguous answer.
  const exact = candidates.filter((i) => (lines[i] ?? "").trim() === wanted);
  const start = exact.length === 1 ? exact[0]! : candidates.length === 1 ? candidates[0]! : null;
  if (start === null) return null;

  const level = (HEADING.exec(lines[start] ?? "")?.[1] ?? "#").length;
  let end = start + 1;
  for (; end < lines.length; end++) {
    if (fenced[end]) continue;
    const line = lines[end] ?? "";
    if (RULE.test(line)) break;
    const heading = HEADING.exec(line);
    if (heading && (heading[1] ?? "").length <= level) break;
  }
  return { start, end };
}

/** True for every line inside a fenced code block, including the fence lines themselves. */
function fenceMask(lines: readonly string[]): boolean[] {
  const mask: boolean[] = new Array<boolean>(lines.length).fill(false);
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const marker = FENCE.exec(lines[i] ?? "")?.[1] ?? null;
    if (fence === null) {
      if (marker !== null) {
        fence = marker;
        mask[i] = true;
      }
    } else {
      mask[i] = true;
      if (marker === fence) fence = null;
    }
  }
  return mask;
}
