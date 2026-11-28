/** Spoken emphasis is explicit or selected by the caller, never tied to a topic. */
import { featureEnabled, type FeatureFlags } from "../core/features.ts";
import type { CompileContext, SceneDoc } from "../core/types.ts";
import { contrast } from "../style/color.ts";

export type Keyword = { text: string; word: number };
export type Lettering = { font: string; size: number; weight: number; color: string; backgrounds: string[]; alternatives?: string[]; case?: "asis" | "upper"; frames?: number; gap?: number };
const tokens = (s: string) => s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
/** Word indices refer to narration after the emphasis markers are removed. */
export function parseKeywords(source: string, features?: Partial<FeatureFlags>): { text: string; keywords: Keyword[] } {
  let text = "";
  let end = 0;
  const keywords: Keyword[] = [];
  for (const m of source.matchAll(/(?<![\\*])\*([^*\n]+)\*(?!\*)/gu)) {
    text += source.slice(end, m.index);
    if (featureEnabled("movingType", features)) keywords.push({ text: m[1]!, word: (text.replace(/\[pause\s+[^\]]*\]/gi, " ").match(/\S+/gu) ?? []).length });
    text += m[1]!;
    end = m.index + m[0].length;
  }
  return { text: text + source.slice(end), keywords };
}
/** Accept exact word indices (including repeated words), or pick first occurrences by text. */
export function selectKeywords(words: { text: string }[], selected: (number | string)[], limit = 3): Keyword[] {
  const used = new Set<number>();
  return selected.flatMap((s) => {
    const word = typeof s === "number" ? s : words.findIndex((w) => tokens(w.text).join(" ").toLowerCase() === tokens(s).join(" ").toLowerCase());
    if (!Number.isInteger(word) || word < 0 || !words[word] || used.has(word)) return [];
    used.add(word);
    return [{ word, text: words[word]!.text }];
  }).slice(0, Math.max(0, limit));
}
export function readableKeywordColor(lettering: Lettering): { color: string; contrast: number } {
  const colors = [lettering.color, ...lettering.alternatives ?? []];
  if (!lettering.backgrounds.length) throw new Error("keyword lettering needs the backgrounds it sits on");
  if (![...colors, ...lettering.backgrounds].every((c) => /^#[\da-f]{6}$/i.test(c))) throw new Error("keyword contrast needs resolved six-digit colors");
  const scored = colors.map((color) => ({ color, contrast: Math.min(...lettering.backgrounds.map((b) => contrast(color, b))) }));
  const readable = scored.find((c) => c.contrast >= 4.5);
  if (!readable) throw new Error("keyword lettering needs contrast of at least 4.5 against every surface");
  return readable;
}
/** Place in a caller-reserved box; write from @word and persist to the scene cut. */
export function keywordSteps(keywords: Keyword[], ctx: CompileContext, lettering: Lettering, box: { x: number; y: number; w: number; h: number }, prefix = "keywords"): SceneDoc["steps"] {
  if (!featureEnabled("movingType", ctx.features) || !keywords.length) return [];
  const { color } = readableKeywordColor(lettering);
  const gap = lettering.gap ?? lettering.size * 0.3;
  if (keywords.length * (lettering.size * 1.2 + gap) - gap > box.h) throw new Error("keyword box is too short for the selected words");
  return keywords.map((keyword, i) => {
    if (!ctx.words?.[keyword.word]) throw new Error(`keyword has no spoken @${keyword.word}`);
    const text = lettering.case === "upper" ? keyword.text.toUpperCase() : keyword.text;
    const clusters = Array.from(text);
    const width = (ctx.measure?.({ clusters, font: lettering.font, weight: lettering.weight }).edges.at(-1) ?? clusters.length * 0.6) * lettering.size;
    if (width > box.w) throw new Error(`keyword ${text} does not fit its reserved box`);
    const id = `${prefix}.${i}`;
    return { at: { word: keyword.word }, enter: "none", add: [{ id, kind: "text", props: { text, x: box.x + box.w / 2, y: box.y + lettering.size * 0.6 + i * (lettering.size * 1.2 + gap), size: lettering.size, font: lettering.font, weight: lettering.weight, color, tw: width, drawn: 0 } }], set: { [id]: { drawn: 1 } }, move: { frames: Math.max(1, Math.round(lettering.frames ?? ctx.theme.moveFrames)), ease: "linear" } };
  });
}
