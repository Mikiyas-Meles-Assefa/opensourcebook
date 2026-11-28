// Scene boundaries retain resolved values, rather than replaying the old scene's commands.
import { EASES } from "../core/ease.ts";
import { evaluate, sample } from "../core/evaluate.ts";
import { featureEnabled, type FeatureFlags } from "../core/features.ts";
import type { Props, Resolved, Scene, SceneNode, Track } from "../core/types.ts";
import { decompose, IDENTITY, invert, local, mul, type Mat } from "../motion/matrix.ts";

export type TransitionMode = "cut" | "carry" | "continuous";
export type TransitionDirection = "left" | "right" | "up" | "down";
export type Transition = { mode: TransitionMode; frames?: number; direction?: TransitionDirection };
/** The group that holds the previous scene's departing things while they leave. */
export const CONTINUOUS_EXIT = "__continuous_exit";
const EXIT_PREFIX = "__prev.";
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

/**
 * Blend matching ids into the new scene's own motion, retaining every key after the entry. A `continuous` transition
 * also treats the two scenes as one canvas: what the old scene had and the new one does not travels off one edge while
 * what is new travels on from the opposite edge (`direction` is the way the canvas travels; `left` by default).
 */
export function carry(scene: Scene, previous: Handoff | undefined, transition: Transition = { mode: "carry" }, features?: Partial<FeatureFlags>): ContinuousScene {
  if (transition.mode === "cut" || !featureEnabled("continuity", features)) return scene;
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
  const nodes = [...scene.nodes];
  if (transition.mode === "continuous") {
    const [axis, sign] = ({ left: ["x", -1], right: ["x", 1], up: ["y", -1], down: ["y", 1] } as const)[transition.direction ?? "left"];
    const span = axis === "x" ? scene.width : scene.height;
    const slide = (target: string, prop: string, from: number, to: number) => tracks.push({ target, prop, keys: [{ at: 0, value: from }, { at: end, value: to, ease: "smooth" }] });
    // What the new scene brings that the old one did not have comes in from the far edge.
    const arriving = new Set(scene.nodes.filter((n) => !n.parent && n.id !== "camera" && !n.props.screen && old.get(n.id)?.kind !== n.kind).map((n) => n.id));
    // Tracks in a built scene are final, so the slide is added to the node's own motion here, a key a frame.
    for (const id of arriving) {
      const own = scene.tracks.find((t) => t.target === id && t.prop === axis);
      const rest = scene.nodes.find((n) => n.id === id)?.props[axis];
      const base = (f: number) => { const v = own ? sample(own.keys, f) : rest; return typeof v === "number" ? v : 0; };
      replaced.add(id + "\0" + axis);
      tracks.push({ target: id, prop: axis, keys: [...Array.from({ length: end + 1 }, (_, f) => ({ at: f, value: base(f) - sign * span * (1 - EASES.smooth(f / end)), ease: "linear" as const })), ...(own?.keys.filter((k) => k.at > end) ?? [])] });
    }
    // What the old scene had that the new one does not leaves from the near edge, as a copy of what was on screen.
    const members = new Map<string, string>();
    for (const e of previous.elements) if (!e.parent) members.set(e.id, e.id); else if (members.has(e.parent)) members.set(e.id, members.get(e.parent)!);
    const kept = new Set<string>();
    for (const [id, top] of members) if (next.get(id)?.kind === old.get(id)?.kind && next.has(id)) kept.add(top);
    const leaving = previous.elements.filter((e) => !e.parent && e.id !== "camera" && !e.props.screen && e.opacity > 0.05 && !kept.has(e.id)).map((e) => e.id);
    if (leaving.length) {
      const gone = new Set(leaving);
      const copy: SceneNode[] = [{ id: CONTINUOUS_EXIT, kind: "group", props: { x: 0, y: 0, opacity: 1 } }];
      for (const e of previous.elements) {
        const top = members.get(e.id)!;
        if (!gone.has(top)) continue;
        copy.push({ id: EXIT_PREFIX + e.id, kind: e.kind, parent: e.parent ? EXIT_PREFIX + e.parent : CONTINUOUS_EXIT, props: structuredClone(e.props) });
      }
      nodes.unshift(...copy);
      slide(CONTINUOUS_EXIT, axis, 0, sign * span);
      slide(CONTINUOUS_EXIT, "opacity", 1, 0);
    }
  }
  return { ...scene, nodes, transition: { ...transition, frames: end }, tracks: [...scene.tracks.filter((t) => !replaced.has(t.target + "\0" + t.prop)), ...tracks] };
}
