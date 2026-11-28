// Scene boundaries retain resolved values, rather than replaying the old scene's commands.
import { evaluate } from "../core/evaluate.ts";
import { featureEnabled, type FeatureFlags } from "../core/features.ts";
import type { Props, Resolved, Scene, Track } from "../core/types.ts";
import { decompose, IDENTITY, invert, local, mul, type Mat } from "../motion/matrix.ts";

export type Transition = { mode: "cut" | "carry"; frames?: number };
export type HandoffElement = { id: string; kind: Resolved["kind"]; parent?: string; props: Props; matrix: Mat; opacity: number };
export type Handoff = { width: number; height: number; background: string; elements: HandoffElement[] };
export type ContinuousScene = Scene & { transition?: Transition };
export function handoff(scene: Scene, frame = scene.frames - 1): Handoff {
  const elements: HandoffElement[] = [];
  const visit = (nodes: Resolved[], parent: string | undefined, world: Mat, opacity = 1) => {
    for (const node of nodes) {
      const p = node.props;
      const n = (key: string, fallback = 0) => typeof p[key] === "number" ? p[key] as number : fallback;
      const matrix = mul(world, local({ x: n("x"), y: n("y"), rotate: n("rotate"), skew: n("skew"), scaleX: n("scaleX", 1), scaleY: n("scaleY", 1) }));
      const shown = opacity * n("opacity", 1);
      elements.push({ id: node.id, kind: node.kind, parent, props: structuredClone(p), matrix, opacity: shown });
      visit(node.children, node.id, matrix, shown);
    }
  };
  visit(evaluate(scene, frame), undefined, IDENTITY);
  return { width: scene.width, height: scene.height, background: scene.background, elements };
}

/** Blend matching ids into the new scene's own motion, retaining every key after the entry. */
export function carry(scene: Scene, previous: Handoff | undefined, transition: Transition = { mode: "carry" }, features?: Partial<FeatureFlags>): ContinuousScene {
  if (transition.mode !== "carry" || !featureEnabled("continuity", features)) return scene;
  if (!previous) return { ...scene, transition };
  if (previous.width !== scene.width || previous.height !== scene.height) throw new Error("carry needs scenes with the same frame size");
  if (transition.frames !== undefined && (!Number.isFinite(transition.frames) || transition.frames <= 0)) throw new Error("carry frames must be a positive finite number");
  const end = Math.max(1, Math.min(scene.frames - 1, Math.round(transition.frames ?? scene.fps * 0.6)));
  const old = new Map(previous.elements.map((e) => [e.id, e]));
  const initial = handoff(scene, 0);
  const next = new Map(initial.elements.map((e) => [e.id, e]));
  const goals = new Map(handoff(scene, end).elements.map((e) => [e.id, e]));
  const tracks: Track[] = [];
  const replaced = new Set<string>();
  for (const node of initial.elements) {
    const before = old.get(node.id);
    if (!before || before.kind !== node.kind) continue;
    const parent = node.parent ? old.get(node.parent) ?? next.get(node.parent) : undefined;
    const pose = decompose(parent ? mul(invert(parent.matrix), before.matrix) : before.matrix);
    const from = { ...before.props, ...pose, opacity: before.opacity / (parent?.opacity || 1) };
    const goal = goals.get(node.id)!.props;
    for (const [prop, value] of Object.entries(from)) {
      if (goal[prop] === undefined) continue;
      const existing = scene.tracks.find((t) => t.target === node.id && t.prop === prop);
      replaced.add(node.id + "\0" + prop);
      tracks.push({ target: node.id, prop, keys: [{ at: 0, value }, { at: end, value: goal[prop]!, ease: "smooth" }, ...(existing?.keys.filter((k) => k.at > end) ?? [])] });
    }
  }
  return { ...scene, transition: { ...transition, frames: end }, tracks: [...scene.tracks.filter((t) => !replaced.has(t.target + "\0" + t.prop)), ...tracks] };
}
