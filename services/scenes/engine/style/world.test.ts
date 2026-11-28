import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { featureEnabled } from "../core/features.ts";
import { styleNames, themeFrom, themeOf } from "../render/theme.ts";
import { cameraStyleOf, pointingOf, resolveWorld, worldOf, worldText, type StyleWorld } from "./world.ts";

const FLAGSHIP = ["whiteboard", "blueprint", "flat", "documentary"] as const;
const fileOf = (name: string) => JSON.parse(readFileSync(new URL(`../../styles/${name}.json`, import.meta.url), "utf8"));
const audioKit = JSON.parse(readFileSync(new URL("../../audio/kit.json", import.meta.url), "utf8")) as {
  music: Record<string, unknown>;
  sfx: Record<string, unknown>;
};

const sampleWorld = (): StyleWorld => structuredClone(themeFrom("whiteboard").design.world!);

test("all four flagship styles load valid, genuinely distinct style worlds", () => {
  const worlds = FLAGSHIP.map((name) => {
    const theme = themeFrom(name);
    assert.ok(theme.design.world, `${name} must declare design.world`);
    return { name, theme, world: theme.design.world };
  });

  // Distinct worlds across space, pointing mode, and camera feel — not paint swaps.
  assert.equal(new Set(worlds.map((w) => w.world.space)).size, FLAGSHIP.length, "each flagship style defines its own space");
  assert.equal(new Set(worlds.map((w) => w.world.pointing.mode)).size, FLAGSHIP.length, "each flagship style defines its own pointing mode");
  assert.equal(new Set(worlds.map((w) => w.world.camera.feel)).size, FLAGSHIP.length, "each flagship style defines its own camera feel");

  // Every bed and cue named by a flagship world exists in audio/kit.json.
  for (const { name, world } of worlds) {
    for (const bed of world.sound.beds ?? []) assert.ok(audioKit.music[bed], `${name}: unknown music bed "${bed}"`);
    for (const cue of world.sound.cues ?? []) assert.ok(audioKit.sfx[cue], `${name}: unknown sound cue "${cue}"`);
    assert.ok(world.pacing.holdFrames >= world.rules.pacingMinHoldFrames, `${name}: pacing hold >= min hold`);
    assert.ok(world.rules.lineWeight.max >= world.rules.lineWeight.min, `${name}: lineWeight max >= min`);
  }

  const byName = Object.fromEntries(worlds.map((w) => [w.name, w.world])) as Record<(typeof FLAGSHIP)[number], StyleWorld>;

  // Whiteboard: continuous hand-drawn canvas with pullback and no hard cuts.
  assert.equal(byName.whiteboard.space, "canvas");
  assert.equal(byName.whiteboard.transition.mode, "continuous");
  assert.equal(byName.whiteboard.transition.neverCut, true);
  assert.equal(byName.whiteboard.camera.feel, "travel");
  assert.equal(byName.whiteboard.camera.endPullback, true);
  assert.ok(byName.whiteboard.transforms.includes("drawOn") && byName.whiteboard.transforms.includes("eraseAndRedraw"));

  // Blueprint: drafting world with assembly transforms, pullout pointing, and strong line-weight contrast.
  assert.equal(byName.blueprint.space, "drafting");
  assert.equal(byName.blueprint.pointing.mode, "pullout");
  assert.ok(byName.blueprint.transforms.includes("buildUp") && byName.blueprint.transforms.includes("takeApart"));
  assert.ok(byName.blueprint.rules.lineWeight.boldThinRatio >= 2.5);

  // Flat: snappy vector stage with react pointing and split/merge/morph transforms.
  assert.equal(byName.flat.space, "stage");
  assert.equal(byName.flat.pointing.mode, "react");
  assert.equal(byName.flat.pacing.cadence, "snappy");
  assert.ok(byName.flat.transforms.includes("morph") && byName.flat.transforms.includes("split") && byName.flat.transforms.includes("merge"));

  // Documentary: dark editorial world with zoom pointing, unhurried glide, deliberate pacing, sparse text.
  assert.equal(byName.documentary.space, "editorial");
  assert.equal(byName.documentary.pointing.mode, "zoom");
  assert.equal(byName.documentary.camera.feel, "glide");
  assert.equal(byName.documentary.pacing.cadence, "deliberate");
  assert.ok(byName.documentary.pacing.holdFrames >= 30);
  assert.ok(byName.documentary.text.maxWordsPerFrame <= 12);
});

test("world.pointing populates design.pointing when omitted and merges cleanly when both are present", () => {
  const wb = themeFrom("whiteboard");
  assert.deepEqual(wb.design.pointing, wb.design.world!.pointing);

  const custom = structuredClone(fileOf("whiteboard"));
  custom.design.pointing = { mode: "redraw" };
  const merged = themeOf(custom);
  assert.equal(merged.design.pointing?.mode, "redraw");
  assert.equal(merged.design.pointing?.color, "red");
  assert.equal(merged.design.world?.pointing.mode, "label");
});

test("styles without a design.world block remain 100% valid", () => {
  const withoutWorld = styleNames().filter((name) => !(FLAGSHIP as readonly string[]).includes(name));
  assert.ok(withoutWorld.length >= 3);
  for (const name of withoutWorld) {
    const theme = themeFrom(name);
    assert.ok(theme.design, name);
    assert.equal(theme.design.world, undefined, `${name} has no world block`);
    assert.equal(worldOf(theme, { styleWorlds: true }), undefined, name);
    assert.equal(worldText(theme, { styleWorlds: true }), "", name);
  }
});

test("worldOf and worldText respect the styleWorlds feature switch and byte budget", () => {
  const wb = themeFrom("whiteboard");

  assert.deepEqual(worldOf(wb, { styleWorlds: true }), wb.design.world);
  assert.equal(worldOf(wb, { styleWorlds: false }), undefined);
  assert.equal(worldOf(wb, undefined, { SCENES_DISABLE: "styleWorlds" }), undefined);
  assert.deepEqual(worldOf(wb, undefined, {}), wb.design.world);

  // Respects current process.env (verified under both default and SCENES_DISABLE=styleWorlds runs).
  assert.equal(worldOf(wb) !== undefined, featureEnabled("styleWorlds"));

  for (const name of FLAGSHIP) {
    const t = themeFrom(name);
    const summary = worldText(t, { styleWorlds: true });
    assert.ok(summary.length > 20, `${name} summary is non-empty`);
    assert.ok(Buffer.byteLength(summary) <= 250, `${name} summary (${Buffer.byteLength(summary)}B) exceeds 250B budget`);
    assert.equal(worldText(t, { styleWorlds: false }), "");
    assert.equal(worldText(t, undefined, { SCENES_DISABLE: "styleWorlds" }), "");
  }
});

test("resolveWorld rejects malformed worlds loudly with actionable errors", () => {
  const bad = (mutate: (w: Record<string, any>) => void, pattern: RegExp) => {
    const w = sampleWorld() as Record<string, any>;
    mutate(w);
    assert.throws(() => resolveWorld(w, themeFrom("whiteboard").design), pattern);
  };

  assert.throws(() => resolveWorld(null), /design\.world must be an object/);
  assert.throws(() => resolveWorld([]), /design\.world must be an object/);

  bad((w) => { w.extra = 1; }, /design\.world\.extra: unknown setting/);
  bad((w) => { delete w.camera; }, /design\.world\.camera is missing/);
  bad((w) => { w.space = "void"; }, /design\.world\.space: "void" is not one of/);
  bad((w) => { w.transition.mode = "wipe"; }, /design\.world\.transition\.mode/);
  bad((w) => { w.transition = { mode: "cut", neverCut: true }; }, /neverCut cannot be true when mode is "cut"/);
  bad((w) => { w.transition.frames = 0; }, /design\.world\.transition\.frames/);
  bad((w) => { w.transforms = []; }, /design\.world\.transforms must list at least one entry/);
  bad((w) => { w.transforms = ["morph", "morph"]; }, /listed more than once/);
  bad((w) => { w.transforms = ["draw on"]; }, /must be a name without spaces/);
  bad((w) => { w.pointing.mode = "laser"; }, /design\.world\.pointing\.mode: "laser" is not one of/);
  bad((w) => { w.pointing.color = "magenta"; }, /design\.world\.pointing\.color: "magenta" is not a color name/);
  bad((w) => { w.pointing.grow = 10; }, /design\.world\.pointing\.grow/);
  bad((w) => { w.camera.feel = "spin"; }, /design\.world\.camera\.feel: "spin" is not one of/);
  bad((w) => { w.camera.minZoomGain = 2.5; w.camera.maxZoom = 1.5; }, /maxZoom.*must be at least minZoomGain/);
  bad((w) => { w.pacing.maxConcurrent = 1.5; }, /must be a whole number/);
  bad((w) => { w.pacing.cadence = "frantic"; }, /design\.world\.pacing\.cadence/);
  bad((w) => { w.pacing.holdFrames = 10; w.rules.pacingMinHoldFrames = 20; }, /below rules\.pacingMinHoldFrames/);
  bad((w) => { w.text.maxWordsPerFrame = 0; }, /design\.world\.text\.maxWordsPerFrame/);
  bad((w) => { w.text.keywords = { show: "yes" }; }, /design\.world\.text\.keywords\.show must be true or false/);
  bad((w) => { w.sound.sparse = "quiet"; }, /design\.world\.sound\.sparse must be true or false/);
  bad((w) => { w.rules.lineWeight = { min: 8, max: 4, boldThinRatio: 2 }; }, /lineWeight\.max.*must be at least min/);
  bad((w) => { w.rules.fullness.minEmptyShare = 0.99; }, /minEmptyShare/);
  bad((w) => { w.rules.maxAccentShare = 0.9; }, /maxAccentShare/);
});

test("style engine code stays generic and never hardcodes flagship style names", () => {
  for (const file of ["world.ts", "design.ts", "format.ts"]) {
    const src = readFileSync(new URL(file, import.meta.url), "utf8");
    // Strip comments so explanatory comments never false-positive; check code identifiers & string literals.
    const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    for (const name of FLAGSHIP) {
      assert.doesNotMatch(code, new RegExp(`["'\`]${name}["'\`]`), `${file} must not hardcode "${name}"`);
    }
  }
});

test("pointingOf gives the world's pointing only while worlds are on, and a plain style's own pointing always", () => {
  for (const name of FLAGSHIP) {
    const t = themeFrom(name);
    assert.deepEqual(pointingOf(t, { styleWorlds: true }), t.design.world!.pointing, name);
    assert.equal(pointingOf(t, { styleWorlds: false }), undefined, name);
    assert.equal(pointingOf(t, undefined, { SCENES_DISABLE: "styleWorlds" }), undefined, name);
  }
  const plain = { design: { pointing: { mode: "dim" as const } } } as Parameters<typeof pointingOf>[0];
  assert.deepEqual(pointingOf(plain, { styleWorlds: false }), { mode: "dim" });
  assert.deepEqual(pointingOf(plain, { styleWorlds: true }), { mode: "dim" });
  assert.equal(pointingOf(undefined), undefined);
});

test("cameraStyleOf turns the world's zoom ratio into the planner's fractional gain and keeps the rest", () => {
  assert.equal(cameraStyleOf(undefined), undefined);
  for (const name of FLAGSHIP) {
    const camera = themeFrom(name).design.world!.camera;
    const style = cameraStyleOf(themeFrom(name).design.world)!;
    assert.ok(Math.abs(style.minZoomGain! - (camera.minZoomGain! - 1)) < 1e-9, name);
    assert.ok(style.minZoomGain! >= 0 && style.minZoomGain! < 1, name);
    for (const key of ["feel", "holdFrames", "zoomGapFrames", "endPullback", "maxZoom", "moveFrames"] as const) assert.equal(style[key], camera[key], `${name} ${key}`);
  }
  const world = sampleWorld();
  delete world.camera.minZoomGain;
  assert.equal("minZoomGain" in cameraStyleOf(world)!, false);
});
