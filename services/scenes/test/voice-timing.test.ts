import assert from "node:assert/strict";
import { test } from "node:test";
import { fitToPauses, speechOf, spread, spreadAtPauses } from "../src/voice.ts";
import type { Word } from "../src/scene.ts";

const ordered = (words: Word[]) => words.every((w, i) => w.end > w.start && (i === 0 || w.start >= words[i - 1]!.end - 1e-6));
const at = (words: Word[], text: string) => words.find((w) => w.text === text)!;

test("ffmpeg's quiet is read as the speech's start, its length, and the pauses inside it", () => {
  const log = ["silence_start: 0", "silence_end: 0.30 | silence_duration: 0.30", "silence_start: 1.20", "silence_end: 1.50 | silence_duration: 0.30", "silence_start: 2.80"].join("\n");
  assert.deepEqual(speechOf(log, 3), { start: 0.3, seconds: 2.5, pauses: [{ start: 1.2, end: 1.5 }] });
  assert.deepEqual(speechOf("", 2), { start: 0, seconds: 2, pauses: [] }, "no quiet heard: all of it is speech");
});

test("with no word times, the estimate is held to the pauses heard after clause ends, and a pause far from one is left alone", () => {
  const words = ["One", "lever", "turns,", "and", "the", "load", "lifts."];
  const held = spreadAtPauses(words, 3, [{ start: 1.2, end: 1.6 }]);
  assert.equal(at(held, "turns,").end, 1.2);
  assert.equal(at(held, "and").start, 1.6);
  assert.ok(Math.abs(held.at(-1)!.end - 3) < 1e-3);
  assert.ok(ordered(held));
  // A short quiet inside a clause (a stop consonant) is not a clause end: the words keep their estimate.
  assert.deepEqual(spreadAtPauses(["A", "stiff", "bar", "turns."], 2, [{ start: 0.5, end: 0.6 }]), spread(["A", "stiff", "bar", "turns."], 0, 2));
});

test("word times are fitted to the pauses at their edges, never cut at a pause inside a word", () => {
  const words: Word[] = [
    { text: "push", start: 0.1, end: 0.6 },
    { text: "down,", start: 0.65, end: 1.15 },
    { text: "kg", start: 1.7, end: 2.6 },
  ];
  const fitted = fitToPauses(words, [{ start: 1.0, end: 1.6 }, { start: 2.0, end: 2.2 }], 2.7);
  assert.equal(fitted[0]!.start, 0, "the first word starts with the speech");
  assert.equal(at(fitted, "down,").end, 1.0, "a word running into a pause ends where it starts");
  assert.equal(at(fitted, "kg").start, 1.6, "a word starting just after a pause starts where it ends");
  assert.equal(at(fitted, "kg").end, 2.7, "the last word ends with the speech");
  assert.ok(ordered(fitted));
});
