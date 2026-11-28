import assert from "node:assert/strict";
import test from "node:test";
import { compile } from "../core/compile.ts";
import { evaluate } from "../core/evaluate.ts";
import { featureEnabled } from "../core/features.ts";
import type { CompileContext, NodeSpec, Resolved, SceneDoc } from "../core/types.ts";
import { clusterCameraBeats, planAutoCamera } from "./auto-camera.ts";
import { frameCameraBounds, usesCamera } from "./camera.ts";
import { apply, IDENTITY, local, mul, type Mat } from "./matrix.ts";

const context = (): CompileContext => ({ width: 1000, height: 600, fps: 30, frames: 360, features: { autoCamera: true }, theme: { colors: {}, fonts: { title: "sans-serif", body: "sans-serif" }, moveFrames: 10, ease: "smooth" } });
const image = (id: string, x: number, y = 300, w = 200, h = 100): NodeSpec => ({ id, kind: "image", props: { x, y, w, h, src: "subject.png" } });
const board = (): SceneDoc => ({ steps: [{ at: 0, enter: "none", add: [image("left", 200)] }, { at: 100, enter: "none", add: [image("right", 800)] }] });
const moves = (doc: SceneDoc) => doc.steps.filter((s) => s.set?.camera);
const flat = (roots: Resolved[]): Resolved[] => roots.flatMap((r) => [r, ...flat(r.children)]);
function assertInside(doc: SceneDoc, ctx: CompileContext, frame: number) {
  const visit = (r: Resolved, parent: Mat, opacity: number) => {
    const p = r.props;
    const get = (key: string, fallback: number) => typeof p[key] === "number" ? p[key] as number : fallback;
    const matrix = mul(parent, local({ x: get("x", 0), y: get("y", 0), rotate: get("rotate", 0), skew: get("skew", 0), scaleX: get("scaleX", 1), scaleY: get("scaleY", 1) }));
    opacity *= get("opacity", 1);
    if (r.kind === "image" && opacity > 0.01 && !p.screen) {
      for (const point of [[-get("w", 0) / 2, -get("h", 0) / 2], [get("w", 0) / 2, get("h", 0) / 2]] as [number, number][]) {
        const [x, y] = apply(matrix, point);
        assert.ok(x >= 79.9 && x <= ctx.width - 79.9, `x ${x}`);
        assert.ok(y >= 47.9 && y <= ctx.height - 47.9, `y ${y}`);
      }
    }
    r.children.forEach((child) => visit(child, matrix, opacity));
  };
  evaluate(compile(doc, ctx), frame).forEach((r) => visit(r, IDENTITY, 1));
}

test("beat clusters concurrent arrivals without chaining a long stagger", () => {
  assert.deepEqual(clusterCameraBeats([{ at: 7, id: "c" }, { at: 0, id: "a" }, { at: 4, id: "b" }], 5), [{ at: 0, ids: ["a", "b"] }, { at: 7, ids: ["c"] }]);
  const ctx = context();
  const planned = planAutoCamera({ steps: [{ at: 0, enter: "none", add: [image("a", 400), image("b", 600)] }] }, ctx);
  assert.equal(moves(planned).length, 2);
  assert.equal(moves(planned)[0]!.set!.camera!.panX, 500);
  assertInside(planned, ctx, 24);
});

test("negligible pushes leave the document unchanged", () => {
  const doc: SceneDoc = { steps: [{ at: 0, enter: "none", add: [image("wide", 500, 300, 780, 460)] }] };
  assert.equal(planAutoCamera(doc, context(), { minZoomGain: 0.2 }), doc);
  assert.equal(usesCamera(doc), false);
  assert.ok(moves(planAutoCamera(doc, context(), { minZoomGain: 0.01 })).length > 0);
});

test("hold and zoom gap both measure from the last landing, including pullback", () => {
  const doc: SceneDoc = { steps: [0, 20, 50, 85, 130, 160].map((at, i) => ({ at, enter: "none", add: [image(`item${i}`, i % 2 ? 800 : 200, 300, 60, 50)] })) };
  for (const [holdFrames, zoomGapFrames] of [[45, 5], [5, 45]]) {
    const shots = moves(planAutoCamera(doc, context(), { holdFrames, zoomGapFrames, moveFrames: 12 }));
    assert.ok(shots.length >= 3);
    for (let i = 1; i < shots.length; i++) assert.ok(Number(shots[i]!.at) - Number(shots[i - 1]!.at) >= 12 + Math.max(holdFrames!, zoomGapFrames!));
  }
});

test("end pullback frames the full active board with a reading hold and smooth compiled tracks", () => {
  const ctx = context();
  const planned = planAutoCamera(board(), ctx);
  const shots = moves(planned);
  assert.equal(shots.at(-1)!.set!.camera!.zoom, 1);
  assert.equal(shots.at(-1)!.set!.camera!.panX, 500);
  assert.ok(Number(shots.at(-1)!.at) + shots.at(-1)!.move!.frames! <= ctx.frames - 1 - 36);
  assertInside(planned, ctx, 359);
  const scene = compile(planned, ctx);
  assert.ok(scene.tracks.some((t) => t.target === "camera" && t.prop === "zoom"));
  const mid = flat(evaluate(scene, 12)).find((r) => r.id === "camera")!.props.zoom as number;
  assert.ok(mid > 1 && mid < 3);
});

test("manual sets and camera behaviors are honored verbatim", () => {
  for (const camera of [{ at: 90, set: { camera: { zoom: 1.2 } } }, { at: 90, play: [{ target: "camera", behavior: "shake" }] }]) {
    const doc: SceneDoc = { steps: [...board().steps, camera] };
    assert.equal(planAutoCamera(doc, context()), doc);
  }
});

test("generic camera parameters control zoom, timing, easing, and pullback", () => {
  const planned = planAutoCamera(board(), context(), { feel: "linear", maxZoom: 1.8, moveFrames: 9, holdFrames: 3, zoomGapFrames: 3, endPullback: false });
  assert.equal(moves(planned)[0]!.move!.ease, "linear");
  assert.equal(moves(planned)[0]!.move!.frames, 9);
  assert.equal(moves(planned).at(-1)!.set!.camera!.zoom, 1.8);
  assert.equal(moves(planAutoCamera(board(), context(), { feel: "unfamiliar" }))[0]!.move!.ease, "smooth");
  assert.equal(moves(planAutoCamera(board(), context(), { minZoomGain: 10 })).length, 0);
});

test("disabled feature produces no camera steps, nodes, or tracks, including environment flags", () => {
  assert.equal(featureEnabled("autoCamera", undefined, { SCENES_DISABLE: "autoCamera" }), false);
  const ctx = { ...context(), features: { autoCamera: false } };
  const doc = board();
  assert.equal(planAutoCamera(doc, ctx), doc);
  const scene = compile(planAutoCamera(doc, ctx), ctx);
  assert.equal(scene.tracks.filter((t) => t.target === "camera").length, 0);
  assert.equal(scene.nodes.some((n) => n.id === "camera"), false);
  if (process.env.SCENES_DISABLE === "autoCamera") assert.equal(planAutoCamera(doc, { ...ctx, features: undefined }), doc);
});

test("parent rotation, scale, and translation contribute to real bounds", () => {
  const doc: SceneDoc = { steps: [{ at: 0, enter: "none", add: [{ id: "group", kind: "group", props: { x: 500, y: 300, rotate: 90, scaleX: 2, scaleY: 2 } }, { ...image("nested", 0, 0), parent: "group" }] }] };
  const planned = planAutoCamera(doc, context(), { endPullback: false });
  assert.ok(Math.abs(Number(moves(planned)[0]!.set!.camera!.zoom) - 1.26) < 1e-9);
  assertInside(planned, context(), 30);
});

test("spoken arrivals, kit expansion, and removals use compiled timing", () => {
  const ctx = context();
  ctx.words = [{ start: 0 }, { start: 3 }];
  ctx.kits = [{ name: "subjects", kinds: { subject: (n) => [image(n.id, 200)] } }];
  const doc: SceneDoc = { steps: [{ at: { word: 0 }, enter: "fade", add: [{ id: "first", kind: "subject" }] }, { at: { word: 1 }, move: { frames: 10 }, remove: ["first"], enter: "none", add: [image("last", 800)] }] };
  const planned = planAutoCamera(doc, ctx);
  assert.equal(moves(planned).at(-1)!.set!.camera!.panX, 800);
  assertInside(planned, ctx, 359);
});

test("screen overlays, hidden groups, empty scenes and short scenes do not create focus moves", () => {
  const docs: SceneDoc[] = [{ steps: [] }, { steps: [{ at: 0, enter: "none", add: [{ ...image("overlay", 50), props: { ...image("overlay", 50).props, screen: 1 } }] }] }, { steps: [{ at: 0, enter: "none", add: [{ id: "hidden", kind: "group", props: { opacity: 0 } }, { ...image("child", 200), parent: "hidden" }] }] }];
  for (const doc of docs) assert.equal(planAutoCamera(doc, context()), doc);
  const doc = board();
  assert.equal(planAutoCamera(doc, { ...context(), frames: 30 }), doc);
});

test("text anchors, measured widths and path control points contribute to framing", () => {
  const doc: SceneDoc = { steps: [{ at: 0, enter: "none", add: [{ id: "words", kind: "text", props: { x: 300, y: 300, text: "A clear idea", tw: 300, size: 40, anchor: "start" } }, { id: "line", kind: "path", props: { x: 300, y: 300, points: [0, 0, 150, -60, 300, 0], smooth: 1, strokeWidth: 8 } }] }] };
  const view = moves(planAutoCamera(doc, context(), { endPullback: false }))[0]!.set!.camera!;
  assert.ok(Number(view.zoom) <= 840 / 308);
  assert.ok(Number(view.panX) > 440 && Number(view.panX) < 460);
  const unknown: SceneDoc = { steps: [{ at: 0, enter: "none", add: [{ id: "svg", kind: "path", props: { d: "M0 0 L500 500" } }] }] };
  assert.equal(planAutoCamera(unknown, context()), unknown);
});

test("moving subjects fit throughout their reading hold", () => {
  const doc: SceneDoc = { steps: [{ at: 0, enter: "none", add: [image("moving", 200)] }, { at: 20, move: { frames: 40 }, set: { moving: { x: 800 } } }] };
  const planned = planAutoCamera(doc, context(), { endPullback: false });
  for (const frame of [60, 100, 359]) assertInside(planned, context(), frame);
});

test("overview can zoom below one for an oversized board", () => {
  const view = frameCameraBounds({ x0: -500, x1: 1500, y0: 0, y1: 600 }, context(), 1);
  assert.equal(view.zoom, 0.42);
  assert.equal(view.panX, 500);
});

test("later arrivals within the clustering window share a single focus region", () => {
  const doc: SceneDoc = { steps: [{ at: 0, enter: "none", add: [image("a", 400)] }, { at: 5, enter: "none", add: [image("b", 600)] }] };
  const shots = moves(planAutoCamera(doc, context(), { endPullback: false }));
  assert.equal(shots.length, 1);
  assert.equal(shots[0]!.set!.camera!.panX, 500);
});

test("measured text uses its known width without requesting another font measurement", () => {
  const ctx = context();
  ctx.measure = () => { throw new Error("already measured"); };
  const doc: SceneDoc = { steps: [{ at: 0, enter: "none", add: [{ id: "text", kind: "text", props: { text: "Clear", tw: 200, size: 40, x: 500, y: 300 } }] }] };
  assert.ok(moves(planAutoCamera(doc, ctx)).length > 0);
});

test("planning preserves author steps and a second pass preserves generated camera moves", () => {
  const doc = board();
  const before = structuredClone(doc);
  const planned = planAutoCamera(doc, context());
  assert.deepEqual(doc, before);
  assert.equal(planned.steps[0], doc.steps[0]);
  assert.equal(planAutoCamera(planned, context()), planned);
});

test("a later arrival that needs no push-in is reached by travel at the zoom already set", () => {
  const doc: SceneDoc = { steps: [{ at: 0, enter: "none", add: [image("a", 200, 300, 60, 50)] }, { at: 100, enter: "none", add: [image("b", 800, 300, 60, 50)] }] };
  const shots = moves(planAutoCamera(doc, context(), { endPullback: false }));
  assert.equal(shots.length, 2);
  assert.equal(shots[0]!.set!.camera!.zoom, 3);
  assert.deepEqual(shots[1]!.set!.camera, { panX: 800, panY: 300, zoom: 3 });
});

test("an arrival too big for the current zoom steps back to keep what is in view with it", () => {
  const ctx = context();
  const doc: SceneDoc = { steps: [{ at: 0, enter: "none", add: [image("a", 200, 300, 60, 50)] }, { at: 100, enter: "none", add: [image("b", 500, 300, 300, 200)] }] };
  const planned = planAutoCamera(doc, ctx, { endPullback: false });
  const shots = moves(planned);
  assert.equal(shots.length, 2);
  const back = shots[1]!.set!.camera!;
  assert.ok(Number(back.zoom) < 3);
  assert.ok(Math.abs(Number(back.panX) - 410) < 1e-9, `panX ${back.panX}`);
  // Both the subject that stays and the new arrival are framed, not just the arrival.
  for (const frame of [140, 359]) assertInside(planned, ctx, frame);
});
