// Transform subjects while retaining their editable parts.
import { featureEnabled } from "../core/features.ts";
import type { Behavior, Value } from "../core/types.ts";
import { PARTS, transferTree } from "./parts.ts";
import { num } from "./util.ts";

const guard = (name: string, run: Behavior): Behavior => Object.assign(((a) => {
  if (!featureEnabled("transforms", a.ctx.features)) throw new Error(name + " needs the transforms feature");
  return run(a);
}) as Behavior, { selects: run.selects });

const assemble = (apart: boolean): Behavior => ({ target, start, args, ctx, tools }) => {
  const ids = tools.children(target);
  if (!ids.length) throw new Error("buildUp/takeApart needs a group with children");
  const frames = Math.max(1, num(args.frames, ctx.theme.moveFrames * 2));
  const gap = Math.max(0, num(args.gap, 4));
  for (const [i, id] of ids.entries()) {
    const at = start + i * gap;
    const y = num(tools.value(id, "y", start), 0);
    const opacity = num(tools.value(id, "opacity", start), 1);
    tools.write({ target: id, prop: "y", keys: [{ at, value: y + (apart ? 0 : num(args.spread, 60)) }, { at: at + frames, value: y + (apart ? num(args.spread, 60) * (i % 2 ? -1 : 1) : 0), ease: "smooth" }] });
    tools.write({ target: id, prop: "opacity", keys: [...(apart ? [] : [{ at: 0, value: 0 }]), { at, value: apart ? opacity : 0 }, { at: at + frames, value: apart ? 0 : opacity, ease: "smooth" }] });
  }
  return [];
};

const moves: Record<string, Behavior> = {
  split: PARTS.split!,
  merge: PARTS.merge!,
  // A part lifts away from its figure. args: frames, rise, scale, x, y
  liftOut: ({ target, start, args, ctx, tools }) => {
    const frames = Math.max(1, num(args.frames, ctx.theme.moveFrames * 2));
    const goal: Record<string, Value> = {
      x: args.x ?? tools.value(target, "x", start) ?? 0,
      y: args.y ?? num(tools.value(target, "y", start), 0) - num(args.rise, 100),
      scaleX: num(tools.value(target, "scaleX", start), 1) * num(args.scale, 1.3),
      scaleY: num(tools.value(target, "scaleY", start), 1) * num(args.scale, 1.3),
      layer: 1,
    };
    return Object.entries(goal).map(([prop, value]) => ({ target, prop, keys: [{ at: start, value: tools.value(target, prop, start) ?? 0 }, { at: start + frames, value, ease: "smooth" }] }));
  },
  // A compact group opens its children outward. args: frames, gap
  unfold: (a) => {
    const ids = a.tools.children(a.target);
    if (!ids.length) throw new Error("unfold needs children");
    const frames = Math.max(1, num(a.args.frames, a.ctx.theme.moveFrames * 2));
    for (const [i, id] of ids.entries()) transferTree(a.tools, id, a.target, a.start + i * num(a.args.gap, 3), frames, true);
    return [];
  },
  // A new subject grows from an existing anchor. args: from, frames
  growFrom: ({ target, start, args, ctx, tools }) => {
    if (typeof args.from !== "string" || !tools.has(args.from)) throw new Error("growFrom needs from= an existing anchor");
    const frames = Math.max(1, num(args.frames, ctx.theme.moveFrames * 2));
    transferTree(tools, target, args.from, start, frames, true);
    for (const prop of ["scaleX", "scaleY"]) {
      const goal = num(tools.value(target, prop, start + frames), 1);
      tools.write({ target, prop, keys: [{ at: start, value: 0.01 }, { at: start + frames, value: goal, ease: "smooth" }] });
    }
    return [];
  },
  // Swap words or a number without moving their anchor. args: text (or to), frames
  replaceInPlace: ({ target, start, args, ctx, tools }) => {
    const text = args.text ?? args.to;
    if (text === undefined || Array.isArray(text)) throw new Error("replaceInPlace needs text= or to=");
    const frames = Math.max(2, num(args.frames, ctx.theme.moveFrames * 2));
    const opacity = num(tools.value(target, "opacity", start), 1);
    return [
      { target, prop: "text", keys: [{ at: start, value: tools.value(target, "text", start) ?? "" }, { at: start + frames / 2, value: String(text), ease: "step" }] },
      { target, prop: "opacity", keys: [{ at: start, value: opacity }, { at: start + frames / 2, value: 0, ease: "smooth" }, { at: start + frames, value: opacity, ease: "smooth" }] },
    ];
  },
  // Assemble a group's parts in order. args: frames, gap, spread
  buildUp: assemble(false),
  // Separate a group's parts in order. args: frames, gap, spread
  takeApart: assemble(true),
  // Erase a figure then draw its replacement. args: into, frames
  eraseAndRedraw: ({ target, start, args, ctx, tools }) => {
    if (typeof args.into !== "string" || args.into === target || !tools.has(args.into)) throw new Error("eraseAndRedraw needs into= a different existing subject");
    const frames = Math.max(2, num(args.frames, ctx.theme.moveFrames * 2));
    tools.write({ target: args.into, prop: "opacity", keys: [{ at: 0, value: 0 }, { at: start + frames / 2, value: 1, ease: "step" }] });
    tools.run("wipe", target, start, { frames: frames / 2, out: 1 });
    tools.run("wipe", args.into, start + frames / 2, { frames: frames / 2 });
    return [];
  },
};

export const TRANSFORM_NAMES = Object.keys(moves);
export const TRANSFORMS: Record<string, Behavior> = Object.fromEntries(Object.entries(moves).map(([name, run]) => [
  name, name === "split" || name === "merge" ? run : guard(name, run),
]));
export function transformName(name: string): string {
  return TRANSFORM_NAMES.find((n) => n.toLowerCase() === name.replace(/[-_]/g, "").toLowerCase()) ?? name;
}
for (const name of TRANSFORM_NAMES) {
  const alias = name.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
  TRANSFORMS[alias] = TRANSFORMS[name]!;
  TRANSFORMS[alias.replace(/-/g, "_")] = TRANSFORMS[name]!;
}
