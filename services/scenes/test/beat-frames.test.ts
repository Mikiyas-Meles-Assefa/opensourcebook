/**
 * A beat's frames come back with it (src/beat-frames.ts): the frames are the beat's own moments with the words said
 * then and what was measured, and the switch turns them off.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { closeRenderer } from "../pipeline/stages/scene.ts";
import { keyMoments } from "../src/beat-frames.ts";
import { useChrome } from "../src/chrome.ts";
import { buildScene } from "../src/scene.ts";
import { DEFAULT_LIMITS } from "../src/script.ts";
import { listStyles } from "../src/styles.ts";
import { callTool, emptyDraft, listing, sceneContext, type Draft, type ToolContext } from "../src/tools.ts";
import { silentVoice } from "../src/voice.ts";
import { passages, script, sources } from "./fixtures/scenes.ts";

useChrome();
const folder = mkdtempSync(join(tmpdir(), "opensourcebook-beat-frames-"));
after(async () => {
  await closeRenderer();
  rmSync(folder, { recursive: true, force: true });
});

const request = { id: "bf", title: "Levers", brief: "how a lever lifts a load", assumes: [], frame: { width: 1080, height: 1920 }, targetSeconds: 12, style: "flat", passages, limits: DEFAULT_LIMITS };
function context(name: string, draft: Draft = emptyDraft()): ToolContext {
  const dir = join(folder, name);
  const ctx: ToolContext = { request, draft, folder: dir, styles: listStyles(), voice: silentVoice(), step: () => undefined, save: () => writeFileSync(join(folder, `${name}.json`), JSON.stringify(ctx.draft)) };
  return ctx;
}
const beat = (i: number, extra: Record<string, unknown> = {}) => ({ ...script.scenes[i]!, ...extra });

/** With the switch set as given in the environment, for the length of `run`. */
async function switched<T>(off: boolean, run: () => Promise<T>): Promise<T> {
  const was = process.env.SCENES_DISABLE;
  if (off) process.env.SCENES_DISABLE = "beatFrames";
  else delete process.env.SCENES_DISABLE;
  try {
    return await run();
  } finally {
    if (was === undefined) delete process.env.SCENES_DISABLE;
    else process.env.SCENES_DISABLE = was;
  }
}

test("a taken beat comes back as frames at its own moments, each with its time, the words said then and what was measured", async () => {
  const ctx = context("answer");
  const started = Date.now();
  const taken = await callTool("write_beat", beat(0, { source: sources.s1 }), ctx);
  const ms = Date.now() - started;
  assert.equal(taken.isError, undefined, taken.text);
  const shown = ctx.draft.framesShown!;
  assert.equal(shown.beat, "s1");
  const n = shown.frames.length;
  assert.ok(n >= 2 && n <= 6, `${n} frames`);
  assert.equal(taken.images?.length, n, "one phone-size still a frame");
  assert.match(taken.text, new RegExp(`What s1 shows at its own moments, at phone size: ${n} frames below, in this order\\.`));
  const lines = taken.text.split("\n").filter((l) => /^\d\. \d+\.\d s, /.test(l));
  assert.equal(lines.length, n, taken.text);
  for (const l of lines) assert.match(l, /Said: (".+" \(@\d+(\.\.@\d+)?\)|the voice waits|nothing).*On screen: .*Measured: fills \d+% of the frame above the captions, \d+% of its lower half/);
  assert.match(lines[0]!, /how it opens/);
  assert.match(lines.at(-1)!, /how it ends, just before the cut/);
  assert.match(taken.text, /Does each frame show what is being said at that moment, does it look good, and does it open the video well\?/);
  // Chosen from the beat itself: the tag "fulcrum" comes in at its own state (@11), and a frame is taken just after it.
  const timed = ctx.draft.timings.s1!.timing;
  const tagAt = timed.words[11]!.start;
  assert.ok(shown.frames.some((f) => f.t >= tagAt && f.t <= tagAt + 1.2 && /point/.test(f.words)), JSON.stringify(shown.frames));
  assert.ok(lines.some((l) => /tag comes in/.test(l)), "says what changed at that moment");
  // Not an even spread: the gaps between frames differ.
  const gaps = shown.frames.slice(1).map((f, i) => Math.round((f.t - shown.frames[i]!.t) * 10));
  assert.ok(new Set(gaps).size > 1, `gaps ${gaps.join(", ")}`);
  console.log(`write_beat with frames: ${ms} ms in all, ${shown.ms} ms for the ${n} frames`);
});

test("key moments follow what a scene does, a state the writer made among them, never an even spread", async () => {
  const ctx = context("moments");
  await callTool("write_beat", beat(1, { source: sources.s2 }), ctx);
  const frames = ctx.draft.framesShown!.frames;
  // s2 lights the load at @4 and brings in the answer at @8: each is a moment of its own.
  const words = ctx.draft.timings.s1!.timing.words;
  assert.ok(frames.some((f) => f.t > words[4]!.start && f.t < words[8]!.start), `${frames.map((f) => f.t)} (the light at ${words[4]!.start})`);
  assert.ok(frames.some((f) => f.t > words[8]!.start && f.t < words[11]!.start), `${frames.map((f) => f.t)} (the answer at ${words[8]!.start})`);
  // On its own, a scene's moments open and end it, with what changes between.
  const built = await buildScene(sceneContext(ctx, "s1")!, sources.s2, join(ctx.folder, "build"));
  const { moments } = keyMoments(built.scene!);
  assert.equal(moments[0]!.why, "opens");
  assert.equal(moments.at(-1)!.why, "ends");
  assert.ok(moments.some((m) => m.came.includes("answer")), JSON.stringify(moments));
});

test("the switch turns them off: the strip comes back as before, and the tool says nothing of them", async () => {
  await switched(true, async () => {
    const ctx = context("off");
    const first = await callTool("write_beat", beat(0, { source: sources.s1 }), ctx);
    assert.match(first.text, /What it draws over its \d+\.\d s is in the \d+ small frames below/);
    assert.equal(first.images?.length, 1, "the strip");
    assert.equal(ctx.draft.framesShown, undefined);
    const tool = listing().find((t) => t.name === "write_beat")!;
    assert.doesNotMatch(tool.description, /phone-size frames/);
  });
  const tool = listing().find((t) => t.name === "write_beat")!;
  assert.match(tool.description, /comes back as phone-size frames at its own moments/);
});
