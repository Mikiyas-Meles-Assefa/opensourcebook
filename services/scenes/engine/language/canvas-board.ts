// Whole-video continuous canvas board: for a style world whose space is a continuous canvas, each scene's finished
// drawing stays on the board at its own non-overlapping region. The camera travels smoothly from the previous region to
// new ground (never cutting), keeps earlier regions softly dimmed when in view while culling strictly off-screen
// regions for rendering performance, and pulls back at the end to frame the entire accumulated board cleanly.
//
// Engine code here is completely generic and never names a style.
import { EASES } from "../core/ease.ts";
import { evaluate } from "../core/evaluate.ts";
import type { Props, Resolved, Scene, SceneNode, Track, Value } from "../core/types.ts";
import { connectorGeometry } from "../kits/board.ts";
import { svgPathBounds } from "../motion/auto-camera.ts";
import { CAMERA, cameraMatrix, cameraViewport, frameCameraBounds, type CameraBounds, type CameraView } from "../motion/camera.ts";
import { polyline, type Pt } from "../motion/geometry.ts";
import { apply, decompose, IDENTITY, local, mul, type Mat } from "../motion/matrix.ts";
import type { TransitionDirection } from "../motion/transitions.ts";
import type { Handoff, HandoffElement } from "./continuity.ts";

/** Container group holding earlier regions and inter-region connectors under the camera (matches CONTINUOUS_EXIT). */
export const BOARD_HISTORY = "__continuous_exit";
/** Prefix for each carried region's group and descendants (`__board_r0`, `__board_r0.<id>`). */
export const BOARD_REGION_PREFIX = "__board_r";
/** Prefix for subtle hand-drawn connectors placed strictly inside the gutter between consecutive regions (`__board_links.<n>`). */
export const BOARD_CONNECTOR_PREFIX = "__board_links";

/** Open board gutter between adjacent scene regions, as shares of the frame width and height. */
export const BOARD_GAP_X = 0.14;
export const BOARD_GAP_Y = 0.16;
/** Default dimmed opacity of earlier regions as the camera travels away or glimpses them peripherally. */
export const BOARD_DIM_OPACITY = 0.62;
/** Default opacity of earlier regions during the final whole-board overview pullback. */
export const BOARD_OVERVIEW_OPACITY = 0.92;
/** Outer framing margin on the final whole-board overview. */
export const BOARD_OVERVIEW_MARGIN = 0.065;

export type BoardBounds = CameraBounds;

export type BoardCameraPose = { panX: number; panY: number; zoom: number };

export type BoardRegion = {
  /** 0-based order of this region on the accumulated board. */
  index: number;
  /** Where this region's local (0, 0) sits in global board pixel coordinates. */
  origin: [number, number];
  /** Tight bounding box of visible content in this region's local [0..W, 0..H] coordinates. */
  contentBox: BoardBounds;
  /** Pruned, static snapshot of this region's visible nodes at its finished frame, in local coordinates. */
  elements: HandoffElement[];
};

export type BoardState = {
  /** Every finished region on the board so far, in visit order (0 .. k). */
  regions: BoardRegion[];
  /** Where the camera was looking at the end of the latest region, in that region's local coordinates. */
  lastCamera?: BoardCameraPose;
  /** Primary travel direction of this canvas board. */
  direction?: TransitionDirection;
  /** Resolved stroke color for subtle inter-region journey connectors (from the active theme). */
  connectorColor?: string;
};

/** Metadata carried on a compiled continuous-canvas Scene so `handoff(scene)` appends the new region cleanly. */
export type BoardSceneMeta = {
  index: number;
  origin: [number, number];
  previous: BoardRegion[];
  direction?: TransitionDirection;
  connectorColor?: string;
};

export type CanvasBoardOptions = {
  /** Travel transition duration in frames (default: ~0.8s). */
  frames?: number;
  /** Primary travel direction across the board (default: "right"). */
  direction?: TransitionDirection;
  /** Whether this scene finishes with a pullback over the whole accumulated board. */
  endPullback?: boolean;
  /** Pullback move duration in frames. */
  pullbackMoveFrames?: number;
  /** Settled reading hold on the final whole-board overview, in frames. */
  pullbackHoldFrames?: number;
  /** Opacity of earlier regions during travel / peripheral view (default: 0.62). */
  dimOpacity?: number;
  /** Opacity of earlier regions on the final overview (default: 0.92). */
  overviewOpacity?: number;
  /** Resolved color for subtle gutter connectors between consecutive regions. */
  connectorColor?: string;
};

const TRANSIENT_PROPS = new Set([
  "hlW", "hlH", "hlBevel", "hlSeed", "hlOpacity",
  "truth", "spec", "pointsLocal", "realW", "realH",
]);

const num = (v: unknown, d = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
const round1 = (v: number): number => Math.round(v * 10) / 10;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const corners = (b: BoardBounds): Pt[] => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];

/**
 * Prefix-optimal expanding-shell boustrophedon lattice coordinate `(col, row)` for region `index`.
 * - Every index maps to a unique lattice cell (guaranteed zero overlap).
 * - Every consecutive step `i -> i + 1` has Manhattan distance 1 (adjacent pan, never crosses an older region).
 * - Every prefix `0 .. N - 1` fits inside `ceil(sqrt(N)) x ceil(sqrt(N))` cells, maximizing zoom on the final overview
 *   without needing to know the total scene count in advance.
 */
export function boardCell(index: number, direction: TransitionDirection = "right"): [number, number] {
  const i = Math.max(0, Math.floor(index));
  let u = 0;
  let v = 0;
  if (i > 0) {
    const s = Math.floor(Math.sqrt(i));
    const k = i - s * s;
    if (s % 2 === 1) {
      u = k <= s ? s : 2 * s - k;
      v = k <= s ? k : s;
    } else {
      u = k <= s ? k : s;
      v = k <= s ? s : 2 * s - k;
    }
  }
  switch (direction) {
    case "left": return [-u, v];
    case "down": return [v, u];
    case "up": return [v, -u];
    case "diag":
    case "right":
    default: return [u, v];
  }
}

/** Global board origin `[ox, oy]` for region `index`, leaving clean non-overlapping gutters between regions. */
export function boardRegionOrigin(
  index: number,
  width: number,
  height: number,
  direction: TransitionDirection = "right",
): [number, number] {
  const stepX = Math.round(width * (1 + BOARD_GAP_X));
  const stepY = Math.round(height * (1 + BOARD_GAP_Y));
  const [col, row] = boardCell(index, direction);
  if (direction === "diag") {
    return [col * stepX, Math.round(row * stepY + col * stepY * 0.14)];
  }
  return [col * stepX, row * stepY];
}

function isBoardInternal(id: string): boolean {
  return id === BOARD_HISTORY || id.startsWith(BOARD_REGION_PREFIX) || id.startsWith(BOARD_CONNECTOR_PREFIX);
}

function cleanSnapshotProps(raw: Props): Props {
  const out: Props = {};
  for (const [k, v] of Object.entries(raw)) {
    if (TRANSIENT_PROPS.has(k) || v === undefined) continue;
    if (typeof v === "number") out[k] = round4(v);
    else if (Array.isArray(v)) out[k] = v.map((n) => (typeof n === "number" ? round1(n) : n));
    else out[k] = v;
  }
  return out;
}

function elementBounds(kind: Resolved["kind"], p: Props, world: Mat): BoardBounds | undefined {
  let pts: Pt[] = [];
  if (kind === "path" && num(p.drawn, 1) > 0.01) {
    if (typeof p.d === "string") {
      const box = svgPathBounds(p.d);
      if (box) pts = corners(box);
    } else if (Array.isArray(p.points) && p.points.length >= 4) {
      pts = polyline(p.points as number[], false);
    }
  } else if (kind === "text" && num(p.drawn, 1) > 0.01) {
    const text = String(p.text ?? "");
    if (!text.trim()) return undefined;
    const size = num(p.size, 60);
    const w = num(p.tw, Math.max(size * 0.5, text.length * size * 0.56)) + Math.max(0, text.length - 1) * Math.abs(num(p.tracking, 0));
    const h = size * 1.25;
    const x0 = p.anchor === "start" ? 0 : p.anchor === "end" ? -w : -w / 2;
    pts = corners({ x0, y0: -h / 2, x1: x0 + w, y1: h / 2 });
  } else if (kind === "image") {
    const hw = num(p.w, 0) / 2;
    const hh = num(p.h, 0) / 2;
    if (hw > 0 && hh > 0) pts = corners({ x0: -hw, y0: -hh, x1: hw, y1: hh });
  }
  if (!pts.length) return undefined;
  const pad = Math.max(num(p.strokeWidth, 0), num(p.borderWidth, 0)) / 2;
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  const worldPts = corners({
    x0: Math.min(...xs) - pad,
    y0: Math.min(...ys) - pad,
    x1: Math.max(...xs) + pad,
    y1: Math.max(...ys) + pad,
  }).map((q) => apply(world, q));
  return {
    x0: Math.min(...worldPts.map((q) => q[0])),
    y0: Math.min(...worldPts.map((q) => q[1])),
    x1: Math.max(...worldPts.map((q) => q[0])),
    y1: Math.max(...worldPts.map((q) => q[1])),
  };
}

function unionBoxes(boxes: BoardBounds[], fallback: BoardBounds): BoardBounds {
  if (!boxes.length) return fallback;
  return {
    x0: round1(Math.min(...boxes.map((b) => b.x0))),
    y0: round1(Math.min(...boxes.map((b) => b.y0))),
    x1: round1(Math.max(...boxes.map((b) => b.x1))),
    y1: round1(Math.max(...boxes.map((b) => b.y1))),
  };
}

function isFullFrameBackdrop(b: BoardBounds, width: number, height: number): boolean {
  return b.x1 - b.x0 > width * 0.92 && b.y1 - b.y0 > height * 0.92;
}

/**
 * Snapshots a finished scene's own content in clean local `[0..W, 0..H]` coordinates, pruning invisible/erased nodes,
 * screen overlays, the camera wrapper, and any earlier board history so accumulation stays strictly O(N).
 */
export function snapshotRegion(
  scene: Scene,
  frame = scene.frames - 1,
  index = 0,
  origin: [number, number] = [0, 0],
): { region: BoardRegion; lastCamera: BoardCameraPose } {
  const roots = evaluate(scene, clamp(frame, 0, Math.max(0, scene.frames - 1)));
  let lastCamera: BoardCameraPose = { panX: scene.width / 2, panY: scene.height / 2, zoom: 1 };
  const raw: HandoffElement[] = [];
  const boxes: BoardBounds[] = [];
  const allBoxes: BoardBounds[] = [];

  const visit = (nodes: Resolved[], parentId: string | undefined, world: Mat, opacity: number) => {
    for (const node of nodes) {
      if (isBoardInternal(node.id)) continue;
      if (node.id === CAMERA) {
        lastCamera = {
          panX: num(node.props.panX, scene.width / 2),
          panY: num(node.props.panY, scene.height / 2),
          zoom: Math.max(1e-4, num(node.props.zoom, 1)),
        };
        // Descend through camera with IDENTITY so region elements stay in clean local [0..W, 0..H] coords.
        visit(node.children, undefined, IDENTITY, opacity);
        continue;
      }
      const p = node.props;
      if (p.screen) continue;
      const shown = opacity * num(p.opacity, 1);
      if (shown <= 0.02) continue;
      if (node.kind === "path" && num(p.drawn, 1) <= 0.01) continue;
      if (node.kind === "text" && num(p.drawn, 1) <= 0.01) continue;

      const mat = mul(world, local({
        x: num(p.x),
        y: num(p.y),
        rotate: num(p.rotate),
        skew: num(p.skew),
        scaleX: num(p.scaleX, 1),
        scaleY: num(p.scaleY, 1),
      }));

      const idx = raw.length;
      raw.push({
        id: node.id,
        kind: node.kind,
        ...(parentId ? { parent: parentId } : {}),
        props: cleanSnapshotProps(p),
        matrix: mat,
        opacity: round4(shown),
      });
      if (node.kind !== "group") {
        const b = elementBounds(node.kind, p, mat);
        if (b) {
          allBoxes.push(b);
          if (!isFullFrameBackdrop(b, scene.width, scene.height)) boxes.push(b);
        }
      }
      visit(node.children, node.id, mat, shown);
      // Prune empty groups that have no visible surviving descendants.
      if (node.kind === "group" && raw.length === idx + 1) raw.pop();
    }
  };
  visit(roots, undefined, IDENTITY, 1);

  const fallback: BoardBounds = {
    x0: round1(scene.width * 0.1),
    y0: round1(scene.height * 0.1),
    x1: round1(scene.width * 0.9),
    y1: round1(scene.height * 0.9),
  };
  const contentBox = unionBoxes(boxes.length ? boxes : allBoxes, fallback);
  return {
    region: { index, origin, contentBox, elements: raw },
    lastCamera,
  };
}

/** Bootstraps Region 0 from a plain `Handoff` that was captured without board metadata. */
export function bootstrapRegionFromHandoff(prev: Handoff): { region: BoardRegion; lastCamera: BoardCameraPose } {
  const byId = new Map(prev.elements.map((e) => [e.id, e]));
  const cam = byId.get(CAMERA);
  const lastCamera: BoardCameraPose = cam
    ? {
        panX: num(cam.props.panX, prev.width / 2),
        panY: num(cam.props.panY, prev.height / 2),
        zoom: Math.max(1e-4, num(cam.props.zoom, 1)),
      }
    : { panX: prev.width / 2, panY: prev.height / 2, zoom: 1 };

  const skip = new Set<string>();
  const isSkipped = (e: HandoffElement): boolean => {
    if (skip.has(e.id)) return true;
    if (e.id === CAMERA || isBoardInternal(e.id) || e.props.screen || e.opacity <= 0.02) return true;
    if ((e.kind === "path" || e.kind === "text") && num(e.props.drawn, 1) <= 0.01) return true;
    if (e.parent && e.parent !== CAMERA) {
      const p = byId.get(e.parent);
      if (p && isSkipped(p)) {
        skip.add(e.id);
        return true;
      }
    }
    return false;
  };

  // Recompute local matrices without camera transform if elements were under camera.
  const localMat = new Map<string, Mat>();
  const kept: HandoffElement[] = [];
  const boxes: BoardBounds[] = [];
  const allBoxes: BoardBounds[] = [];
  for (const e of prev.elements) {
    if (isSkipped(e)) continue;
    const parent = e.parent === CAMERA ? undefined : e.parent;
    const parentMat = parent ? (localMat.get(parent) ?? IDENTITY) : IDENTITY;
    const m = mul(parentMat, local({
      x: num(e.props.x),
      y: num(e.props.y),
      rotate: num(e.props.rotate),
      skew: num(e.props.skew),
      scaleX: num(e.props.scaleX, 1),
      scaleY: num(e.props.scaleY, 1),
    }));
    localMat.set(e.id, m);
    kept.push({
      id: e.id,
      kind: e.kind,
      ...(parent ? { parent } : {}),
      props: cleanSnapshotProps(e.props),
      matrix: m,
      opacity: round4(e.opacity),
    });
    if (e.kind !== "group") {
      const b = elementBounds(e.kind, e.props, m);
      if (b) {
        allBoxes.push(b);
        if (!isFullFrameBackdrop(b, prev.width, prev.height)) boxes.push(b);
      }
    }
  }
  // Prune empty groups bottom-up.
  const hasChild = new Set<string>();
  for (let i = kept.length - 1; i >= 0; i--) {
    const e = kept[i]!;
    if (e.kind !== "group" || hasChild.has(e.id)) {
      if (e.parent) hasChild.add(e.parent);
    }
  }
  const elements = kept.filter((e) => e.kind !== "group" || hasChild.has(e.id));
  const fallback: BoardBounds = {
    x0: round1(prev.width * 0.1),
    y0: round1(prev.height * 0.1),
    x1: round1(prev.width * 0.9),
    y1: round1(prev.height * 0.9),
  };
  return {
    region: { index: 0, origin: [0, 0], contentBox: unionBoxes(boxes.length ? boxes : allBoxes, fallback), elements },
    lastCamera,
  };
}

function shiftBox(b: BoardBounds, dx: number, dy: number): BoardBounds {
  return { x0: b.x0 + dx, y0: b.y0 + dy, x1: b.x1 + dx, y1: b.y1 + dy };
}

function viewportBounds(view: Required<CameraView>, width: number, height: number, pad = 40): BoardBounds {
  const pts = cameraViewport(view, { width, height });
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return {
    x0: Math.min(...xs) - pad,
    y0: Math.min(...ys) - pad,
    x1: Math.max(...xs) + pad,
    y1: Math.max(...ys) + pad,
  };
}

function boxesOverlap(a: BoardBounds, b: BoardBounds): boolean {
  return a.x1 >= b.x0 && a.x0 <= b.x1 && a.y1 >= b.y0 && a.y0 <= b.y1;
}

/**
 * Builds a subtle hand-drawn connector arrow placed strictly inside the empty gutter between two adjacent regions,
 * never touching or crossing any content box. Returns `undefined` if the gutter is too narrow.
 */
function gutterConnector(
  id: string,
  boxA: BoardBounds,
  originA: [number, number],
  boxB: BoardBounds,
  originB: [number, number],
  width: number,
  height: number,
  color: string,
  seed: number,
): { nodes: SceneNode[]; box: BoardBounds } | undefined {
  const GUTTER_PAD = 36;
  const MIN_SPAN = 64;
  const dOx = originB[0] - originA[0];
  const dOy = originB[1] - originA[1];
  const cxA = (boxA.x0 + boxA.x1) / 2;
  const cyA = (boxA.y0 + boxA.y1) / 2;
  const cxB = (boxB.x0 + boxB.x1) / 2;
  const cyB = (boxB.y0 + boxB.y1) / 2;

  let from: Pt;
  let to: Pt;
  if (Math.abs(dOx) >= Math.abs(dOy)) {
    const right = dOx >= 0;
    const lo = right ? boxA.x1 + GUTTER_PAD : boxB.x1 + GUTTER_PAD;
    const hi = right ? boxB.x0 - GUTTER_PAD : boxA.x0 - GUTTER_PAD;
    const span = hi - lo;
    if (span < MIN_SPAN) return undefined;
    const len = Math.min(span, Math.round(width * 0.16));
    const midX = (lo + hi) / 2;
    const bandLo = Math.max(boxA.y0, boxB.y0) + 40;
    const bandHi = Math.min(boxA.y1, boxB.y1) - 40;
    const y = bandLo < bandHi ? clamp((cyA + cyB) / 2, bandLo, bandHi) : (cyA + cyB) / 2;
    from = right ? [midX - len / 2, y] : [midX + len / 2, y];
    to = right ? [midX + len / 2, y] : [midX - len / 2, y];
  } else {
    const down = dOy >= 0;
    const lo = down ? boxA.y1 + GUTTER_PAD : boxB.y1 + GUTTER_PAD;
    const hi = down ? boxB.y0 - GUTTER_PAD : boxA.y0 - GUTTER_PAD;
    const span = hi - lo;
    if (span < MIN_SPAN) return undefined;
    const len = Math.min(span, Math.round(height * 0.16));
    const midY = (lo + hi) / 2;
    const bandLo = Math.max(boxA.x0, boxB.x0) + 40;
    const bandHi = Math.min(boxA.x1, boxB.x1) - 40;
    const x = bandLo < bandHi ? clamp((cxA + cxB) / 2, bandLo, bandHi) : (cxA + cxB) / 2;
    from = down ? [x, midY - len / 2] : [x, midY + len / 2];
    to = down ? [x, midY + len / 2] : [x, midY - len / 2];
  }

  const shortSide = Math.min(width, height);
  const strokeWidth = Math.max(8, Math.round(shortSide * 0.011));
  const headSize = Math.max(20, Math.round(shortSide * 0.034));
  const geom = connectorGeometry(from, to, {
    bend: seed % 2 === 0 ? -0.1 : 0.1,
    wobble: 1.8,
    headSize,
    headAngle: 30,
    seed: seed * 7 + 3,
  });
  const flat = (pts: Pt[]) => pts.flatMap(([x, y]) => [round1(x), round1(y)]);
  const allPts = [...geom.trail, ...geom.headA, ...geom.headB];
  const pad = strokeWidth;
  const box: BoardBounds = {
    x0: Math.min(...allPts.map((p) => p[0])) - pad,
    y0: Math.min(...allPts.map((p) => p[1])) - pad,
    x1: Math.max(...allPts.map((p) => p[0])) + pad,
    y1: Math.max(...allPts.map((p) => p[1])) + pad,
  };
  const strokeProps: Props = {
    stroke: color,
    strokeWidth,
    fill: "none",
    lineCap: "round",
    lineJoin: "round",
    drawn: 1,
  };
  const nodes: SceneNode[] = [
    { id, kind: "group", parent: BOARD_HISTORY, props: { x: 0, y: 0, opacity: 0 } },
    { id: `${id}.trail`, kind: "path", parent: id, props: { ...strokeProps, points: flat(geom.trail) } },
    { id: `${id}.head.a`, kind: "path", parent: id, props: { ...strokeProps, strokeWidth: round1(strokeWidth * 0.95), points: flat(geom.headA) } },
    { id: `${id}.head.b`, kind: "path", parent: id, props: { ...strokeProps, strokeWidth: round1(strokeWidth * 0.95), points: flat(geom.headB) } },
  ];
  return { nodes, box };
}

/** Compacts a per-frame numeric series into minimal linear keyframes, dropping redundant flat runs. */
function compactKeys(values: number[]): Track["keys"] {
  const keys: Track["keys"] = [];
  for (let f = 0; f < values.length; f++) {
    const v = values[f]!;
    if (f === 0 || f === values.length - 1) {
      keys.push({ at: f, value: v, ...(f > 0 ? { ease: "linear" as const } : {}) });
      continue;
    }
    const prev = values[f - 1]!;
    const next = values[f + 1]!;
    if (Math.abs(v - prev) <= 1e-6 && Math.abs(v - next) <= 1e-6) continue;
    keys.push({ at: f, value: v, ease: "linear" });
  }
  return keys;
}

function readSceneCameraViews(scene: Scene): Required<CameraView>[] {
  const hasCamera = scene.nodes.some((n) => n.id === CAMERA);
  const rest: Required<CameraView> = { panX: scene.width / 2, panY: scene.height / 2, zoom: 1, tilt: 0, pitch: 0, yaw: 0, orbit: 0 };
  if (!hasCamera) return Array.from({ length: scene.frames }, () => ({ ...rest }));
  const views: Required<CameraView>[] = [];
  for (let f = 0; f < scene.frames; f++) {
    const cam = evaluate(scene, f).find((r) => r.id === CAMERA)?.props ?? {};
    views.push({
      panX: num(cam.panX, scene.width / 2),
      panY: num(cam.panY, scene.height / 2),
      zoom: Math.max(1e-4, num(cam.zoom, 1)),
      tilt: num(cam.tilt, 0),
      pitch: num(cam.pitch, 0),
      yaw: num(cam.yaw, 0),
      orbit: num(cam.orbit, 0),
    });
  }
  return views;
}

function blendViews(a: Required<CameraView>, b: Required<CameraView>, u: number, logZoom = false): Required<CameraView> {
  const lerp = (x: number, y: number) => x + (y - x) * u;
  const zoom = logZoom && a.zoom > 0 && b.zoom > 0 ? a.zoom * Math.pow(b.zoom / a.zoom, u) : lerp(a.zoom, b.zoom);
  return {
    panX: lerp(a.panX, b.panX),
    panY: lerp(a.panY, b.panY),
    zoom,
    tilt: lerp(a.tilt, b.tilt),
    pitch: lerp(a.pitch, b.pitch),
    yaw: lerp(a.yaw, b.yaw),
    orbit: lerp(a.orbit, b.orbit),
  };
}

const CAMERA_PROPS = new Set(["panX", "panY", "zoom", "tilt", "pitch", "yaw", "orbit", "x", "y", "rotate", "scaleX", "scaleY", "skew"]);

/**
 * Mounts every accumulated earlier region onto `scene`'s shared continuous canvas under `camera`, animates seamless
 * camera travel from the previous region into this scene's new ground, culls strictly off-screen regions during normal
 * playback for performance, and optionally pulls back at the end to frame the entire accumulated board.
 */
export function composeCanvasBoard(
  scene: Scene,
  previous: Handoff,
  opts: CanvasBoardOptions = {},
): Scene & { board: BoardSceneMeta } {
  const { width: W, height: H, frames } = scene;
  const last = Math.max(0, frames - 1);
  const direction = opts.direction ?? previous.board?.direction ?? "right";
  const dimOpacity = clamp(opts.dimOpacity ?? BOARD_DIM_OPACITY, 0.1, 1);
  const overviewOpacity = clamp(opts.overviewOpacity ?? BOARD_OVERVIEW_OPACITY, 0.2, 1);
  const connectorColor = opts.connectorColor ?? previous.board?.connectorColor ?? "#5e6773";

  // 1. Gather accumulated regions 0 .. k-1 (bootstrapping Region 0 from plain handoff if needed).
  let prevRegions: BoardRegion[];
  let prevCam: BoardCameraPose;
  if (previous.board?.regions.length) {
    prevRegions = previous.board.regions;
    prevCam = previous.board.lastCamera ?? { panX: W / 2, panY: H / 2, zoom: 1 };
  } else {
    const boot = bootstrapRegionFromHandoff(previous);
    prevRegions = [boot.region];
    prevCam = boot.lastCamera;
  }

  const currIndex = prevRegions.length;
  const currOrigin = boardRegionOrigin(currIndex, W, H, direction);
  const prevRegion = prevRegions[prevRegions.length - 1]!;

  // 2. Measure current scene's own content box at its final frame & its own camera trajectory.
  const { region: currSnap } = snapshotRegion(scene, last, currIndex, currOrigin);
  const baseViews = readSceneCameraViews(scene);

  // 3. Plan continuous camera trajectory: travel from prevRegion -> Scene k -> optional whole-board overview pullback.
  const travelEnd = Math.max(1, Math.min(last, Math.round(opts.frames ?? scene.fps * 0.8)));
  const startView: Required<CameraView> = {
    panX: prevCam.panX + (prevRegion.origin[0] - currOrigin[0]),
    panY: prevCam.panY + (prevRegion.origin[1] - currOrigin[1]),
    zoom: prevCam.zoom,
    tilt: 0,
    pitch: 0,
    yaw: 0,
    orbit: 0,
  };
  const arriveView = baseViews[travelEnd]!;

  const doPullback = Boolean(opts.endPullback && prevRegions.length >= 1 && last > travelEnd + 4);
  let pullbackStart = last + 1;
  let pullbackEnd = last + 1;
  let overviewView: Required<CameraView> | undefined;

  if (doPullback) {
    const allRegionBoxes: BoardBounds[] = [
      ...prevRegions.map((r) => shiftBox(r.contentBox, r.origin[0] - currOrigin[0], r.origin[1] - currOrigin[1])),
      currSnap.contentBox,
    ];
    const totalBox = unionBoxes(allRegionBoxes, currSnap.contentBox);
    const framed = frameCameraBounds(totalBox, { width: W, height: H }, 1, BOARD_OVERVIEW_MARGIN);
    overviewView = {
      panX: framed.panX,
      panY: framed.panY,
      zoom: Math.min(1, framed.zoom),
      tilt: 0,
      pitch: 0,
      yaw: 0,
      orbit: 0,
    };

    const avail = last - travelEnd;
    const wantMove = Math.max(12, Math.round(opts.pullbackMoveFrames ?? Math.max(scene.fps * 0.9, 28)));
    const wantHold = Math.max(10, Math.round(opts.pullbackHoldFrames ?? Math.max(scene.fps * 0.9, 28)));
    const minPlay = Math.round(scene.fps * 0.8);
    const pbMove = avail >= wantMove + wantHold + minPlay ? wantMove : Math.max(6, Math.floor(avail * 0.35));
    const pbHold = avail >= wantMove + wantHold + minPlay ? wantHold : Math.max(4, Math.floor(avail * 0.28));
    pullbackStart = Math.max(travelEnd + 1, last - pbMove - pbHold);
    pullbackEnd = Math.min(last, pullbackStart + pbMove);
  }

  const finalViews: Required<CameraView>[] = new Array(frames);
  for (let f = 0; f < frames; f++) {
    if (f <= travelEnd) {
      const u = EASES.smooth(f / travelEnd);
      finalViews[f] = blendViews(startView, arriveView, u, Math.abs(arriveView.zoom - startView.zoom) > 0.05);
    } else if (!doPullback || f < pullbackStart) {
      finalViews[f] = baseViews[f]!;
    } else if (f < pullbackEnd) {
      const from = finalViews[pullbackStart - 1] ?? baseViews[pullbackStart]!;
      const u = EASES.smooth((f - pullbackStart) / Math.max(1, pullbackEnd - pullbackStart));
      finalViews[f] = blendViews(from, overviewView!, u, true);
    } else {
      finalViews[f] = overviewView!;
    }
  }

  // 4. Ensure scene has a `camera` node and every world-space node hangs under it.
  const hasCamera = scene.nodes.some((n) => n.id === CAMERA);
  const existingNodes: SceneNode[] = scene.nodes.map((n) => {
    if (hasCamera || n.parent || n.id === CAMERA || n.props.screen) return n;
    return { ...n, parent: CAMERA };
  });
  const camInitView = finalViews[0]!;
  const camInitMat = decompose(cameraMatrix(camInitView, { width: W, height: H }));
  const camInitProps: Props = {
    x: round4(camInitMat.x),
    y: round4(camInitMat.y),
    rotate: round4(camInitMat.rotate),
    skew: Math.abs(camInitMat.skew) < 1e-9 ? 0 : round4(camInitMat.skew),
    scaleX: round4(camInitMat.scaleX),
    scaleY: round4(camInitMat.scaleY),
    opacity: 1,
    panX: round4(camInitView.panX),
    panY: round4(camInitView.panY),
    zoom: round4(camInitView.zoom),
    tilt: round4(camInitView.tilt),
    pitch: round4(camInitView.pitch),
    yaw: round4(camInitView.yaw),
    orbit: round4(camInitView.orbit),
  };

  const nodes: SceneNode[] = [];
  if (hasCamera) {
    for (const n of existingNodes) {
      nodes.push(n.id === CAMERA ? { ...n, props: { ...n.props, ...camInitProps } } : n);
    }
  } else {
    nodes.push({ id: CAMERA, kind: "group", props: camInitProps }, ...existingNodes);
  }

  // 5. Build viewport bounds per frame for fast culling of strictly off-screen regions.
  const viewports = finalViews.map((v) => viewportBounds(v, W, H, 48));

  // 6. Mount BOARD_HISTORY group + all earlier regions + gutter connectors right after `camera` (behind live scene).
  const historyNodes: SceneNode[] = [{ id: BOARD_HISTORY, kind: "group", parent: CAMERA, props: { x: 0, y: 0, opacity: 1 } }];
  const extraTracks: Track[] = [];

  for (const r of prevRegions) {
    const ox = round1(r.origin[0] - currOrigin[0]);
    const oy = round1(r.origin[1] - currOrigin[1]);
    const groupId = `${BOARD_REGION_PREFIX}${r.index}`;
    const localBox = shiftBox(r.contentBox, ox, oy);
    const isPrev = r.index === prevRegions.length - 1;

    const opacities: number[] = new Array(frames);
    for (let f = 0; f < frames; f++) {
      if (!boxesOverlap(localBox, viewports[f]!)) {
        opacities[f] = 0;
        continue;
      }
      if (f <= travelEnd && isPrev) {
        const u = EASES.smooth(f / travelEnd);
        opacities[f] = round4(1 - (1 - dimOpacity) * u);
      } else if (doPullback && f >= pullbackStart) {
        const u = f >= pullbackEnd ? 1 : EASES.smooth((f - pullbackStart) / Math.max(1, pullbackEnd - pullbackStart));
        opacities[f] = round4(dimOpacity + (overviewOpacity - dimOpacity) * u);
      } else {
        opacities[f] = dimOpacity;
      }
    }

    historyNodes.push({
      id: groupId,
      kind: "group",
      parent: BOARD_HISTORY,
      props: { x: ox, y: oy, opacity: opacities[0]! },
    });
    for (const e of r.elements) {
      historyNodes.push({
        id: `${groupId}.${e.id}`,
        kind: e.kind,
        parent: e.parent ? `${groupId}.${e.parent}` : groupId,
        props: structuredClone(e.props),
      });
    }
    const keys = compactKeys(opacities);
    if (keys.length > 1) extraTracks.push({ target: groupId, prop: "opacity", keys });
  }

  // Subtle gutter journey connectors linking Region 0 -> 1 -> ... -> currIndex.
  const allRegionsForLinks = [
    ...prevRegions.map((r) => ({ origin: r.origin, box: shiftBox(r.contentBox, r.origin[0] - currOrigin[0], r.origin[1] - currOrigin[1]) })),
    { origin: currOrigin, box: currSnap.contentBox },
  ];
  for (let j = 1; j < allRegionsForLinks.length; j++) {
    const a = allRegionsForLinks[j - 1]!;
    const b = allRegionsForLinks[j]!;
    const linkId = `${BOARD_CONNECTOR_PREFIX}.${j}`;
    const link = gutterConnector(linkId, a.box, a.origin, b.box, b.origin, W, H, connectorColor, j);
    if (!link) continue;

    const isLatestLink = j === allRegionsForLinks.length - 1;
    const opacities: number[] = new Array(frames);
    for (let f = 0; f < frames; f++) {
      if (!boxesOverlap(link.box, viewports[f]!)) {
        opacities[f] = 0;
        continue;
      }
      if (isLatestLink && f <= travelEnd) {
        const u = EASES.smooth(clamp((f - 2) / Math.max(1, travelEnd * 0.55), 0, 1));
        opacities[f] = round4(0.55 * u);
      } else if (doPullback && f >= pullbackStart) {
        const u = f >= pullbackEnd ? 1 : EASES.smooth((f - pullbackStart) / Math.max(1, pullbackEnd - pullbackStart));
        opacities[f] = round4(0.55 + 0.17 * u);
      } else {
        opacities[f] = 0.55;
      }
    }
    link.nodes[0]!.props.opacity = opacities[0]!;
    historyNodes.push(...link.nodes);
    const keys = compactKeys(opacities);
    if (keys.length > 1) extraTracks.push({ target: linkId, prop: "opacity", keys });
  }

  const camIdx = nodes.findIndex((n) => n.id === CAMERA);
  nodes.splice(camIdx + 1, 0, ...historyNodes);

  // 7. Write compacted camera tracks from finalViews.
  const series: Record<string, number[]> = {
    panX: [], panY: [], zoom: [], tilt: [], pitch: [], yaw: [], orbit: [],
    x: [], y: [], rotate: [], skew: [], scaleX: [], scaleY: [],
  };
  for (let f = 0; f < frames; f++) {
    const v = finalViews[f]!;
    const m = decompose(cameraMatrix(v, { width: W, height: H }));
    series.panX!.push(round4(v.panX));
    series.panY!.push(round4(v.panY));
    series.zoom!.push(round4(v.zoom));
    series.tilt!.push(round4(v.tilt));
    series.pitch!.push(round4(v.pitch));
    series.yaw!.push(round4(v.yaw));
    series.orbit!.push(round4(v.orbit));
    series.x!.push(round4(m.x));
    series.y!.push(round4(m.y));
    series.rotate!.push(round4(m.rotate));
    series.skew!.push(Math.abs(m.skew) < 1e-9 ? 0 : round4(m.skew));
    series.scaleX!.push(round4(m.scaleX));
    series.scaleY!.push(round4(m.scaleY));
  }
  const cameraTracks: Track[] = [];
  for (const [prop, vals] of Object.entries(series)) {
    const keys = compactKeys(vals);
    if (keys.length > 1) cameraTracks.push({ target: CAMERA, prop, keys });
  }

  const keptTracks = scene.tracks.filter((t) => !(t.target === CAMERA && CAMERA_PROPS.has(t.prop)));

  return {
    ...scene,
    nodes,
    tracks: [...keptTracks, ...cameraTracks, ...extraTracks],
    board: {
      index: currIndex,
      origin: currOrigin,
      previous: prevRegions,
      direction,
      connectorColor,
    },
  };
}
