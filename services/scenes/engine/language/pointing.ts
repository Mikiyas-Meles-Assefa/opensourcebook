/** Pointing is a behavior, so existing `do point target mode=react` syntax works. */
import { featureEnabled } from "../core/features.ts";
import type { Behavior, NodeSpec, Props, Track } from "../core/types.ts";
import { bounds } from "../motion/geometry.ts";
import { apply, invert, decompose, type Mat } from "../motion/matrix.ts";
import { num, str, unique, worldOutline } from "../motion/util.ts";

export const POINTING_MODES = ["react", "dim", "zoom", "pullout", "redraw", "label"] as const;
export type PointingMode = typeof POINTING_MODES[number];
export type PointingStyle = { mode?: PointingMode; color?: string; dim?: number; grow?: number };
export function pointingMode(value: unknown, style: PointingStyle = {}): PointingMode {
  const mode = value ?? style.mode ?? "react";
  if (!POINTING_MODES.includes(mode as PointingMode)) throw new Error(`unknown pointing mode ${String(mode)}`);
  return mode as PointingMode;
}

/** A disabled call writes nothing: callers can retain their legacy ring branch. */
export function point(a: Parameters<Behavior>[0], style: PointingStyle = {}): Track[] {
  const { ctx, tools, target, start, args } = a;
  if (!featureEnabled("pointing", ctx.features)) return [];
  let mode = pointingMode(args.mode, style);
  const frames = Math.max(1, Math.round(num(args.frames, ctx.theme.moveFrames)));
  const color = args.color ?? style.color ?? "accent";
  const tracks: Track[] = [];
  const move = (id: string, prop: string, from: number | string, to: number | string, blend?: Track["blend"]) => tracks.push({ target: id, prop, blend, keys: [{ at: start, value: from }, { at: start + frames, value: to, ease: "smooth" }] });
  const tree = (id: string): string[] => [id, ...tools.children(id).flatMap(tree)];
  if (mode === "react") {
    for (const prop of ["scaleX", "scaleY"]) move(target, prop, 1, num(args.grow, style.grow ?? 1.06), "multiply");
    move(target, "y", 0, -Math.min(ctx.width, ctx.height) * 0.008, "add");
    for (const id of tree(target)) if (tools.kind(id) !== "group") {
      const prop = tools.kind(id) === "path" ? "stroke" : "color";
      move(id, prop, str(tools.value(id, prop, start), "ink"), str(color, "accent"));
    }
    return tracks;
  }
  if (mode === "dim") {
    const related = new Set(tree(target));
    for (let p = tools.parent(target); p; p = tools.parent(p)) related.add(p);
    // Dim only leaves, once; dimming a parent as well would multiply the fade.
    for (const id of tools.select("**")) if (!related.has(id) && tools.kind(id) !== "group") move(id, "opacity", 1, Math.max(ctx.theme.style?.read?.dim ?? 0.5, num(args.amount, style.dim ?? 0.6)), "multiply");
    return tracks;
  }
  const leaves = tree(target).filter((id) => tools.kind(id) !== "group");
  // A label writes the target's own words; a text target keeps them in its lines.
  const text = mode === "label" ? str(args.text, str(tools.value(target, "text", start), "") || leaves.filter((id) => tools.kind(id) === "text").map((id) => str(tools.value(id, "text", start), "")).filter(Boolean).join(" ")) : "";
  if (mode === "label" && !text) {
    if (args.mode !== undefined) throw new Error("point label needs text= or a text target");
    // The style's own way has nothing to write here, so the part is redrawn in the accent instead.
    mode = "redraw";
  }
  const outline = leaves.flatMap((id) => worldOutline(tools, id, start));
  if (!outline.length) return [];
  const cameraBack = mode === "zoom" && tools.has("camera") ? invert(tools.matrix("camera", start) as Mat) : undefined;
  const b = bounds(cameraBack ? outline.map((p) => apply(cameraBack, p)) : outline);
  if (mode === "zoom") {
    if (!tools.has("camera")) throw new Error("point zoom needs a camera step in the scene");
    const zoom = Math.min(ctx.width / Math.max(1, b.w * 1.5), ctx.height / Math.max(1, b.h * 1.5), num(args.zoom, 3));
    for (const [prop, value] of Object.entries({ panX: b.cx, panY: b.cy, zoom })) move("camera", prop, num(tools.value("camera", prop, start), prop === "zoom" ? 1 : (prop === "panX" ? ctx.width : ctx.height) / 2), value);
    return tracks;
  }
  const id = unique(tools, `${target}.point`);
  const reveal = (node: NodeSpec) => {
    tools.spawn(node);
    tracks.push({ target: node.id, prop: "opacity", keys: [{ at: 0, value: 0 }, { at: start, value: 1, ease: "step" }] });
    move(node.id, "drawn", 0, 1);
  };
  if (mode === "label") {
    const look = ctx.theme.roles?.label;
    const size = Math.min(ctx.width, ctx.height) * (look?.size ?? 0.04);
    const font = ctx.theme.fonts[look?.font ?? "body"] ?? ctx.theme.fonts.body;
    const lettering = look?.case === "upper" ? text.toUpperCase() : text;
    const tw = (ctx.measure?.({ clusters: Array.from(lettering), font, weight: look?.weight ?? 700 }).edges.at(-1) ?? lettering.length * 0.6) * size;
    reveal({ id, kind: "text", props: { screen: 1, text: lettering, tw, x: num(args.x, b.cx), y: num(args.y, b.y1 + 30), size, font, weight: look?.weight ?? 700, color: look?.color ?? color } });
  } else if (mode === "redraw") {
    // Trace the real paths; a text/image uses its framing outline.
    for (const [i, leaf] of leaves.entries()) reveal({ id: `${id}.${i}`, kind: "path", props: { screen: 1, points: worldOutline(tools, leaf, start).flat(), stroke: color, strokeWidth: num(args.width, ctx.theme.design?.elements.pointer.width ?? 6), fill: "none", drawn: 0 } });
  } else {
    const grow = num(args.grow, style.grow ?? 1.6);
    const x = num(args.x, b.cx < ctx.width / 2 ? ctx.width * 0.75 : ctx.width * 0.25);
    const y = num(args.y, b.cy);
    // Snapshot primitives, including their world transforms: copies remain crisp vectors/text.
    for (const [i, leaf] of leaves.entries()) {
      const m = decompose(tools.matrix(leaf, start) as Mat);
      const props: Props = { ...tools.props(leaf) };
      for (const key of Object.keys(props)) props[key] = tools.value(leaf, key, start) ?? props[key]!;
      reveal({ id: `${id}.${i}`, kind: tools.kind(leaf), props: { ...props, ...m, screen: 1, x: x + (m.x - b.cx) * grow, y: y + (m.y - b.cy) * grow, scaleX: m.scaleX * grow, scaleY: m.scaleY * grow } });
    }
  }
  return tracks;
}
export const POINTING: Record<string, Behavior> = { point };
