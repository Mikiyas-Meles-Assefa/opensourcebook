import { test } from "node:test";
import assert from "node:assert/strict";
import { compile } from "../core/compile.ts";
import { evaluate } from "../core/evaluate.ts";
import type { CompileContext, Resolved, SceneDoc } from "../core/types.ts";
import { POINTING, POINTING_MODES, pointingMode } from "./pointing.ts";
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
