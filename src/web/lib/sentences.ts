// A dot after one of these never ends a sentence, whatever follows it.
const ABBREVIATION = /(?:^|[\s("'])(?:e\.g|i\.e|etc|vs|cf|approx|incl)\.$/i;

/**
 * Where each sentence of a text ends. A dot inside code or a number is not an end, and neither is one that a lower-case
 * word follows, as in "a p99. under load".
 */
function sentenceEnds(text: string): number[] {
  const ends: number[] = [];
  let inCode = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char === "`") inCode = !inCode;
    if (inCode || !".!?".includes(char)) continue;
    let end = i + 1;
    while (end < text.length && /["'”’)\]*_]/.test(text[end]!)) end++;
    if (end < text.length && !/\s/.test(text[end]!)) continue;
    if (char === "." && ABBREVIATION.test(text.slice(0, i + 1))) continue;
    if (/^\s*\p{Ll}/u.test(text.slice(end))) continue;
    ends.push(end);
  }
  return ends;
}

/** The first `count` sentences of a text, and whatever follows them. */
export function splitAfterSentences(text: string, count: number): { head: string; rest: string } {
  const whole = text.trim();
  const end = sentenceEnds(whole)[count - 1];
  if (end === undefined) return { head: whole, rest: "" };
  return { head: whole.slice(0, end), rest: whole.slice(end).trim() };
}
