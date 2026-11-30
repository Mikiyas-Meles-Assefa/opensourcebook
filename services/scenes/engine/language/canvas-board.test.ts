import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { compile } from "../core/compile.ts";
import { evaluate } from "../core/evaluate.ts";
import type { CompileContext, Resolved, Scene, SceneDoc } from "../core/types.ts";
import { cameraMatrix, cameraViewport, type CameraView } from "../motion/camera.ts";
import { apply } from "../motion/matrix.ts";
import { normalizeTransition, type TransitionDirection } from "../motion/transitions.ts";
import { themeFrom } from "../render/theme.ts";
import { paintPath, paintText } from "../style/paint.ts";
import { inventory } from "../../pipeline/lib/look.ts";
import {
  BOARD_CONNECTOR_PREFIX,
  BOARD_HISTORY,
  BOARD_REGION_PREFIX,
  boardCell,
  boardRegionOrigin,
  snapshotRegion,
} from "./canvas-board.ts";
import { carry, handoff } from "./continuity.ts";

const FEATURES = { continuity: true, autoCamera: true, styleWorlds: true, transforms: true };

function makeCtx(width = 1280, height = 720, frames = 150): CompileContext {
  return {
    fps: 30,
    width,
    height,
    frames,
    features: FEATURES,
    words: [{ start: 0 }, { start: 1 }, { start: 2 }, { start: 3 }],
    theme: {
      colors: { ink: "#181b20", paper: "#faf9f5", accent: "#1e56b5", highlight: "#ffe14d", pencil: "#4b5360", pane: "#f0f2f5" },
      fonts: { title: "sans-serif", body: "sans-serif" },
      moveFrames: 18,
      ease: "smooth",
    },
  };
}

function findNode(roots: Resolved[], id: string): Resolved | undefined {
  for (const r of roots) {
    if (r.id === id) return r;
    const hit = findNode(r.children, id);
    if (hit) return hit;
  }
  return undefined;
}

function makeLabeledScene(
  ctx: CompileContext,
  label: string,
  extraSteps: SceneDoc["steps"] = [],
  sharedIds = false,
): Scene {
  const prefix = sharedIds ? "shared" : label.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  const { width: W, height: H } = ctx;
  const doc: SceneDoc = {
    steps: [
      {
        at: 0,
        enter: "none",
        add: [
          { id: `${prefix}.title`, kind: "text", props: { x: W * 0.5, y: H * 0.18, text: label, size: 68, color: "ink", tw: 340 } },
          { id: `${prefix}.card`, kind: "group", props: { x: W * 0.5, y: H * 0.54 } },
          {
            id: `${prefix}.card.box`,
            kind: "path",
            parent: `${prefix}.card`,
            props: { points: [-200, -100, 200, -100, 200, 100, -200, 100, -200, -100], closed: 1, stroke: "ink", fill: "pane", strokeWidth: 6 },
          },
          { id: `${prefix}.card.lbl`, kind: "text", parent: `${prefix}.card`, props: { x: 0, y: 0, text: `${label} detail`, size: 46, color: "accent", tw: 260 } },
        ],
      },
      ...extraSteps,
    ],
  };
  return compile(doc, ctx);
}

test("boardCell and boardRegionOrigin pack 1..16 regions with zero overlap, 1-step hops, and square-optimal bounds", () => {
  const directions: TransitionDirection[] = ["right", "left", "down", "up", "diag"];
  for (const dir of directions) {
    const cells: [number, number][] = [];
    const boxes: { x0: number; y0: number; x1: number; y1: number }[] = [];
    const W = 1280, H = 720;
    for (let i = 0; i < 16; i++) {
      const c = boardCell(i, dir);
      const [ox, oy] = boardRegionOrigin(i, W, H, dir);
      // Every consecutive hop is strictly Manhattan distance 1 on the lattice.
      if (i > 0) {
        const prev = cells[i - 1]!;
        assert.equal(Math.abs(c[0] - prev[0]) + Math.abs(c[1] - prev[1]), 1, `${dir} hop ${i - 1}->${i}`);
      }
      // Every region box is strictly disjoint from all prior regions with breathing gutter.
      const box = { x0: ox, y0: oy, x1: ox + W, y1: oy + H };
      for (let j = 0; j < boxes.length; j++) {
        const b = boxes[j]!;
        const sepX = Math.max(box.x0 - b.x1, b.x0 - box.x1);
        const sepY = Math.max(box.y0 - b.y1, b.y0 - box.y1);
        assert.ok(Math.max(sepX, sepY) >= 80, `${dir} region ${i} overlaps region ${j} (sepX=${sepX}, sepY=${sepY})`);
      }
      cells.push(c);
      boxes.push(box);

      // Prefix 0..i fits within ceil(sqrt(i+1)) along each lattice axis.
      const maxSpan = Math.ceil(Math.sqrt(i + 1));
      const cols = Math.max(...cells.map((p) => p[0])) - Math.min(...cells.map((p) => p[0])) + 1;
      const rows = Math.max(...cells.map((p) => p[1])) - Math.min(...cells.map((p) => p[1])) + 1;
      assert.ok(cols <= maxSpan && rows <= maxSpan, `${dir} N=${i + 1}: ${cols}x${rows} exceeds ${maxSpan}x${maxSpan}`);
    }
  }
});

test("snapshotRegion prunes erased/hidden/screen/camera nodes and avoids duplicating earlier board history", () => {
  const ctx = makeCtx(1280, 720, 90);
  const scene = compile(
    {
      steps: [
        {
          at: 0,
          enter: "none",
          add: [
            { id: "kept", kind: "text", props: { x: 640, y: 360, text: "Kept", size: 64, color: "ink", tw: 180 } },
            { id: "erased", kind: "text", props: { x: 640, y: 500, text: "Gone", size: 54, color: "ink", tw: 160 } },
            { id: "hud", kind: "text", props: { x: 100, y: 40, text: "HUD", size: 32, color: "ink", screen: 1 } },
            { id: "emptyGrp", kind: "group", props: { x: 100, y: 100 } },
            { id: "emptyGrp.dead", kind: "path", parent: "emptyGrp", props: { points: [0, 0, 10, 10], stroke: "ink", opacity: 0 } },
          ],
        },
        { at: 20, set: { erased: { opacity: 0 } }, move: { frames: 10 } },
      ],
    },
    ctx,
  );
  const { region } = snapshotRegion(scene, 89, 0, [0, 0]);
  const ids = region.elements.map((e) => e.id);
  assert.deepEqual(ids, ["kept"]);
  assert.ok(region.contentBox.x0 < 640 && region.contentBox.x1 > 640);
});

test("4-scene continuous canvas board accumulates all regions, travels seamlessly, culls off-screen regions, and frames every scene on final pullback", () => {
  const ctx = makeCtx(1280, 720, 150);
  const labels = ["Scene One", "Scene Two", "Scene Three", "Scene Four"];
  // Deliberately reuse identical element IDs across all 4 scenes to prove no region steals another's nodes.
  const raw = labels.map((lbl) => makeLabeledScene(ctx, lbl, [], true));

  const s1 = raw[0]!;
  const s2 = carry(raw[1]!, handoff(s1), { mode: "continuous", frames: 24, direction: "right", board: true }, FEATURES);
  const s3 = carry(raw[2]!, handoff(s2), { mode: "continuous", frames: 24, direction: "right", board: true }, FEATURES);
  const s4 = carry(
    raw[3]!,
    handoff(s3),
    { mode: "continuous", frames: 24, direction: "right", board: { endPullback: true, pullbackMoveFrames: 28, pullbackHoldFrames: 28 } },
    FEATURES,
  );

  // Transitions stay valid ClipTransitions for the timeline.
  for (const s of [s2, s3, s4]) {
    assert.deepEqual(normalizeTransition(s.transition), s.transition);
    assert.equal(s.transition?.mode, "continuous");
  }

  // Frame 0 of s2 looks directly at Region 0 at full opacity (pixel-continuous with end of s1).
  const camS2Start = findNode(evaluate(s2, 0), "camera")!;
  const r0Origin = boardRegionOrigin(0, 1280, 720, "right");
  const r1Origin = boardRegionOrigin(1, 1280, 720, "right");
  assert.equal(Math.round(Number(camS2Start.props.panX)), Math.round(640 + (r0Origin[0] - r1Origin[0])));
  assert.equal(Number(findNode(evaluate(s2, 0), `${BOARD_REGION_PREFIX}0`)!.props.opacity), 1);

  // Mid-travel (frame 12 of s2): camera is between Region 0 and Region 1; Region 0 is gently dimmed.
  const camS2Mid = findNode(evaluate(s2, 12), "camera")!;
  const r0Mid = findNode(evaluate(s2, 12), `${BOARD_REGION_PREFIX}0`)!;
  assert.ok(Number(camS2Mid.props.panX) > Number(camS2Start.props.panX) + 200 && Number(camS2Mid.props.panX) < 640);
  assert.ok(Number(r0Mid.props.opacity) > 0.62 && Number(r0Mid.props.opacity) < 0.99);

  // Mid-scene playback (frame 70 of s4): earlier off-screen regions are culled to opacity 0 for performance.
  for (const idx of [0, 1, 2]) {
    const r = findNode(evaluate(s4, 70), `${BOARD_REGION_PREFIX}${idx}`)!;
    assert.equal(Number(r.props.opacity), 0, `region ${idx} culled while off-screen during scene 4 playback`);
  }

  // Final overview frame (frame 149 of s4): camera zoomed out (< 0.6) and ALL 4 scenes are visible and inside [0..W, 0..H]!
  const finalFrame = 149;
  const camEnd = findNode(evaluate(s4, finalFrame), "camera")!;
  assert.ok(Number(camEnd.props.zoom) < 0.6 && Number(camEnd.props.zoom) > 0.3, `overview zoom=${camEnd.props.zoom}`);

  // All 3 carried regions + gutter connectors exist and are crisp on the overview.
  assert.ok(s4.nodes.some((n) => n.id === BOARD_HISTORY));
  for (const idx of [0, 1, 2]) {
    const r = findNode(evaluate(s4, finalFrame), `${BOARD_REGION_PREFIX}${idx}`)!;
    assert.ok(Number(r.props.opacity) >= 0.88, `region ${idx} crisp on overview (opacity=${r.props.opacity})`);
  }
  for (const link of [1, 2, 3]) {
    assert.ok(s4.nodes.some((n) => n.id === `${BOARD_CONNECTOR_PREFIX}.${link}`), `gutter connector ${link} present`);
  }

  // Every single scene's text is visible AND wholly inside the 1280x720 frame with zero overlaps!
  const things = inventory(s4, finalFrame);
  const visibleTexts = things.filter((t) => t.kind === "text" && t.opacity >= 0.8);
  for (const lbl of labels) {
    const match = visibleTexts.find((t) => t.text === lbl);
    assert.ok(match, `final overview contains "${lbl}"`);
    assert.ok(match.box.x0 >= 20 && match.box.x1 <= 1260, `"${lbl}" inside horizontal bounds: [${match.box.x0}, ${match.box.x1}]`);
    assert.ok(match.box.y0 >= 15 && match.box.y1 <= 705, `"${lbl}" inside vertical bounds: [${match.box.y0}, ${match.box.y1}]`);
  }
  // Zero overlapping boxes across regions.
  for (let i = 0; i < visibleTexts.length; i++) {
    for (let j = i + 1; j < visibleTexts.length; j++) {
      const a = visibleTexts[i]!.box, b = visibleTexts[j]!.box;
      const ox = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
      const oy = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
      assert.equal(ox * oy, 0, `no overlap between "${visibleTexts[i]!.text}" and "${visibleTexts[j]!.text}"`);
    }
  }

  // Handoff of s4 preserves all 4 regions without nesting duplicates (strictly O(N)).
  const h4 = handoff(s4);
  assert.equal(h4.board?.regions.length, 4);
  for (const reg of h4.board!.regions) {
    assert.ok(reg.elements.every((e) => !e.id.startsWith(BOARD_REGION_PREFIX)), "no nested duplicated regions");
  }
});

test("whole-video board frames all regions cleanly on portrait (1080x1920) frames as well", () => {
  const ctx = makeCtx(1080, 1920, 120);
  const s1 = makeLabeledScene(ctx, "Part 1");
  const s2 = carry(makeLabeledScene(ctx, "Part 2"), handoff(s1), { mode: "continuous", frames: 20, direction: "right", board: true }, FEATURES);
  const s3 = carry(makeLabeledScene(ctx, "Part 3"), handoff(s2), { mode: "continuous", frames: 20, direction: "right", board: { endPullback: true } }, FEATURES);

  const things = inventory(s3, 119).filter((t) => t.kind === "text" && t.opacity >= 0.8);
  for (const lbl of ["Part 1", "Part 2", "Part 3"]) {
    const hit = things.find((t) => t.text === lbl);
    assert.ok(hit, `portrait overview shows "${lbl}"`);
    assert.ok(hit.box.x0 >= 20 && hit.box.x1 <= 1060 && hit.box.y0 >= 20 && hit.box.y1 <= 1900, `"${lbl}" inside 1080x1920 frame`);
  }
});

test("paintPath and paintText produce identical wobble and jitter for carried board region prefixes", () => {
  const theme = themeFrom("whiteboard");
  const style = theme.style!;
  const pathProps = { points: [-120, -60, 120, -60, 120, 60, -120, 60, -120, -60], closed: 1, stroke: "#181b20", fill: "#f0f2f5", strokeWidth: 6 };
  const textProps = { text: "Equilibrium", size: 64, color: "#181b20", font: "title" };
  assert.deepEqual(
    paintPath(pathProps, "vessel.box", style, "#faf9f5", "#1e56b5"),
    paintPath(pathProps, "__board_r0.vessel.box", style, "#faf9f5", "#1e56b5"),
  );
  assert.deepEqual(
    paintText(textProps, "heading", theme, style, "#faf9f5"),
    paintText(textProps, "__board_r2.heading", theme, style, "#faf9f5"),
  );
});

test("canvas-board and continuity engine code stays generic and never names a style", () => {
  for (const rel of ["./canvas-board.ts", "./continuity.ts"]) {
    const src = readFileSync(new URL(rel, import.meta.url), "utf8");
    const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    for (const style of ["whiteboard", "blueprint", "flat", "documentary", "chalkboard", "comic"]) {
      assert.doesNotMatch(code, new RegExp(`["'\`]${style}["'\`]`), `${rel} must not hardcode style "${style}"`);
    }
  }
});
