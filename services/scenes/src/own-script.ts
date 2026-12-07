/**
 * The person's own script ("Use my script"): the video says it word for word. The agent splits it into beats and never
 * changes a word: each beat's narration is the next piece of the script, and the beats together are the whole of it.
 * Words are compared as the voice says them, punctuation and capitals kept; only the spaces and line breaks between
 * them may differ, and the agent's own pause and key-word marks are not words.
 */
import { parseKeywords } from "../engine/language/keywords.ts";
import { readPauses, wordsOf } from "./script.ts";

/** The most characters a script may have: a long video's worth. */
export const SCRIPT_MAX_CHARS = 30_000;

/** The script as the words the voice says, read the way a beat's narration is read. */
export function scriptWords(script: string): string[] {
  return wordsOf(readPauses(parseKeywords(script.replace(/\s+/g, " ")).text).narration);
}

const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const quoted = (words: string[]) => `"${words.join(" ")}"`;
/** A few of the script's words from `at`, as the agent should send them. */
const from = (words: string[], at: number, n = 14) => `${quoted(words.slice(at, at + n))}${at + n < words.length ? "…" : ""}`;

/** What differs between the words sent and the script's words from `start`, said once, at the first difference. */
function difference(script: string[], start: number, sent: string[]): string | undefined {
  for (let i = 0; i < sent.length; i++) {
    const want = script[start + i];
    const got = sent[i]!;
    if (want === got) continue;
    if (want === undefined) return `the script ends before "${got}" (word ${i + 1} of it here): nothing comes after the script's last words, ${quoted(script.slice(-6))}`;
    if (plain(want) === plain(got) && plain(got)) return `"${got}" (word ${i + 1} here) is "${want}" in the script: its punctuation or capitals are changed`;
    if (script[start + i + 1] === got) return `the script's word "${want}" is left out before "${got}" (word ${i + 1} here)`;
    if (sent[i + 1] === want) return `"${got}" (word ${i + 1} here) is added: the script goes on with "${want}"`;
    return `"${got}" (word ${i + 1} here) is "${want}" in the script`;
  }
  return undefined;
}

const KEEP = "With the person's own script, every beat says the script's own words, punctuation kept, in order: split it into beats and change, add or drop no word.";

/**
 * Why a beat's narration is not the next piece of the script, or undefined when it is. `before` is the narration of
 * every beat ahead of it, in order: the beat starts where they end, so a beat moved or split again is checked where it sits.
 */
export function beatAgainstScript(script: string, before: string[], narration: string): string | undefined {
  const words = scriptWords(script);
  const start = before.reduce((n, s) => n + wordsOf(s).length, 0);
  const wrong = difference(words, start, wordsOf(narration));
  if (!wrong) return undefined;
  const here = start < words.length ? ` Where this beat sits (after ${start} of the script's ${words.length} words), it starts with ${from(words, start)}.` : ` The beats before it already say all ${words.length} of the script's words.`;
  return `its narration is not the script's: ${wrong}. ${KEEP}${here}`;
}

/** Why the beats, in order, are not the whole script, or undefined when they are. */
export function wholeAgainstScript(script: string, beats: { id: string; narration: string }[]): string | undefined {
  const words = scriptWords(script);
  let at = 0;
  for (const beat of beats) {
    const sent = wordsOf(beat.narration);
    const wrong = difference(words, at, sent);
    if (wrong) return `${beat.id}'s narration is not the script's next words: ${wrong}. ${KEEP} From ${beat.id} on, the script reads ${from(words, at)}.`;
    at += sent.length;
  }
  if (at < words.length) return `the beats say ${at} of the script's ${words.length} words; the rest is not said yet: ${from(words, at)}. ${KEEP}`;
  return undefined;
}
