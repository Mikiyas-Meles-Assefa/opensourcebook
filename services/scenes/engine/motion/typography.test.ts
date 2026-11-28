import { test } from "node:test";
import assert from "node:assert/strict";
import { compile } from "../core/compile.ts";
import { evaluate } from "../core/evaluate.ts";
import type { CompileContext, Resolved } from "../core/types.ts";
import { TYPOGRAPHY } from "./typography.ts";
import { keywordSteps, parseKeywords, readableKeywordColor, selectKeywords } from "../language/keywords.ts";
import { featureEnabled } from "../core/features.ts";
const ctx = (on = true): CompileContext => ({ width: 800, height: 600, fps: 30, frames: 90, words: [{ start: 0 }, { start: 0.5 }, { start: 1 }], features: { movingType: on }, theme: { colors: {}, fonts: { body: "sans-serif", title: "sans-serif" }, moveFrames: 12, ease: "smooth" }, kits: [{ name: "test", behaviors: TYPOGRAPHY }] });
const flat = (nodes: Resolved[]): Resolved[] => nodes.flatMap((n) => [n, ...flat(n.children)]);
for (const behavior of ["split", "slide", "scale", "count"]) test(`${behavior} runs on and off`, () => {
  for (const on of [true, false]) {
    const c = ctx(on);
    const scene = compile({ steps: [{ at: 0, enter: "none", add: [{ id: "words", kind: "text", props: { text: behavior === "count" ? "0" : "Clear moving words", size: 30, x: 200, y: 200 } }] }, { at: 10, play: [{ behavior, target: "words", args: { to: 100, frames: 12, unit: "%" } }] }] }, c);
    const nodes = flat(evaluate(scene, 40));
    assert.equal(featureEnabled("movingType", c.features), on);
    if (behavior === "count") assert.equal(nodes[0]!.props.text, on ? "100%" : "100");
    else if (!on) { assert.equal(nodes.length, 1); assert.equal(nodes[0]!.props.text, "Clear moving words"); }
    else if (behavior === "scale") { assert.equal(flat(evaluate(scene, 10))[0]!.props.scaleX, 0.7); assert.equal(nodes[0]!.props.scaleX, 1); }
    else {
      assert.equal(nodes.filter((n) => n.id !== "words").map((n) => n.props.text).join(" "), "Clear moving words");
      assert.equal(flat(evaluate(scene, 9))[0]!.props.text, "Clear moving words");
      assert.ok(flat(evaluate(scene, 9)).slice(1).every((n) => n.props.opacity === 0));
      assert.ok(nodes.slice(1).every((n) => n.props.opacity === 1));
    }
  }
});
test("line splitting and fractional count durations settle on integer frames", () => {
  for (const behavior of ["split", "slide", "count"]) {
    const scene = compile({ steps: [{ at: 0, enter: "none", add: [{ id: "t", kind: "text", props: { text: "First\nSecond", size: 30 } }], play: [{ behavior, target: "t", args: { by: "line", frames: 5.5, to: 12.5, decimals: 1, unit: " kg" } }] }] }, ctx());
    assert.ok(scene.tracks.every((t) => t.keys.every((k) => Number.isInteger(k.at))));
    if (behavior === "count") assert.equal(flat(evaluate(scene, 6))[0]!.props.text, "12.5 kg");
    else assert.equal(scene.nodes.length, 3);
  }
});
const lettering = { font: "serif", size: 32, weight: 700, color: "#bbbbbb", alternatives: ["#111111"], backgrounds: ["#ffffff"] };
test("inline emphasis preserves clean narration and exact word anchors, including Unicode", () => {
  assert.deepEqual(parseKeywords("A *clear idea* grows *larger*."), { text: "A clear idea grows larger.", keywords: [{ text: "clear idea", word: 1 }, { text: "larger", word: 4 }] });
  assert.equal(parseKeywords("A *clear* idea", { movingType: false }).keywords.length, 0);
  assert.equal(parseKeywords("A *clear* idea", { movingType: false }).text, "A clear idea");
  assert.equal(parseKeywords("Un *café* calme").keywords[0]!.word, 1);
  assert.equal(parseKeywords("At 10.5 [pause 1.5] *units*.").keywords[0]!.word, 2);
  assert.deepEqual(selectKeywords([{ text: "A" }, { text: "clear" }, { text: "clear" }], [2, "clear", 2, 99]), [{ word: 2, text: "clear" }, { word: 1, text: "clear" }]);
});
test("keywords use readable style lettering, write at spoken frame, persist until cut", () => {
  const c = ctx();
  assert.equal(readableKeywordColor(lettering).color, "#111111");
  const steps = keywordSteps([{ text: "Clear", word: 1 }], c, lettering, { x: 100, y: 100, w: 400, h: 100 });
  const scene = compile({ steps }, c);
  assert.equal(flat(evaluate(scene, 14))[0]!.props.drawn, 0);
  assert.equal(flat(evaluate(scene, 15))[0]!.props.drawn, 0);
  assert.equal(flat(evaluate(scene, 80))[0]!.props.drawn, 1);
  assert.equal(flat(evaluate(scene, 80))[0]!.props.font, "serif");
  assert.deepEqual(keywordSteps([{ text: "Clear", word: 1 }], ctx(false), lettering, { x: 0, y: 0, w: 0, h: 0 }), []);
  assert.throws(() => keywordSteps([{ text: "Clear", word: 9 }], c, lettering, { x: 0, y: 0, w: 400, h: 100 }), /spoken/);
  assert.throws(() => readableKeywordColor({ ...lettering, alternatives: [] }), /contrast/);
  assert.throws(() => keywordSteps([{ text: "Clear", word: 1 }], c, lettering, { x: 0, y: 0, w: 1, h: 100 }), /fit/);
});
