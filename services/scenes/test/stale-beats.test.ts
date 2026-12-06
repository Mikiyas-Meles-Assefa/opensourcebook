/**
 * Beats left out of date by a change before them: what the engine does itself. Hand-written tool calls on the real engine, as test/tools.test.ts.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { useChrome } from "../src/chrome.ts";
import { closeRenderer } from "../pipeline/stages/scene.ts";
import { DEFAULT_LIMITS } from "../src/script.ts";
import { listStyles } from "../src/styles.ts";
import { callTool as answer, rebuildStale, unfinished, type ToolContext } from "../src/tools.ts";
import { silentVoice } from "../src/voice.ts";
import { openedDraft } from "./fixtures/opened.ts";
import { passages, seen } from "./fixtures/scenes.ts";

useChrome();
const callTool: typeof answer = (name, input, ctx) => answer(name, name === "write_beat" ? { seen, ...(input as object) } : input, ctx);
const folder = mkdtempSync(join(tmpdir(), "opensourcebook-scenes-stale-"));
after(async () => {
  await closeRenderer();
  rmSync(folder, { recursive: true, force: true });
});

const contextOf = (name: string, style = "whiteboard"): ToolContext => ({
  request: { id: name, title: "Roads", brief: "the quickest way to every town", assumes: [], frame: { width: 1080, height: 1920 }, targetSeconds: 20, style, passages, limits: DEFAULT_LIMITS },
  draft: openedDraft(),
  folder: join(folder, name),
  styles: listStyles(),
  voice: silentVoice(),
  step: () => undefined,
  save: () => undefined,
});
const MAP = "dijkstra d edges=S-A:4,S-B:1,B-A:2,B-D:10,A-D:5 from=S to=D";
const said = (narration: string, source: string) => ({ narration, cites: [], visual: "A map of towns and roads, with the best time known under each town.", source });

test("a beat left out of date by a change before it is built again by the engine, and only one that really fails is refused, with its reason", async () => {
  const ctx = contextOf("stale");
  const first = await callTool("write_beat", said("Four towns, joined by roads, each with its time.", `@0\n${MAP}\n@4 keep\nlight d.node.S`), ctx);
  assert.equal(first.isError, undefined, first.text);
  const second = await callTool("write_beat", said("Start at the first town, with nothing known beyond it.", `@0 carry\n${MAP}\ndo steps d from=1 to=2 at=@1,@4`), ctx);
  assert.equal(second.isError, undefined, second.text);
  const third = await callTool("write_beat", said("Then each road out of it is checked in turn.", `@0 carry\n${MAP} done=2\ndo steps d from=3 to=4 at=@1,@5`), ctx);
  assert.equal(third.isError, undefined, third.text);
  assert.deepEqual(unfinished(ctx.draft), []);

  // The first beat changes: the two after it are out of date, and nothing is asked of the writer for them.
  const changed = await callTool("write_beat", { beat: "s1", source: `@0\n${MAP}\n@2 keep\nlight d.node.S\n@5 keep\nlight d.node.D` }, ctx);
  assert.equal(changed.isError, undefined, changed.text);
  assert.match(changed.text, /s2, s3 come after s1 and are built again on it when the video renders, with nothing to send/);
  assert.doesNotMatch(changed.text, /should be rebuilt with write_beat/);
  assert.match(changed.text, /s2 \d+\.\d s \(built again when the video renders\)/);
  assert.deepEqual([ctx.draft.scenes.s2!.built, ctx.draft.scenes.s2!.stale, ctx.draft.scenes.s3!.stale], [false, true, true]);
  assert.deepEqual(unfinished(ctx.draft), [], "a stale beat is not held against the video");

  // The engine builds them again itself, sources untouched.
  const sources = [ctx.draft.scenes.s2!.source, ctx.draft.scenes.s3!.source];
  assert.deepEqual(await rebuildStale(ctx), {});
  assert.deepEqual([ctx.draft.scenes.s2!.built, ctx.draft.scenes.s2!.stale, ctx.draft.scenes.s3!.built, ctx.draft.scenes.s3!.stale], [true, undefined, true, undefined]);
  assert.deepEqual([ctx.draft.scenes.s2!.source, ctx.draft.scenes.s3!.source], sources);
  assert.ok(ctx.draft.scenes.s3!.handoff, "and what each leaves for the next is kept");

  // One that really no longer builds is refused at the render with its reason; the beat after it waits, still stale.
  Object.assign(ctx.draft.scenes.s2!, { built: false, stale: true, source: `@0 carry\n${MAP}\n@2 keep\nlight d.node.Q` });
  Object.assign(ctx.draft.scenes.s3!, { built: false, stale: true });
  const refused = await callTool("render", {}, ctx);
  assert.equal(refused.isError, true);
  assert.match(refused.text, /^Not yet:\n- s2's picture no longer builds on what now comes before it\. Its source is as you wrote it; fix it with write_beat:\n  - line 4: "d\.node\.Q" is not on the board/);
  assert.doesNotMatch(refused.text, /s3/);
  assert.deepEqual([ctx.draft.scenes.s2!.built, ctx.draft.scenes.s2!.stale, ctx.draft.scenes.s3!.stale], [false, undefined, true]);
});
