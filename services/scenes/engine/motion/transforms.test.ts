import assert from "node:assert/strict";
import { test } from "node:test";
import { compile } from "../core/compile.ts";
import { evaluate } from "../core/evaluate.ts";
import type { CompileContext, NodeSpec, Resolved, Scene, Value } from "../core/types.ts";
import { TRANSFORMS, transformName } from "./transforms.ts";

const ctx: CompileContext = { fps: 30, width: 800, height: 800, frames: 120, features: { transforms: true }, theme: { colors: { ink: "#111111" }, fonts: { title: "sans-serif", body: "sans-serif" }, moveFrames: 10, ease: "linear" } };
const path = (id: string, parent?: string, x = 0): NodeSpec => ({ id, kind: "path", parent, props: { points: [-20,-20,20,-20,20,20,-20,20,-20,-20], closed: 1, x, stroke: "ink" } });
const nodes = (): NodeSpec[] => [{ id: "g", kind: "group", props: { x: 100 } }, path("g.a", "g", -40), path("g.b", "g", 40), path("old"), path("next", undefined, 300), { id: "word", kind: "text", props: { text: "Before", x: 90 } }];
const prop = (scene: Scene, id: string, frame: number, key: string): Value | undefined => {
  const all = (ns: Resolved[]): Resolved[] => ns.flatMap((n) => [n, ...all(n.children)]);
  return all(evaluate(scene, frame)).find((n) => n.id === id)?.props[key];
};
const play = (behavior: string, target: string, args: Record<string, Value> = {}, features = ctx.features) => compile({ steps: [{ at: 0, add: nodes(), enter: "none" }, { at: 10, play: [{ behavior, target, args: { frames: 20, ...args } }] }] }, { ...ctx, features });

test("all transform verbs and aliases resolve", () => {
  for (const name of ["split", "merge", "liftOut", "unfold", "growFrom", "replaceInPlace", "buildUp", "takeApart", "eraseAndRedraw"]) assert.ok(TRANSFORMS[name]);
  for (const name of ["lift-out", "lift_out", "grow-from", "replace-in-place", "build-up", "take-apart", "erase-and-redraw"]) assert.ok(TRANSFORMS[transformName(name)]);
});
test("liftOut lifts a nested part and retains its geometry", () => {
  const s = play("liftOut", "g.a", { rise: 80, scale: 2 });
  assert.equal(prop(s, "g.a", 30, "y"), -80);
  assert.equal(prop(s, "g.a", 30, "scaleX"), 2);
  assert.equal(prop(s, "g.a", 10, "x"), -40);
});
test("unfold expands children from their group's origin", () => {
  const s = play("unfold", "g", { gap: 0 });
  assert.equal(prop(s, "g.a", 10, "x"), 0);
  assert.equal(prop(s, "g.a", 30, "x"), -40);
  assert.equal(prop(s, "g.b", 30, "opacity"), 1);
});
test("growFrom grows at an anchor and reaches its own location", () => {
  const s = play("grow-from", "next", { from: "g.a" });
  assert.equal(prop(s, "next", 10, "x"), 60);
  assert.equal(prop(s, "next", 10, "scaleX"), 0.01);
  assert.equal(prop(s, "next", 30, "x"), 300);
  assert.equal(prop(s, "next", 30, "scaleX"), 1);
});
test("replaceInPlace changes text at its existing anchor", () => {
  const s = play("replace-in-place", "word", { text: "After" });
  assert.equal(prop(s, "word", 30, "text"), "After");
  assert.equal(prop(s, "word", 30, "x"), 90);
  assert.equal(prop(s, "word", 20, "opacity"), 0);
});
for (const apart of [false, true]) test(apart ? "takeApart separates children" : "buildUp assembles children in order", () => {
  const s = play(apart ? "takeApart" : "buildUp", "g", { gap: 4 });
  assert.equal(prop(s, "g.a", 30, "opacity"), apart ? 0 : 1);
  assert.equal(prop(s, "g.b", 34, "opacity"), apart ? 0 : 1);
  assert.equal(prop(s, "g.b", 0, "opacity"), apart ? 1 : 0);
});
test("eraseAndRedraw erases then reveals replacement geometry", () => {
  const s = play("erase-and-redraw", "old", { into: "next" });
  assert.equal(prop(s, "next", 0, "opacity"), 0);
  assert.equal(prop(s, "next", 30, "opacity"), 1);
  assert.equal(prop(s, "old", 30, "opacity"), 0);
});
test("group split divides children into two editable trees", () => {
  const s = play("split", "g", { spread: 50 });
  assert.equal(s.nodes.filter((n) => n.id.startsWith("g.part.") && n.kind === "group").length, 2);
  assert.equal(prop(s, "g.part.0", 30, "x"), 50);
  assert.equal(prop(s, "g.part.1", 30, "x"), 150);
  assert.equal(prop(s, "g", 30, "opacity"), 0);
});
test("group split into destinations and merge preserve group hierarchy", () => {
  const split = play("split", "g", { into: "next,old" });
  assert.equal(prop(split, "next", 30, "opacity"), 1);
  assert.equal(prop(split, "old", 30, "opacity"), 1);
  assert.equal(prop(split, "g", 30, "opacity"), 0);
});
test("group merge travels the root without flattening children", () => {
  const s = play("merge", "g", { into: "next" });
  assert.equal(prop(s, "g", 30, "x"), 300);
  assert.equal(prop(s, "g", 30, "opacity"), 0);
  assert.equal(s.nodes.find((n) => n.id === "g.a")?.parent, "g");
});
test("disabled transforms reject new moves while retaining legacy path split", () => {
  assert.throws(() => play("liftOut", "old", {}, { transforms: false }), /transforms feature/);
  const s = play("split", "old", { parts: 2 }, { transforms: false });
  assert.ok(s.nodes.some((n) => n.id === "old.part.0"));
});
test("environment disables transforms without explicit overrides", () => {
  const was = process.env.SCENES_DISABLE;
  try {
    process.env.SCENES_DISABLE = "transforms,continuity";
    assert.throws(() => play("buildUp", "g", {}, {}), /transforms feature/);
  } finally { if (was === undefined) delete process.env.SCENES_DISABLE; else process.env.SCENES_DISABLE = was; }
});
test("two groups merge into a group while every child stays editable", () => {
  const s = compile({ steps: [{ at: 0, enter: "none", add: [
    { id: "left", kind: "group", props: { x: 20 } }, path("left.part", "left"),
    { id: "right", kind: "group", props: { x: 400 } }, path("right.part", "right"),
    { id: "whole", kind: "group", props: { x: 200 } }, path("whole.part", "whole"),
  ] }, { at: 10, play: [{ behavior: "merge", target: "left", args: { into: "whole", frames: 20 } }, { behavior: "merge", target: "right", args: { into: "whole", frames: 20 } }] }] }, ctx);
  assert.equal(prop(s, "left", 30, "x"), 200);
  assert.equal(prop(s, "right", 30, "x"), 200);
  assert.equal(prop(s, "whole", 30, "opacity"), 1);
  assert.equal(s.nodes.find((n) => n.id === "left.part")?.parent, "left");
});
