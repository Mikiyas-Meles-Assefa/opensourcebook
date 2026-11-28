/** Typography uses ordinary text primitives and integer frame keys. */
import { featureEnabled } from "../core/features.ts";
import type { Behavior, Track } from "../core/types.ts";
import { EFFECTS } from "./effects.ts";
import { num, str, unique } from "./util.ts";

const enabled = (a: Parameters<Behavior>[0]) => featureEnabled("movingType", a.ctx.features);
function revealParts(a: Parameters<Behavior>[0], slide: boolean): Track[] {
  if (!enabled(a)) return [];
  const { target, start, args, ctx, tools, now } = a;
  if (tools.kind(target) !== "text") throw new Error("moving typography needs a text target");
  const text = String(now("text") ?? "");
  const lines = str(args.by, "word") === "line";
  const parts = lines ? text.split("\n") : [...text.matchAll(/\S+/gu)].map((m) => m[0]);
  const size = num(now("size"), 60);
  const font = str(now("font"), ctx.theme.fonts.body);
  const weight = num(now("weight"), 400);
  const width = (s: string) => {
    const clusters = Array.from(s);
    return (ctx.measure?.({ clusters, font, weight }).edges.at(-1) ?? clusters.length * 0.55) * size;
  };
  const frames = Math.max(1, Math.round(num(args.frames, ctx.theme.moveFrames)));
  const gap = Math.max(0, Math.round(num(args.stagger, 4)));
  const anchor = str(now("anchor"), "middle");
  const total = width(text);
  let cursor = anchor === "start" ? 0 : anchor === "end" ? -total : -total / 2;
  const root = unique(tools, `${target}.type`);
  // Keep all transforms inherited from the source, but hide only its glyphs.
  const tracks: Track[] = [{ target, prop: "text", keys: [{ at: start, value: "", ease: "step" }] }];
  let offset = 0;
  parts.forEach((part, i) => {
    const id = `${root}.${i}`;
    if (!lines) { const index = text.indexOf(part, offset); cursor += width(text.slice(offset, index)); offset = index + part.length; }
    tools.spawn({ id, kind: "text", parent: target, props: { ...tools.props(target), x: lines ? 0 : cursor, y: lines ? i * size * 1.2 : 0, rotate: 0, skew: 0, scaleX: 1, scaleY: 1, text: part, tw: width(part), anchor: lines ? anchor : "start", opacity: 0, drawn: 1 } });
    const at = start + i * gap;
    tracks.push({ target: id, prop: "opacity", keys: [{ at: 0, value: 0 }, { at, value: 0 }, { at: at + frames, value: 1, ease: "out" }] });
    if (slide) {
      const dir = str(args.direction, "up");
      const prop = dir === "left" || dir === "right" ? "x" : "y";
      const delta = num(args.distance, size * 0.6) * (dir === "left" || dir === "up" ? 1 : -1);
      tracks.push({ target: id, prop, blend: "add", keys: [{ at, value: delta }, { at: at + frames, value: 0, ease: "out" }] });
    } else tracks.push({ target: id, prop: "drawn", keys: [{ at: 0, value: 0 }, { at, value: 0 }, { at: at + frames, value: 1, ease: "linear" }] });
    if (!lines) cursor += width(part);
  });
  return tracks;
}
export const TYPOGRAPHY: Record<string, Behavior> = {
  // Word/line splitting reveals. args: by=word|line, stagger, frames
  split: (a) => revealParts(a, false),
  // Directional word/line slide. args: by, direction=up|down|left|right, distance, stagger, frames
  slide: (a) => revealParts(a, true),
  // Punchy type grows and settles. args: from, peak, frames
  scale: (a) => {
    if (!enabled(a)) return [];
    const frames = Math.max(2, Math.round(num(a.args.frames, a.ctx.theme.moveFrames)));
    return ["scaleX", "scaleY"].map((prop) => ({ target: a.target, prop, blend: "multiply", keys: [{ at: a.start, value: num(a.args.from, 0.7) }, { at: a.start + Math.round(frames * 0.6), value: num(a.args.peak, 1.12), ease: "out" }, { at: a.start + frames, value: 1, ease: "smooth" }] }));
  },
  // Count with a unit. args: to, from, frames, decimals, prefix, suffix, unit, sep
  count: (a) => {
    // Preserve the existing counter when the feature is off.
    if (!enabled(a)) return EFFECTS.count!(a);
    return EFFECTS.count!({ ...a, args: { ...a.args, frames: Math.max(1, Math.round(num(a.args.frames, a.ctx.theme.moveFrames * 3))), decimals: Math.max(0, Math.min(20, Math.round(num(a.args.decimals, 0)))), suffix: a.args.suffix ?? a.args.unit ?? "" } });
  },
};
