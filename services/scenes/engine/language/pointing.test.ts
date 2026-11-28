import { test } from "node:test";
import assert from "node:assert/strict";
import { compile } from "../core/compile.ts";
import { evaluate } from "../core/evaluate.ts";
import type { CompileContext, Resolved, SceneDoc, Value } from "../core/types.ts";
import { POINTING, POINTING_MODES, point, pointingMode, type PointingStyle } from "./pointing.ts";
import { featureEnabled } from "../core/features.ts";
const ctx = (on = true): CompileContext => ({ width: 800, height: 600, fps: 30, frames: 90, features: { pointing: on }, theme: { colors: { ink: "#111111", accent: "#cc5500" }, fonts: { body: "sans-serif", title: "sans-serif" }, moveFrames: 12, ease: "smooth" }, kits: [{ name: "test", behaviors: POINTING }] });
const doc = (mode: string): SceneDoc => ({ steps: [{ at: 0, enter: "none", add: [{ id: "subject", kind: "group", props: { x: 200, y: 200 } }, { id: "subject.shape", parent: "subject", kind: "path", props: { points: [-50, -40, 50, -40, 50, 40, -50, 40, -50, -40], stroke: "ink", strokeWidth: 6 } }, { id: "other", kind: "text", props: { x: 600, y: 400, text: "Context", size: 30 } }], set: { camera: { zoom: 1 } } }, { at: 15, play: [{ target: "subject", behavior: "point", args: { mode, text: "Detail" } }] }] });
const flat = (nodes: Resolved[]): Resolved[] => nodes.flatMap((n) => [n, ...flat(n.children)]);
for (const mode of POINTING_MODES) {
  test(`point ${mode} creates its distinct result`, () => {
    const scene = compile(doc(mode), ctx());
    const nodes = flat(evaluate(scene, 40));
    if (mode === "react") assert.equal(nodes.find((n) => n.id === "subject")!.props.scaleX, 1.06);
    if (mode === "dim") { assert.equal(nodes.find((n) => n.id === "other")!.props.opacity, 0.6); assert.equal(nodes.find((n) => n.id === "subject.shape")!.props.opacity, 1); }
    if (mode === "zoom") assert.ok(Number(nodes.find((n) => n.id === "camera")!.props.zoom) > 1);
    if (["pullout", "redraw", "label"].includes(mode)) {
      const copies = nodes.filter((n) => n.id.includes(".point"));
      assert.ok(copies.length);
      assert.ok(copies.every((n) => n.props.opacity === 1));
      assert.ok(flat(evaluate(scene, 14)).filter((n) => n.id.includes(".point")).every((n) => n.props.opacity === 0));
      if (mode === "redraw") assert.equal(copies[0]!.props.stroke, "#cc5500");
      if (mode === "label") assert.equal(copies[0]!.props.text, "Detail");
      if (mode === "pullout") assert.equal(copies[0]!.props.scaleX, 1.6);
    }
  });
  test(`point ${mode} off leaves the original scene intact`, () => {
    const input = doc(mode);
    const baseline = structuredClone(input); baseline.steps.pop();
    assert.deepEqual(compile(input, ctx(false)), compile(baseline, ctx(false)));
    assert.equal(featureEnabled("pointing", ctx(false).features), false);
  });
}
test("point mode comes from style and validates author input", () => {
  assert.equal(pointingMode(undefined, { mode: "pullout" }), "pullout");
  assert.throws(() => pointingMode("unknown"), /unknown pointing/);
});

// A kit whose point reads a style's own way of pointing, as a style's design does.
const styled = (style: PointingStyle): CompileContext => ({ ...ctx(), kits: [{ name: "test", behaviors: { point: (a) => point(a, style) } }] });
const labelled = (args: Record<string, Value>, withText = true): SceneDoc => ({
  steps: [
    { at: 0, enter: "none", add: [
      { id: "card", kind: "group", props: { x: 300, y: 250 } },
      { id: "card.box", parent: "card", kind: "path", props: { points: [-60, -30, 60, -30, 60, 30, -60, 30, -60, -30], stroke: "ink", strokeWidth: 4 } },
      ...(withText ? [{ id: "card.name", parent: "card", kind: "text", props: { text: "Queue", size: 28 } }] : []),
    ] },
    { at: 15, play: [{ target: "card", behavior: "point", args }] },
  ],
});
const copiesAt = (scene: ReturnType<typeof compile>, f: number) => flat(evaluate(scene, f)).filter((n) => n.id.includes(".point"));

test("point label on a group writes the words of the text inside it", () => {
  const copies = copiesAt(compile(labelled({ mode: "label" }), ctx()), 40);
  assert.equal(copies.length, 1);
  assert.equal(copies[0]!.kind, "text");
  assert.equal(copies[0]!.props.text, "Queue");
});

test("a style's label way falls back to redraw when the target has no words", () => {
  const copies = copiesAt(compile(labelled({}, false), styled({ mode: "label", color: "accent" })), 40);
  assert.ok(copies.length);
  assert.ok(copies.every((n) => n.kind === "path" && n.props.stroke === "#cc5500"));
  // With words, the same style labels.
  assert.equal(copiesAt(compile(labelled({}), styled({ mode: "label" })), 40)[0]!.props.text, "Queue");
});

test("an explicit label with nothing to write is an error, not a quiet redraw", () => {
  assert.throws(() => compile(labelled({ mode: "label" }, false), ctx()), /point label needs text=/);
  assert.throws(() => compile(labelled({ mode: "label" }, false), styled({ mode: "label" })), /point label needs text=/);
});

test("pullout grows by the style's grow unless the author gives one", () => {
  const scale = (args: Record<string, Value>, style: PointingStyle) => copiesAt(compile(labelled(args, false), styled(style)), 40)[0]!.props.scaleX;
  assert.equal(scale({}, { mode: "pullout", grow: 2.2 }), 2.2);
  assert.equal(scale({ grow: 1.3 }, { mode: "pullout", grow: 2.2 }), 1.3);
  assert.equal(scale({}, { mode: "pullout" }), 1.6);
});
