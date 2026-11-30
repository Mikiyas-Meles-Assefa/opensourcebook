/**
 * The flat world's flagship suite:
 * - `styles/flat.json` validates as a world that composes frames (off-centre subjects that may run past the edge, beats
 *   that build), offers the depth backdrop without laying it down, and teaches all of it in the scene language's guide.
 * - One machine across three beats: address 42 misses, its data is fetched and copied, then the same address hits.
 *   Address tags and payload patterns expose the mechanism; request and data follow separate visible routes.
 * - Renders stills of the settled frames and the moments between; FLAT_STILLS_DIR keeps them.
 */
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import { evaluate } from "../engine/core/evaluate.ts";
import type { CompileContext, Resolved, Scene } from "../engine/core/types.ts";
import { KITS } from "../engine/kits/index.ts";
import { measure as measureText } from "../engine/kits/text-browser.ts";
import { languagePrompt } from "../engine/language/author.ts";
import { build } from "../engine/language/build.ts";
import type { ContinuousScene } from "../engine/language/continuity.ts";
import { fontMeasure } from "../engine/language/measure.ts";
import { bundled } from "../engine/render/bundle.ts";
import { themeFrom } from "../engine/render/theme.ts";
import { checkStyleFile } from "../engine/style/format.ts";
import { fontBook } from "../engine/style/shipped.ts";
import { cameraStyleOf, composeGuide, pointingOf, resolveWorld, worldOf, worldText } from "../engine/style/world.ts";
import { inventory } from "../pipeline/lib/look.ts";
import { useChrome } from "../src/chrome.ts";
import { measureCraftFrame } from "../src/craft-rules.ts";
import { KIT, worldSoundNote } from "../src/sound.ts";
import { layOut, type Placed } from "../src/timeline.ts";
import { estimate } from "../src/voice.ts";

useChrome();

const tempDir = mkdtempSync(join(tmpdir(), "opensourcebook-world-flat-"));
after(() => rmSync(tempDir, { recursive: true, force: true }));

const FRAME = { width: 1080, height: 1920 };
const FPS = 30;
const FEATURES = { styleWorlds: true, continuity: true, autoCamera: true, movingType: true, pointing: true, craftRules: true, transforms: true };

const flatten = (nodes: Resolved[]): Resolved[] => nodes.flatMap((n) => [n, ...flatten(n.children)]);
const at = (scene: Scene, frame: number, id: string) => flatten(evaluate(scene, frame)).find((n) => n.id === id);

// One mechanism, one address, the same geometry through all three beats. The rows are address/data pairs;
// yellow is the request and teal is the returned data. Each action changes the next action's starting conditions.
const MACHINE = `
program memory mode=1 doc="A cut-away cache with address tags, data rows and separate request and return paths."
  const mode = Number(args.mode), u = W / 1000;
  const rr = (x, y, w, h, r = 16) => { const o = []; const q = (cx, cy, a0) => { for (let i = 0; i <= 6; i++) { const a = a0 + i / 6 * Math.PI / 2; o.push((cx + Math.cos(a) * r) * u, (cy + Math.sin(a) * r) * u); } }; q(x + w - r, y + r, -Math.PI / 2); q(x + w - r, y + h - r, 0); q(x + r, y + h - r, Math.PI / 2); q(x + r, y + r, Math.PI); return o; };
  const box = (id, x, y, w, h, fill, parent, r = 16) => path(id, { parent, points: rr(x, y, w, h, r), fill, closed: 1 });
  const line = (id, points, color, width = 12, parent) => {
    if (color === "block") {
      group(id, { parent });
      for (let i = 2; i < points.length; i += 2) {
        const x0 = points[i - 2], y0 = points[i - 1], x1 = points[i], y1 = points[i + 1];
        box(id + "seg" + i, Math.min(x0, x1) - width / 2, Math.min(y0, y1) - width / 2, Math.abs(x1 - x0) + width, Math.abs(y1 - y0) + width, color, id, width / 2);
      }
    } else path(id, { parent, points: points.map(v => v * u), stroke: color, strokeWidth: width * u, fill: "none" });
  };
  const label = (id, value, x, y, size = 44, color = "ink", parent) => text(id, { parent, text: value, x: x * u, y: y * u, size: size * u, color, anchor: "middle", weight: 800 });
  const go = (id, prop, at, value, ease = "smooth") => key(id, prop, Math.round(at), value, ease);
  const t = f => Math.round(lerp(T0, T1 - 20, f));
  const data = (id, x, y, parent, pattern = 2) => {
    group(id, { parent, x: x * u, y: y * u });
    box(id + "body", -78, -38, 156, 76, "teal", id, 12);
    for (let k = 0; k < 3; k++) { const h = 16 + ((k + pattern) % 3) * 12; box(id + "bit" + k, -52 + k * 37, -h / 2, 25, h, "paper", id, 3); }
  };
  const ticket = (id, x, y) => {
    group(id, { x: x * u, y: y * u });
    box(id + "body", -66, -48, 132, 96, "highlight", id, 14);
    label(id + "address", "42", 0, 0, 54, "ink", id);
  };
  // The processor's face and its exposed receiving register. No decorative chip legs or generic pictograms.
  box("cpuShadow", 53, 57, 338, 178, "block");
  box("cpu", 35, 35, 338, 178, "ink");
  label("cpuName", "CPU", 145, 126, 54, "paper");
  box("register", 251, 88, 82, 76, "slate");
  // A return line wraps around the cut-away and physically enters the receiving register.
  line("returnRail", [850, 755, 955, 755, 955, 126, 373, 126], "block", 22);
  // The cache has three visible address/data pairs, not a bank of anonymous squares.
  box("cacheShadow", 226, 391, 708, 541, "block", undefined, 26);
  box("case", 207, 370, 708, 541, "ink", undefined, 26);
  label("cacheName", "CACHE", 380, 428, 54, "paper");
  for (let i = 0; i < 3; i++) {
    const y = 525 + i * 155;
    box("row" + i, 246, y - 58, 630, 116, "slate", undefined, 10);
    box("tag" + i, 261, y - 43, 160, 86, "paper", undefined, 8);
    label("address" + i, i === 2 && mode === 3 ? "42" : ["08", "17", "31"][i], 341, y, 54);
    // A physical divider separates the address from the payload; the line never touches a label.
    line("divider" + i, [464, y - 35, 464, y + 35], "ink", 8);
    data("stored" + i, 703, y, undefined, i === 2 ? (mode === 3 ? 2 : 3) : i);
  }
  // The request line stays outside every label, with the scanner engaging one tag at a time.
  line("requestRail", [145, 213, 145, 1060], "block", 22);
  group("scanner", { x: 0, y: 525 * u });
  go("scanner", "y", T0, 525 * u);
  line("scanFrame", [255, -65, 239, -65, 239, 65, 255, 65], "highlight", 8, "scanner");
  line("scanRight", [867, -65, 883, -65, 883, 65, 867, 65], "highlight", 8, "scanner");
  line("probe", [211, 0, 239, 0], "highlight", 12, "scanner");
  if (mode === 1) {
    ticket("request", 145, 275);
    go("request", "y", t(0), 275 * u); go("request", "y", t(0.18), 525 * u, "spring");
    for (let i = 0; i < 3; i++) {
      const at = t(0.2 + i * 0.2), y = (525 + i * 155) * u;
      go("scanner", "y", at, y); go("request", "y", at, y);
      if (i < 2) { go("scanner", "y", at + 12, y + 155 * u, "spring"); go("request", "y", at + 12, y + 155 * u, "spring"); }
    }
    go("scanner", "opacity", t(0.76), 1); go("scanner", "opacity", t(0.8), 0);
    go("request", "y", t(0.72), 835 * u); go("request", "y", t(0.88), 1035 * u, "spring");
    label("miss", "NOT HERE", 422, 1035, 66, "accent");
    go("miss", "opacity", T0, 0); go("miss", "opacity", t(0.8), 0); go("miss", "opacity", t(0.84), 1);
  }
  // A memory drawer slides out below the cache. The same address identifies the original data.
  if (mode >= 2) {
    group("memoryBank", {});
    box("memoryShadow", -35, 1196, 1020, 242, "block", "memoryBank", 24);
    box("memoryBody", -55, 1175, 1020, 242, "ink", "memoryBank", 24);
    label("memoryName", "MEMORY", 710, 1124, 54, "ink", "memoryBank");
    for (let i = 0; i < 7; i++) {
      box("slot" + i, -28 + i * 139, 1202, 114, 187, i === 4 ? "teal" : "slate", "memoryBank", 9);
      for (let k = 0; k < 3; k++) { const h = 16 + ((k + 2) % 3) * 12; box("bit" + i + "x" + k, -10 + i * 139 + k * 24, 1240 - h / 2, 15, h, i === 4 ? "paper" : "block", "memoryBank", 2); }
    }
    label("originalAddress", "42", 585, 1346, 48, "paper", "memoryBank");
    line("fetchRail", [145, 1060, 145, 1100, 585, 1100, 585, 1175], "block", 22, "memoryBank");
    if (mode === 2) {
      go("memoryBody", "scaleX", T0, 0.01); go("memoryBody", "scaleX", t(0.2), 1, "spring");
      ticket("request", 145, 1035);
      go("request", "y", t(0.12), 1035 * u); go("request", "y", t(0.28), 1100 * u);
      go("request", "x", t(0.28), 145 * u); go("request", "x", t(0.43), 585 * u);
      go("request", "y", t(0.43), 1100 * u); go("request", "y", t(0.54), 1290 * u, "spring");
      go("request", "opacity", t(0.55), 1); go("request", "opacity", t(0.58), 0);
      // A copy rises from the original, becomes a cache row, and keeps exactly the same data pattern.
      data("copy", 585, 1290);
      go("copy", "opacity", T0, 0); go("copy", "opacity", t(0.54), 0); go("copy", "opacity", t(0.58), 1);
      go("copy", "x", t(0.58), 585 * u); go("copy", "x", t(0.67), 703 * u);
      go("copy", "y", t(0.58), 1290 * u); go("copy", "y", t(0.86), 835 * u, "spring");
      go("address2", "text", t(0.86), "42", "step");
      data("saved", 703, 835);
      go("saved", "opacity", T0, 0); go("saved", "opacity", t(0.86), 0); go("saved", "opacity", t(0.87), 1);
      go("stored2", "opacity", t(0.86), 1); go("stored2", "opacity", t(0.87), 0);
      go("copy", "opacity", t(0.87), 1); go("copy", "opacity", t(0.9), 0);
      go("scanner", "y", T0, 835 * u); go("scanner", "opacity", T0, 0); go("scanner", "opacity", t(0.86), 0); go("scanner", "opacity", t(0.9), 1);
    } else {
      // The repeated request matches the saved tag. Its data returns without travelling to memory.
      ticket("repeat", 145, 275);
      go("scanner", "y", T0, 835 * u);
      go("repeat", "y", t(0), 275 * u); go("repeat", "y", t(0.35), 835 * u, "spring");
      go("repeat", "opacity", t(0.4), 1); go("repeat", "opacity", t(0.46), 0);
      data("answer", 703, 835);
      go("answer", "opacity", T0, 0); go("answer", "opacity", t(0.4), 0); go("answer", "opacity", t(0.44), 1);
      go("answer", "x", t(0.44), 703 * u); go("answer", "x", t(0.54), 955 * u);
      go("answer", "y", t(0.44), 835 * u); go("answer", "y", t(0.54), 755 * u);
      go("answer", "y", t(0.54), 755 * u); go("answer", "y", t(0.76), 126 * u);
      go("answer", "x", t(0.76), 955 * u); go("answer", "x", t(0.9), 292 * u, "spring");
      go("answer", "scaleX", t(0.8), 1); go("answer", "scaleX", t(0.9), 0.5, "spring");
      go("answer", "scaleY", t(0.8), 1); go("answer", "scaleY", t(0.9), 0.7, "spring");
      label("hit", "HIT", 592, 272, 96, "teal");
      go("hit", "opacity", T0, 0); go("hit", "opacity", t(0.76), 0); go("hit", "opacity", t(0.84), 1);
    }
  }
end
`;
const SCENES = [
  ["The processor asks for address forty two. None of these cache tags match.", `${MACHINE}\n@0-8 enter=none\nrun memory r mode=1 w=1000 h=1450\ncamera zoom=1.16`],
  ["Fetch that address from memory, then save a copy beside its tag in the cache.", `${MACHINE}\n@0-8 carry move=10\nrun memory r mode=2 w=1000 h=1450\ncamera zoom=1`],
  ["Ask for forty two again. The tag matches, and cached data returns straight to the processor.", `${MACHINE}\n@0-8 carry move=10\nrun memory r mode=3 w=1000 h=1450\ncamera zoom=1`],
] as const;

async function compileShowcase() {
  const theme = themeFrom("flat");
  const measure = fontMeasure(theme);
  const parts = [];
  let previous: Awaited<ReturnType<typeof build>>["handoff"];
  for (const [i, [narration, source]] of SCENES.entries()) {
    const timing = estimate(narration);
    const ctx: CompileContext = {
      fps: FPS, width: FRAME.width, height: FRAME.height, frames: Math.ceil(timing.seconds * FPS) + 20,
      words: timing.words.map((w) => ({ start: w.start })), theme, measure: measureText, kits: KITS, features: FEATURES,
    };
    const part = await build(source, { measure, ctx, previous, words: timing.words.map((w) => w.text), features: FEATURES });
    assert.deepEqual(part.problems, [], `s${i + 1} problems: ${JSON.stringify(part.problems)}`);
    assert.ok(part.scene && part.handoff);
    previous = part.handoff;
    parts.push({ part, scene: part.scene, timing });
  }
  const placed: Placed[] = parts.map(({ scene, timing }, i) => ({ id: `s${i + 1}`, scene, theme, spoken: { id: `s${i + 1}`, seconds: scene.frames / FPS, words: timing.words } }));
  const laid = layOut(placed, "flat", FRAME, [], [], "A cache lookup", true);
  return { theme, parts, laid };
}

let showcase: ReturnType<typeof compileShowcase> | undefined;
const buildShowcase = () => showcase ??= compileShowcase();

test("styles/flat.json is a world that composes its frames and teaches it in the scene guide", () => {
  const raw = JSON.parse(readFileSync(new URL("../styles/flat.json", import.meta.url), "utf8"));
  const checked = checkStyleFile(raw, fontBook());
  assert.equal(checked.style.line.pen, "vector");
  assert.equal(checked.style.fill.kind, "solid");
  assert.equal(checked.style.motion.feel, "springy");
  assert.equal(checked.style.caption?.kind, "plain", "a caption band is not the default");
  assert.ok(!KITS.some(kit => Object.hasOwn(kit.kinds ?? {}, "icon")), "no icon pack");

  const theme = themeFrom("flat");
  const world = resolveWorld(raw.design.world, checked.design, raw.palette);
  assert.deepEqual(worldOf(theme, { styleWorlds: true }), world);
  assert.equal(world.space, "stage");
  assert.equal(world.transition.mode, "whip-pan");
  assert.equal(world.transition.direction, "left");
  assert.ok(world.transforms.includes("morph") && world.transforms.includes("growFrom") && world.transforms.includes("split"));
  assert.equal(world.camera.feel, "snappy");
  assert.ok((world.camera.drift ?? 0) > 0, "a held frame drifts");
  assert.equal(world.pointing.mode, "react");
  assert.deepEqual(pointingOf(theme, { styleWorlds: true }), world.pointing);

  // How a frame is put together: off to one side, running past the edge, built up beat by beat.
  assert.equal(world.compose?.anchor, "offset");
  assert.equal(world.compose?.bleed, true);
  assert.equal(world.compose?.build, "accrete");
  // The depth field is offered for a scene to choose, never laid down by default.
  assert.equal(world.backdrop, undefined);
  assert.deepEqual(world.compose?.backdrops, ["depth"]);
  assert.equal(cameraStyleOf(world)?.bleed, true, "the camera lets subjects run off the frame");
  for (const note of world.compose?.notes ?? []) assert.doesNotMatch(note, /\bicons?\b|caption/i, `no ready-made pictures or caption bands in the tendencies: ${note}`);

  // Bold lines, room to breathe, words kept few.
  assert.ok(world.rules.lineWeight.boldThinRatio >= 2.5);
  assert.ok(world.rules.fullness.minEmptyShare >= 0.25 && world.rules.fullness.maxItems >= 6);
  assert.ok(world.text.maxWordsPerFrame <= 12);
  assert.ok(world.pacing.holdFrames >= world.rules.pacingMinHoldFrames);

  for (const bed of world.sound.beds ?? []) assert.ok(KIT.music[bed], `missing music bed: ${bed}`);
  for (const cue of world.sound.cues ?? []) assert.ok(KIT.sfx[cue], `missing sfx cue: ${cue}`);
  assert.match(worldSoundNote(world), /whoosh/);

  const summary = worldText(theme, { styleWorlds: true });
  assert.ok(Buffer.byteLength(summary) <= 250, `worldText too long: ${Buffer.byteLength(summary)}B`);
  assert.match(summary, /stage space/);
  assert.match(summary, /whip-pan>left/);

  // The writer reads the composing rules in its scene language guide, and only with worlds on.
  const guide = languagePrompt({ ctx: { fps: FPS, width: FRAME.width, height: FRAME.height, frames: 90, theme, kits: KITS, features: { styleWorlds: true } } });
  assert.match(guide, /# How this style composes a frame/);
  assert.match(guide, /off to one side/);
  assert.match(guide, /`backdrop depth`/);
  assert.match(guide, /`program` draws and animates it/);
  assert.equal(composeGuide(theme, { styleWorlds: false }), "");
  const off = languagePrompt({ ctx: { fps: FPS, width: FRAME.width, height: FRAME.height, frames: 90, theme, kits: KITS, features: { styleWorlds: false } } });
  assert.doesNotMatch(off, /# How this style composes a frame/);
});

test("one address misses, is fetched and cached, then hits on the same machine", async () => {
  const { theme, parts, laid } = await buildShowcase();
  const [miss, fetch, hit] = parts.map(p => p.scene);
  for (const scene of [miss!, fetch!, hit!]) assert.equal(scene.backdrop, undefined);
  assert.equal(at(miss!, miss!.frames - 1, "r.address2")!.props.text, "31");
  assert.equal(at(fetch!, fetch!.frames - 1, "r.address2")!.props.text, "42");
  assert.equal(at(hit!, hit!.frames - 1, "r.address2")!.props.text, "42");
  assert.equal(at(miss!, miss!.frames - 1, "r.miss")!.props.opacity, 1);
  assert.equal(at(hit!, hit!.frames - 1, "r.hit")!.props.opacity, 1);
  assert.ok(Number(at(fetch!, 0, "r.copy")!.props.y) > Number(at(fetch!, fetch!.frames - 1, "r.copy")!.props.y), "the data copy rises out of memory into the cache");
  assert.ok(Number(at(hit!, 0, "r.answer")!.props.y) > Number(at(hit!, hit!.frames - 1, "r.answer")!.props.y), "cached data returns to the processor");
  assert.equal((hit as ContinuousScene).transition?.mode, "carry");
  assert.equal(laid.timeline.clips.length, 3);
  for (const [i, scene] of parts.map(p => p.scene).entries()) {
    for (let f = 0; f < scene.frames; f += 2) {
      for (const word of inventory(scene, f).filter(t => t.opacity >= 0.6 && t.kind === "text")) {
        assert.ok(word.size! >= FRAME.width * 0.03, `s${i + 1} frame ${f}: ${word.id} is too small`);
        assert.ok(word.box.x0 >= 0 && word.box.x1 <= FRAME.width && word.box.y0 >= 0 && word.box.y1 <= FRAME.height * 0.84, `s${i + 1} frame ${f}: ${word.id} leaves the reading area`);
      }
      const craft = measureCraftFrame(scene, f, `s${i + 1}`, f / FPS, theme, FEATURES);
      assert.equal(craft.metrics.labelCrossings, 0, `s${i + 1} frame ${f}: ${JSON.stringify(craft.issues.filter(x => x.rule === "label-crossing"))}`);
    }
    const craft = measureCraftFrame(scene, scene.frames - 24, `s${i + 1}`, 0, theme, FEATURES);
    assert.ok(craft.metrics.subjectCoverage >= 1 / 3);
    assert.ok(craft.metrics.textTiers <= 3);
    assert.ok(!craft.issues.some(x => x.blocking), JSON.stringify(craft.issues));
  }
});

test("renders stills of the flat showcase: settled frames and the moments between", async () => {
  const { theme, parts, laid } = await buildShowcase();
  const stillsDir = join(tempDir, "stills");
  mkdirSync(stillsDir, { recursive: true });
  const inputProps = { timeline: laid.timeline, scenes: {}, imageCredits: {} };
  const serveUrl = await bundled(resolve(import.meta.dirname, "../video/index.ts"));
  const { openBrowser, renderStill, selectComposition } = await import("@remotion/renderer");
  const browser = await openBrowser("chrome", { browserExecutable: process.env.OPENSOURCEBOOK_CHROME ?? null, chromiumOptions: { gl: "angle" } });
  try {
    const composition = await selectComposition({ serveUrl, id: "OpenSourcebook", inputProps, puppeteerInstance: browser });
    const [c1, c2, c3] = laid.timeline.clips;
    const settle = (clip: typeof c1) => clip!.from + clip!.frames - 24;
    const targets: { name: string; frame: number }[] = [
      { name: "10-lookup.png", frame: c1!.from + Math.round(c1!.frames * 0.25) },
      { name: "11-compare.png", frame: c1!.from + Math.round(c1!.frames * 0.55) },
      { name: "12-miss.png", frame: settle(c1) },
      { name: "13-fetch.png", frame: c2!.from + Math.round(c2!.frames * 0.46) },
      { name: "14-copy.png", frame: c2!.from + Math.round(c2!.frames * 0.72) },
      { name: "15-saved.png", frame: settle(c2) },
      { name: "16-repeat.png", frame: c3!.from + Math.round(c3!.frames * 0.33) },
      { name: "17-return.png", frame: c3!.from + Math.round(c3!.frames * 0.65) },
      { name: "18-hit.png", frame: settle(c3) },
    ];
    const exportDir = process.env.FLAT_STILLS_DIR;
    if (exportDir) {
      mkdirSync(exportDir, { recursive: true });
      writeFileSync(join(exportDir, "compiled-showcase.json"), JSON.stringify({
        sources: SCENES.map(([, source]) => source), targets,
        craft: parts.map(({ scene }, i) => measureCraftFrame(scene, scene.frames - 24, `s${i + 1}`, (scene.frames - 24) / FPS, theme, FEATURES)),
      }, null, 2));
    }
    for (const { name, frame } of targets) {
      const output = join(stillsDir, name);
      await renderStill({ serveUrl, composition, inputProps, frame, imageFormat: "png", scale: 0.5, output, puppeteerInstance: browser });
      assert.ok(existsSync(output), `${name} rendered`);
      assert.ok(statSync(output).size > 4000, `${name} too small`);
      assert.deepEqual([...readFileSync(output).subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${name} is a valid PNG`);
      if (exportDir) copyFileSync(output, join(exportDir, name));
    }
  } finally {
    await browser.close({ silent: true });
  }
});
