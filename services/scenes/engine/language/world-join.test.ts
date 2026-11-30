// A style world's way between scenes reaches the built scene as itself, and a camera line can turn the board.
import assert from "node:assert/strict";
import { test } from "node:test";
import { compile } from "../core/compile.ts";
import { evaluate } from "../core/evaluate.ts";
import type { CompileContext } from "../core/types.ts";
import { normalizeTransition } from "../motion/transitions.ts";
import { themeFrom } from "../render/theme.ts";
import type { StyleWorld, WorldTransition } from "../style/world.ts";
import { build } from "./build.ts";
import { CONTINUOUS_EXIT, BOARD_REGION_PREFIX, handoff, worldJoin } from "./continuity.ts";
import { inventory } from "../../pipeline/lib/look.ts";

const world = (transition: WorldTransition): StyleWorld => ({
  space: "canvas", transition, transforms: [], pointing: { mode: "dim" }, camera: { feel: "glide" },
  pacing: { holdFrames: 20, maxConcurrent: 2 }, text: { maxWordsPerFrame: 12, titleRatio: 2 }, sound: {},
  rules: { lineWeight: { min: 2, max: 8, boldThinRatio: 2.5 }, fullness: { maxItems: 6, minEmptyShare: 0.3 }, pacingMinHoldFrames: 12, titleLabelRatio: 2.5, maxAccentShare: 0.2 },
});
const ctxOf = (transition?: WorldTransition): CompileContext => {
  const theme = themeFrom("ink");
  return { fps: 30, width: 800, height: 800, frames: 90, words: [{ start: 0 }, { start: 1 }], features: { continuity: true, autoCamera: false }, theme: transition ? { ...theme, design: { ...theme.design!, world: world(transition) } } : theme };
};
const pair = async (transition: WorldTransition, next = '@0 cut\ntext other "Next"') => {
  const ctx = ctxOf(transition);
  const first = await build('@0 cut\ntext thing "First"', { ctx });
  assert.deepEqual(first.problems, []);
  const second = await build(next, { ctx, previous: first.handoff });
  assert.deepEqual(second.problems, []);
  return second;
};

test("a world's drawn transitions come back whole on the scene and the result, and the timeline takes them", async () => {
  for (const mode of ["dip", "wipe", "whip-pan", "iris"] as const) {
    const direction = mode === "wipe" || mode === "whip-pan" ? "up" as const : undefined;
    const r = await pair({ mode, frames: 14, ...(direction ? { direction } : {}) });
    assert.deepEqual(r.transition, { mode, frames: 14, ...(direction ? { direction } : {}) }, mode);
    assert.deepEqual((r.scene as { transition?: unknown }).transition, r.transition, `${mode} rides on the scene`);
    assert.deepEqual(normalizeTransition(r.transition), r.transition);
  }
  // Without a scene before, there is nothing to join.
  const alone = await build('@0 cut\ntext thing "First"', { ctx: ctxOf({ mode: "dip" }) });
  assert.equal(alone.transition, undefined);
});

test("a continuous world travels the canvas its way instead of being carried, and a writer's carry still wins", async () => {
  const r = await pair({ mode: "continuous", frames: 20, direction: "up" }, '@0\ntext other "Next"');
  assert.equal(r.transition?.mode, "continuous");
  assert.equal(r.transition?.direction, "up");
  assert.ok(r.scene!.nodes.some((n) => n.id === CONTINUOUS_EXIT), "what the scene before had leaves as one group");
  assert.deepEqual(normalizeTransition(r.transition), r.transition, "the timeline reads a continuous direction");
  const own = await pair({ mode: "dip" }, '@0 carry move=12\ntext thing "Next"');
  assert.equal(own.transition?.mode, "carry");
});

test("a match-cut or morph world turns on a part both scenes show, and carries when they share none", () => {
  const ctx = ctxOf();
  const shape = (id: string, x: number) => ({ id, kind: "path" as const, props: { x, y: 400, points: [-40, -40, 40, -40, 40, 40, -40, 40], stroke: "ink" } });
  const before = compile({ steps: [{ at: 0, enter: "none", add: [shape("ring", 200)] }] }, ctx);
  const after = compile({ steps: [{ at: 0, enter: "none", add: [shape("dot", 100), shape("ring", 600)] }] }, ctx);
  assert.deepEqual(worldJoin({ mode: "match-cut" }, { previous: handoff(before), scene: after, carryFrames: 20 }), { drawn: { mode: "match-cut", anchor: "ring" } });
  assert.deepEqual(worldJoin({ mode: "morph", frames: 30 }, { previous: handoff(before), scene: after, carryFrames: 20 }), { drawn: { mode: "morph", frames: 30, anchor: "ring" } });
  const apart = compile({ steps: [{ at: 0, enter: "none", add: [shape("dot", 100)] }] }, ctx);
  assert.deepEqual(worldJoin({ mode: "match-cut" }, { previous: handoff(before), scene: apart, carryFrames: 20 }), { seamless: { mode: "carry", frames: 20 } });
  assert.equal(worldJoin({ mode: "cut" }, { previous: handoff(before), scene: apart, carryFrames: 20 }), undefined);
});

test("a camera line turns the board with yaw and orbit, and the next plain state sets it flat again", async () => {
  const ctx = ctxOf();
  const r = await build('@0 cut\nbox card "Card"\ncamera card yaw=20 orbit=30\n@1\nbox card "Card"', { ctx });
  assert.deepEqual(r.problems, []);
  const cam = (f: number) => evaluate(r.scene!, f).find((n) => n.id === "camera")!.props;
  assert.equal(cam(20).yaw, 20);
  assert.equal(cam(20).orbit, 30);
  assert.equal(cam(89).yaw, 0);
  const flat = await build('@0 cut\nbox card "Card"\ncamera card zoom=1.1', { ctx });
  assert.ok(!flat.doc!.steps.some((s) => s.set?.camera && "yaw" in (s.set.camera as object)), "a camera that never turns writes no angles");
  const wrong = await build('@0 cut\nbox card "Card"\ncamera card yaw=90', { ctx });
  assert.match(wrong.problems[0]!.message, /camera yaw .* -60 to 60/);
});

test("parallax holds a backdrop at depth, so it shrinks toward the look point and slides as the camera turns", async () => {
  const ctx = ctxOf();
  const r = await build('@0 cut\nbox back "Back" at=0.3,0.5\nbox card "Card"\ndo parallax back depth=0.5\ncamera card yaw=25', { ctx });
  assert.deepEqual(r.problems, []);
  const back = evaluate(r.scene!, 60).flatMap(function all(n): typeof n[] { return [n, ...n.children.flatMap(all)]; }).find((n) => n.id === "back")!;
  assert.ok(Number(back.props.scaleX) < 1, `scale ${back.props.scaleX}`);
  assert.throws(() => compile({ steps: [{ at: 0, enter: "none", add: [{ id: "b", kind: "group", props: {} }], play: [{ target: "b", behavior: "parallax", args: { depth: 9 } }] }] }, ctx), /parallax depth/);
});

test("a multi-scene continuous canvas world built via build() accumulates every scene on one board and pulls back over all of them at the final scene", async () => {
  const theme = themeFrom("ink");
  const canvasWorld: StyleWorld = {
    ...world({ mode: "continuous", frames: 20, neverCut: true, direction: "right" }),
    camera: { feel: "travel", holdFrames: 24, moveFrames: 24, endPullback: true },
  };
  const ctx: CompileContext = {
    fps: 30,
    width: 1280,
    height: 720,
    frames: 150,
    words: [{ start: 0 }, { start: 1.5 }, { start: 3 }],
    features: { continuity: true, autoCamera: true, styleWorlds: true },
    theme: { ...theme, design: { ...theme.design!, world: canvasWorld } },
  };
  const sources = [
    '@0\ntext heading "1. Capture" role=title\nbox card "Raw input"',
    '@0\ntext heading "2. Filter" role=title\nbox card "Remove noise"',
    '@0\ntext heading "3. Model" role=title\nbox card "Find pattern"',
    '@0\ntext heading "4. Decide" role=title\nbox card "Clear action"',
  ];
  let prev: ReturnType<typeof handoff> | undefined;
  const built = [];
  for (let i = 0; i < sources.length; i++) {
    const r = await build(sources[i]!, { ctx, previous: prev, final: i === sources.length - 1 });
    assert.deepEqual(r.problems, [], `scene ${i + 1}: ${r.problems.map((p) => p.message).join("; ")}`);
    assert.ok(r.scene && r.handoff);
    assert.equal(r.handoff.board?.regions.length, i + 1, `handoff after scene ${i + 1} holds ${i + 1} regions`);
    prev = r.handoff;
    built.push(r);
  }
  const finalScene = built.at(-1)!.scene!;
  assert.ok(finalScene.nodes.some((n) => n.id === `${BOARD_REGION_PREFIX}0`));
  assert.ok(finalScene.nodes.some((n) => n.id === `${BOARD_REGION_PREFIX}1`));
  assert.ok(finalScene.nodes.some((n) => n.id === `${BOARD_REGION_PREFIX}2`));
  const camEnd = evaluate(finalScene, 149).find((n) => n.id === "camera")!;
  assert.ok(Number(camEnd.props.zoom) < 0.65, `final overview zoom=${camEnd.props.zoom}`);
  const shown = inventory(finalScene, 149).filter((t) => t.kind === "text" && t.opacity >= 0.8);
  for (const title of ["1. Capture", "2. Filter", "3. Model", "4. Decide"]) {
    const hit = shown.find((t) => t.text === title);
    assert.ok(hit, `final overview shows "${title}"`);
    assert.ok(hit.box.x0 >= 10 && hit.box.x1 <= 1270 && hit.box.y0 >= 10 && hit.box.y1 <= 710, `"${title}" inside frame`);
  }
});
