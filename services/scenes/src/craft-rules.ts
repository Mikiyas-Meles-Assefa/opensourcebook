/** Measurements shared by viewer reports and render callers. No render side effects. */
import { featureEnabled, type FeatureFlags } from "../engine/core/features.ts";
import type { Resolved, Scene } from "../engine/core/types.ts";
import { evaluate } from "../engine/core/evaluate.ts";
import { apply, local, mul, IDENTITY, type Mat } from "../engine/motion/matrix.ts";
import { polyline } from "../engine/motion/geometry.ts";
import { inventory, type Rect } from "../pipeline/lib/look.ts";

export type CraftIssue = { rule: "stroke" | "label-crossing" | "subject" | "size-tiers" | "signature"; beat: string; at: number; ids: string[]; value: number; limit: number; severity: "warning" | "error"; blocking: boolean; text: string };
export type CraftMetrics = { beat: string; at: number; minStrokePoints: number | null; labelCrossings: number; subjectCoverage: number; textTiers: number; elementTiers: number };
export type CraftReport = { metrics: CraftMetrics[]; signatureUses: number; issues: CraftIssue[]; blocking: boolean };
const n = (v: unknown, d = 0) => typeof v === "number" && Number.isFinite(v) ? v : d;
const area = (b: Rect) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
/** Segment/rectangle clipping, including strokes that touch the label edge. */
export function crossesLabel(a: [number, number], b: [number, number], box: Rect, radius = 0): boolean {
  let lo = 0, hi = 1;
  for (const [p, q] of [[-(b[0] - a[0]), a[0] - box.x0 + radius], [b[0] - a[0], box.x1 - a[0] + radius], [-(b[1] - a[1]), a[1] - box.y0 + radius], [b[1] - a[1], box.y1 - a[1] + radius]]) {
    if (p === 0) { if (q! < 0) return false; continue; }
    const r = q! / p!;
    if (p! < 0) lo = Math.max(lo, r); else hi = Math.min(hi, r);
    if (lo > hi) return false;
  }
  return true;
}
/** Cluster nearby sizes using a fixed 20% tolerance from each cluster's first member. */
export function sizeTiers(sizes: number[]): number {
  let base = 0, count = 0;
  for (const size of sizes.filter((s) => s > 0 && Number.isFinite(s)).sort((a, b) => a - b)) if (!base || size > base * 1.2) { base = size; count++; }
  return count;
}
export function measureCraftFrame(scene: Scene, frame: number, beat: string, at = frame / scene.fps): { metrics: CraftMetrics; issues: CraftIssue[] } {
  const issues: CraftIssue[] = [];
  const shown = inventory(scene, frame).filter((t) => t.opacity >= 0.6);
  const labels = shown.filter((t) => t.kind === "text");
  const strokes: { id: string; width: number; points: [number, number][] }[] = [];
  const walk = (nodes: Resolved[], parent: Mat, opacity: number) => {
    for (const node of nodes) {
      const p = node.props;
      const m = mul(parent, local({ x: n(p.x), y: n(p.y), rotate: n(p.rotate), skew: n(p.skew), scaleX: n(p.scaleX, 1), scaleY: n(p.scaleY, 1) }));
      const o = opacity * n(p.opacity, 1);
      if (node.kind === "path" && o * n(p.strokeOpacity, 1) >= 0.6 && p.stroke && p.stroke !== "none" && p.stroke !== "transparent" && Array.isArray(p.points) && n(p.drawn, 1) > 0.95) {
        // Smallest singular value handles rotated and nonuniform parent scales.
        const sum = m[0] ** 2 + m[1] ** 2 + m[2] ** 2 + m[3] ** 2;
        const det = m[0] * m[3] - m[1] * m[2];
        const scale = Math.sqrt(Math.max(0, (sum - Math.sqrt(Math.max(0, sum * sum - 4 * det * det))) / 2));
        const points: [number, number][] = [];
        for (const point of polyline(p.points, !!p.smooth)) points.push(apply(m, point));
        if (p.closed && points.length > 1) points.push(points[0]!);
        strokes.push({ id: node.id, width: n(p.strokeWidth, 6) * scale, points });
      }
      walk(node.children, m, o);
    }
  };
  walk(evaluate(scene, frame), IDENTITY, 1);
  const add = (rule: CraftIssue["rule"], ids: string[], value: number, limit: number, error: boolean, text: string) => issues.push({ rule, beat, at, ids, value, limit, severity: error ? "error" : "warning", blocking: error, text });
  const phoneScale = 360 / Math.min(scene.width, scene.height);
  for (const s of strokes) if (s.width > 0 && s.width * phoneScale < 1.5) add("stroke", [s.id], s.width * phoneScale, 1.5, s.width * phoneScale < 0.5, `${s.id} has a ${ (s.width * phoneScale).toFixed(2) } point stroke on a phone; use at least 1.5.`);
  let crossings = 0;
  for (const s of strokes) for (const label of labels) {
    if (s.id === label.id) continue;
    if (s.points.slice(1).some((p, i) => crossesLabel(s.points[i]!, p, label.box, s.width / 2))) {
      crossings++;
      add("label-crossing", [s.id, label.id], 1, 0, true, `${s.id} crosses the label ${label.text ?? label.id}.`);
    }
  }
  const frameArea = scene.width * scene.height;
  const subject = new Map<string, Rect>();
  for (const t of shown.filter((t) => t.kind !== "text" && area(t.box) < frameArea * 0.9)) {
    const key = t.owner.split(".")[0]!;
    const b = { x0: Math.max(0, t.box.x0), y0: Math.max(0, t.box.y0), x1: Math.min(scene.width, t.box.x1), y1: Math.min(scene.height, t.box.y1) };
    const old = subject.get(key);
    subject.set(key, old ? { x0: Math.min(old.x0, b.x0), y0: Math.min(old.y0, b.y0), x1: Math.max(old.x1, b.x1), y1: Math.max(old.y1, b.y1) } : b);
  }
  const coverage = Math.max(0, ...[...subject.values()].map((b) => area(b) / frameArea));
  // A type-only scene's main subject is its largest piece of writing.
  const subjectCoverage = subject.size ? coverage : Math.max(0, ...labels.map((t) => area(t.box) / frameArea));
  if (shown.length && subjectCoverage < 1 / 3) add("subject", [], subjectCoverage, 1 / 3, subjectCoverage < 0.06, `The main subject fills ${(subjectCoverage * 100).toFixed(1)}% of the frame; aim for at least a third.`);
  const textTiers = sizeTiers(labels.map((t) => t.size ?? 0));
  const elementTiers = sizeTiers([...subject.values()].map((b) => Math.sqrt(area(b))));
  if (Math.max(textTiers, elementTiers) > 3) add("size-tiers", [], Math.max(textTiers, elementTiers), 3, Math.max(textTiers, elementTiers) > 5, `The frame has ${textTiers} text size tiers and ${elementTiers} element size tiers; use at most three of each.`);
  return { metrics: { beat, at, minStrokePoints: strokes.length ? Math.min(...strokes.map((s) => s.width * phoneScale)) : null, labelCrossings: crossings, subjectCoverage, textTiers, elementTiers }, issues };
}
/** Signature effects opt in through events: emit signature, or data.signature=true. */
export function measureCraftVideo(scenes: { id: string; scene: Scene; offset: number }[], features?: Partial<FeatureFlags>): CraftReport | undefined {
  if (!featureEnabled("craftRules", features)) return undefined;
  const metrics: CraftMetrics[] = [], issues: CraftIssue[] = [];
  let signatureUses = 0;
  const seen = new Set<string>();
  for (const { id, scene, offset } of scenes) {
    for (let f = 0; f < scene.frames; f += Math.max(1, Math.round(scene.fps / 2))) {
      const measured = measureCraftFrame(scene, f, id, offset + f / scene.fps);
      metrics.push(measured.metrics);
      for (const issue of measured.issues) {
        const key = JSON.stringify([id, issue.rule, issue.ids]);
        if (!seen.has(key)) { seen.add(key); issues.push(issue); }
      }
    }
    for (const event of scene.events) if (event.name === "signature" || event.data?.signature === true) {
      signatureUses++;
      if (signatureUses > 2) issues.push({ rule: "signature", beat: id, at: offset + (event.at ?? 0) / scene.fps, ids: [], value: signatureUses, limit: 2, severity: signatureUses > 3 ? "error" : "warning", blocking: signatureUses > 3, text: `The signature effect is used ${signatureUses} times in this video; use it at most twice.` });
    }
  }
  return { metrics, signatureUses, issues, blocking: issues.some((i) => i.blocking) };
}
