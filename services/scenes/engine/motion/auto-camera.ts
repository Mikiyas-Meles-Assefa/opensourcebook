// Plans from the expanded scene, so kit geometry, word timing and parent transforms share the renderer's coordinates.
import { compile, when } from "../core/compile.ts";
import { evaluate } from "../core/evaluate.ts";
import { featureEnabled } from "../core/features.ts";
import type { CompileContext, Ease, NodeSpec, Props, Resolved, SceneDoc, Step } from "../core/types.ts";
import { cameraProps, frameCameraBounds, usesCamera, type CameraBounds, type CameraView } from "./camera.ts";
import { polyline, type Pt } from "./geometry.ts";
import { apply, IDENTITY, local, mul, type Mat } from "./matrix.ts";

export type AutoCameraStyle = {
  // A non-overshooting easing name; descriptive or unknown feels fall back to smooth motion.
  feel?: string;
  minZoomGain?: number;
  holdFrames?: number;
  zoomGapFrames?: number;
  endPullback?: boolean;
  maxZoom?: number;
  moveFrames?: number;
};
export type CameraBeat = { at: number; ids: string[] };

// Anchor each cluster to its first arrival: a long stagger must not chain into one endless beat.
export function clusterCameraBeats(arrivals: { at: number; id: string }[], windowFrames: number): CameraBeat[] {
  const beats: CameraBeat[] = [];
  for (const arrival of [...arrivals].sort((a, b) => a.at - b.at)) {
    const previous = beats.at(-1);
    if (previous && arrival.at - previous.at <= windowFrames) previous.ids.push(arrival.id);
    else beats.push({ at: arrival.at, ids: [arrival.id] });
  }
  return beats;
}
const number = (v: unknown, fallback: number) => typeof v === "number" && Number.isFinite(v) ? v : fallback;
const union = (boxes: CameraBounds[]): CameraBounds | undefined => boxes.length ? {
  x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)),
  x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)),
} : undefined;

// Full subject bounds, including the part still being drawn, with opacity inherited down the tree.
function subjects(roots: Resolved[], ctx: CompileContext, births: Map<string, number>, frame: number): Map<string, CameraBounds> | undefined {
  const found = new Map<string, CameraBounds>();
  let unknown = false;
  const visit = (r: Resolved, parent: Mat, opacity: number) => {
    const p: Props = r.props;
    if (p.screen || frame < (births.get(r.id) ?? 0)) return;
    opacity *= number(p.opacity, 1);
    if (opacity <= 0.001) return;
    const m = mul(parent, local({ x: number(p.x, 0), y: number(p.y, 0), rotate: number(p.rotate, 0), skew: number(p.skew, 0), scaleX: number(p.scaleX, 1), scaleY: number(p.scaleY, 1) }));
    let points: Pt[] = [];
    if (r.kind === "path" && number(p.drawn, 1) > 0) {
      if (Array.isArray(p.points) && !p.d) {
        // The control polygon encloses a smooth path, including its quadratic curves.
        points = polyline(p.points, false);
      } else unknown = true; // Never guess framing around an unmeasured SVG path.
    } else if (r.kind === "text" && number(p.drawn, 1) > 0) {
      const size = number(p.size, 60);
      const text = String(p.text ?? "");
      const measured = p.tw === undefined ? ctx.measure?.({ clusters: [text], font: String(p.font ?? ctx.theme.fonts.body), weight: number(p.weight, 400) }) : undefined;
      const w = number(p.tw, measured ? (measured.edges.at(-1) ?? 0) * size : text.length * size) + Math.max(0, text.length - 1) * Math.abs(number(p.tracking, 0));
      const h = Math.max(size * 1.3, measured ? (measured.ascent + measured.descent) * size : 0);
      const x = p.anchor === "start" ? 0 : p.anchor === "end" ? -w : -w / 2;
      points = [[x, -h / 2], [x + w, h / 2]];
      // All four corners are needed when the text rotates or skews.
      points.push([x, h / 2], [x + w, -h / 2]);
    } else if (r.kind === "image") {
      const w = number(p.w, 0) / 2, h = number(p.h, 0) / 2;
      points = [[-w, -h], [w, -h], [w, h], [-w, h]];
    }
    if (points.length) {
      const pad = Math.max(number(p.strokeWidth, 0), number(p.borderWidth, 0)) / 2;
      const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
      const [l, t, rr, b] = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
      const world = ([[l, t], [rr, t], [rr, b], [l, b]] as Pt[]).map((p) => apply(m, p));
      found.set(r.id, { x0: Math.min(...world.map((p) => p[0])), y0: Math.min(...world.map((p) => p[1])), x1: Math.max(...world.map((p) => p[0])), y1: Math.max(...world.map((p) => p[1])) });
    }
    for (const child of r.children) visit(child, m, opacity);
  };
  roots.forEach((r) => visit(r, IDENTITY, 1));
  return unknown ? undefined : found;
}

/** Returns the original document when disabled, manually framed, unmeasurable, or too short for a readable move. */
export function planAutoCamera(doc: SceneDoc, ctx: CompileContext, style: AutoCameraStyle = {}): SceneDoc {
  if (!featureEnabled("autoCamera", ctx.features) || usesCamera(doc)) return doc;
  const move = Math.max(1, Math.round(number(style.moveFrames, ctx.fps * 0.8)));
  const hold = Math.max(0, Math.round(number(style.holdFrames, ctx.fps * 1.2)));
  const gap = Math.max(0, Math.round(number(style.zoomGapFrames, ctx.fps * 0.8)));
  const spacing = Math.max(hold, gap);
  const gain = Math.max(0, number(style.minZoomGain, 0.15)); // fractional gain over the current zoom
  const maxZoom = Math.max(1, number(style.maxZoom, 3));
  const ease: Ease = ["linear", "in", "out"].includes(style.feel ?? "") ? style.feel as Ease : "smooth";
  const last = ctx.frames - 1;
  const pullback = style.endPullback !== false;
  const returnAt = last - move - hold;
  const latest = pullback ? returnAt - spacing - move : last - move - hold;
  if (latest < 0) return doc;

  const births = new Map<string, number>();
  const kinds = Object.assign({}, ...(ctx.kits ?? []).map((kit) => kit.kinds)) as NonNullable<NonNullable<CompileContext["kits"]>[number]["kinds"]>;
  const expand = (node: NodeSpec, at: number): NodeSpec[] => {
    const make = kinds[node.kind];
    if (make && !["group", "path", "text", "image"].includes(node.kind)) return make(node, ctx).flatMap((part) => expand(part, at));
    births.set(node.id, at);
    return [node];
  };
  // enter=none intentionally has no opacity track; retain its authored birth separately.
  const expanded: SceneDoc = { ...doc, steps: doc.steps.map((step) => ({ ...step, ...(step.add ? { add: step.add.flatMap((node) => expand(node, when(step.at, ctx))) } : {}) })) };
  const scene = compile(expanded, ctx);
  const samples: Map<string, CameraBounds>[] = [];
  const arrivals: { at: number; id: string }[] = [];
  let previous = new Set<string>();
  for (let f = 0; f <= last; f++) {
    const sample = subjects(evaluate(scene, f), ctx, births, f);
    if (!sample) return doc;
    for (const id of sample.keys()) if (!previous.has(id)) arrivals.push({ at: f, id });
    previous = new Set(sample.keys());
    samples.push(sample);
  }
  const beats = clusterCameraBeats(arrivals, Math.max(1, Math.round(ctx.fps * 0.2)));
  const envelope = (ids: Set<string> | undefined, from: number, to: number) => {
    let box: CameraBounds | undefined;
    for (let f = from; f <= to; f++) {
      const boxes = [...samples[f]!.entries()].filter(([id]) => !ids || ids.has(id)).map(([, b]) => b);
      box = union([...(box ? [box] : []), ...boxes]);
    }
    return box;
  };
  // A box sits within a view's framed margin, or shows in the view at all.
  const inside = (box: CameraBounds, v: CameraView) => (box.x0 - v.panX) * v.zoom >= -ctx.width * 0.42 && (box.x1 - v.panX) * v.zoom <= ctx.width * 0.42 && (box.y0 - v.panY) * v.zoom >= -ctx.height * 0.42 && (box.y1 - v.panY) * v.zoom <= ctx.height * 0.42;
  const overlaps = (box: CameraBounds, v: CameraView) => (box.x1 - v.panX) * v.zoom > -ctx.width / 2 && (box.x0 - v.panX) * v.zoom < ctx.width / 2 && (box.y1 - v.panY) * v.zoom > -ctx.height / 2 && (box.y0 - v.panY) * v.zoom < ctx.height / 2;
  let view = cameraProps(ctx) as CameraView;
  let available = 0;
  const changes: Step[] = [];
  for (let i = 0; i < beats.length; i++) {
    const beat = beats[i]!;
    const at = Math.max(available, beat.at);
    if (at > latest) break;
    const ids = new Set(beat.ids);
    // Arrivals during the reading hold share the next view instead of queuing stale moves.
    while (beats[i + 1] && beats[i + 1]!.at <= at) for (const id of beats[++i]!.ids) ids.add(id);
    // Keep a subject whole even if a later beat needs no camera change.
    const until = pullback ? returnAt : last;
    const box = envelope(ids, at, until);
    if (!box) continue;
    let next = frameCameraBounds(box, ctx, maxZoom);
    const closer = next.zoom > view.zoom * (1 + gain);
    if (inside(box, view) && !closer) continue;
    if (!closer) {
      // Not a push-in: travel to the arrival at the zoom already set, and when it is too big for that, step back to
      // keep what is in view together with it. Framing the arrival alone would crop out the subject that stays.
      const travel = { panX: next.panX, panY: next.panY, zoom: view.zoom };
      if (inside(box, travel)) next = travel;
      else {
        const shown = new Set([...ids, ...[...samples[at]!.entries()].filter(([, b]) => overlaps(b, view)).map(([id]) => id)]);
        next = frameCameraBounds(envelope(shown, at, until) ?? box, ctx, maxZoom);
      }
    }
    changes.push({ at, move: { frames: move, ease }, set: { camera: next } });
    view = next;
    available = at + move + spacing;
  }
  if (changes.length && pullback) {
    const box = envelope(undefined, returnAt, last);
    if (box) {
      const overview = frameCameraBounds(box, ctx, 1);
      if (Math.abs(overview.zoom - view.zoom) > 1e-6 || Math.abs(overview.panX - view.panX) > 1 || Math.abs(overview.panY - view.panY) > 1) {
        changes.push({ at: returnAt, move: { frames: move, ease }, set: { camera: overview } });
      }
    }
  }
  return changes.length ? { ...doc, steps: [...doc.steps, ...changes] } : doc;
}
