/**
 * The teaching plan (src/teaching-plan.ts): the whole video, then each scene, planned before any scene is written,
 * in that order, by the tools; each plan can be sent again; each taken beat ends with its scene's plan and the next
 * one's; with the person's approval asked, the plans are what they approve. All behind the `teachingPlan` switch.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Connector } from "../src/connector.ts";
import { Jobs, view } from "../src/jobs.ts";
import { emptyMaking } from "../src/making.ts";
import { DEFAULT_LIMITS } from "../src/script.ts";
import { listStyles } from "../src/styles.ts";
import { callTool, emptyDraft, listing, pausesForApproval, type Draft, type ToolContext } from "../src/tools.ts";
import { silentVoice } from "../src/voice.ts";
import { passages } from "./fixtures/scenes.ts";

const request = { id: "plan-1", title: "Levers", brief: "How a lever lifts", assumes: [], frame: { width: 1080, height: 1920 }, style: "auto", passages, limits: DEFAULT_LIMITS };
const opened = (): Draft => ({ ...emptyDraft(), made: { ...emptyMaking(), designPage: "read_skill" } });
const context = (draft = opened(), req: typeof request & { approveScenes?: boolean } = request): ToolContext => ({ draft, request: req, folder: tmpdir(), styles: listStyles(), voice: silentVoice(), save: () => undefined, step: () => undefined });
const beat = (narration: string) => ({ narration, visual: "A bar resting on a small triangle, a load at one end." });
const twoScenes = { plan: "For someone new to levers: by the end they can say why a long arm lifts a heavy load. Left out: the maths.", scenes: [{ idea: "A lever is a bar on a fulcrum." }, { idea: "A long arm trades distance for force.", needs: "the lever" }] };

async function withEnv<T>(env: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const saved = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  for (const [k, v] of Object.entries(env)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
}
const on = <T>(fn: () => Promise<T>) => withEnv({ SCENES_DISABLE: undefined, SCENES_ONLY: undefined }, fn);
const off = <T>(fn: () => Promise<T>) => withEnv({ SCENES_DISABLE: "teachingPlan", SCENES_ONLY: undefined }, fn);

test("the chain: video plan, then each scene's plan, then the scenes, each refusal naming what is owed", () =>
  on(async () => {
    const ctx = context();
    const first = await callTool("write_beat", beat("A lever is a bar."), ctx);
    assert.equal(first.isError, true);
    assert.match(first.text, /plan_video/);
    const early = await callTool("plan_scene", { scene: 1, plan: "One step." }, ctx);
    assert.equal(early.isError, true);
    assert.match(early.text, /no video plan yet.*plan_video/s);
    assert.equal((await callTool("plan_video", { plan: "Something", scenes: [] }, ctx)).isError, true);
    assert.equal((await callTool("plan_video", { plan: "", scenes: [{ idea: "x" }] }, ctx)).isError, true);
    assert.equal((await callTool("plan_video", { plan: "x", scenes: Array.from({ length: DEFAULT_LIMITS.maxScenes + 1 }, () => ({ idea: "x" })) }, ctx)).isError, true);

    const video = await callTool("plan_video", twoScenes, ctx);
    assert.equal(video.isError, undefined);
    assert.match(video.text, /1\. A lever is a bar on a fulcrum\.\n2\. A long arm trades distance for force\. \(needs: the lever\)/);
    assert.match(video.text, /plan scene 1 with plan_scene/);
    assert.match(video.text, /read_skill teaching references\/planning\.md/);
    assert.deepEqual(ctx.draft.videoPlan, twoScenes);

    const outside = await callTool("plan_scene", { scene: 3, plan: "Too far." }, ctx);
    assert.equal(outside.isError, true);
    assert.match(outside.text, /no scene 3.*scenes 1 to 2/s);
    const owedBoth = await callTool("write_beat", beat("A lever is a bar."), ctx);
    assert.equal(owedBoth.isError, true);
    assert.match(owedBoth.text, /scene 1, scene 2/);

    const one = await callTool("plan_scene", { scene: 1, plan: "The bar is drawn on its fulcrum as the voice names it." }, ctx);
    assert.equal(one.isError, undefined);
    assert.match(one.text, /Next, plan scene 2/);
    const owedOne = await callTool("write_beat", beat("A lever is a bar."), ctx);
    assert.equal(owedOne.isError, true);
    assert.match(owedOne.text, /plan_scene: scene 2\./);
    assert.doesNotMatch(owedOne.text, /scene 1/);

    const last = await callTool("plan_scene", { scene: 2, plan: "The long arm is pushed down; the load rises slowly." }, ctx);
    assert.equal(last.isError, undefined);
    assert.match(last.text, /The video plan:/);
    assert.match(last.text, /drawn on its fulcrum/);
    assert.match(last.text, /load rises slowly/);
    assert.match(last.text, /as the viewer/);
    assert.match(last.text, /plan_scene again/);
    assert.deepEqual(ctx.draft.scenePlans, { 1: "The bar is drawn on its fulcrum as the voice names it.", 2: "The long arm is pushed down; the load rises slowly." });

    // Now the scenes are taken, each answer ending with its scene's plan and the next one's.
    const s1 = await callTool("write_beat", beat("A lever is a bar resting on a fulcrum."), ctx);
    assert.equal(s1.isError, undefined, s1.text);
    assert.match(s1.text, /scene 1 of the plan\. Its plan:\nThe bar is drawn on its fulcrum/);
    assert.match(s1.text, /Next, scene 2's plan:\nThe long arm/);
    const s2 = await callTool("write_beat", beat("Push the long arm and the load rises."), ctx);
    assert.match(s2.text, /scene 2 of the plan\. Its plan:\nThe long arm/);
    assert.doesNotMatch(s2.text, /Next, scene/);
    // A beat that is no scene of the plan ends with no plan.
    const s3 = await callTool("write_beat", beat("That is all a lever does."), ctx);
    assert.equal(s3.isError, undefined);
    assert.doesNotMatch(s3.text, /of the plan/);
    // Removing a beat is never refused, and a refused beat carries no plan.
    ctx.draft.videoPlan!.scenes.push({ idea: "A third." });
    assert.match((await callTool("write_beat", { beat: "s1", narration: "A lever." }, ctx)).text, /plan_scene: scene 3/);
    assert.equal((await callTool("write_beat", { beat: "s3", remove: true }, ctx)).isError, undefined);
  }));

test("plans can be sent again: a scene plan changes, and the scenes still in the video plan keep theirs", () =>
  on(async () => {
    const ctx = context();
    await callTool("plan_video", twoScenes, ctx);
    await callTool("plan_scene", { scene: 1, plan: "First." }, ctx);
    await callTool("plan_scene", { scene: 2, plan: "Second." }, ctx);
    const again = await callTool("plan_scene", { scene: 1, plan: "First, changed." }, ctx);
    assert.match(again.text, /Scene 1's plan is changed\./);
    assert.equal(ctx.draft.scenePlans![1], "First, changed.");
    await callTool("plan_video", { ...twoScenes, scenes: [twoScenes.scenes[0]!] }, ctx);
    assert.deepEqual(ctx.draft.scenePlans, { 1: "First, changed." });
    const grown = await callTool("plan_video", { ...twoScenes, scenes: [...twoScenes.scenes, { idea: "Where levers are." }] }, ctx);
    assert.match(grown.text, /plan scene 2 with plan_scene/);
    assert.match((await callTool("write_beat", beat("A lever."), ctx)).text, /scene 2, scene 3/);
  }));

test("with the switch off, nothing is planned or checked and plan_scenes is offered as before", () =>
  off(async () => {
    const names = listing().map((t) => t.name);
    assert.ok(names.includes("plan_scenes"));
    assert.ok(!names.includes("plan_video") && !names.includes("plan_scene"));
    const ctx = context();
    assert.match((await callTool("plan_video", twoScenes, ctx)).text, /There is no tool "plan_video"/);
    const taken = await callTool("write_beat", beat("A lever is a bar."), ctx);
    assert.equal(taken.isError, undefined, taken.text);
    assert.doesNotMatch(taken.text, /of the plan/);
  }));

test("with the switch on, plan_video and plan_scene take plan_scenes' place, and a draft written before the switch is never refused", () =>
  on(async () => {
    const names = listing().map((t) => t.name);
    assert.deepEqual(names.slice(0, 2), ["plan_video", "plan_scene"]);
    assert.ok(!names.includes("plan_scenes"));
    const ctx = context();
    ctx.draft.script = { title: "Levers", idea: "", scenes: [] };
    await withEnv({ SCENES_DISABLE: "teachingPlan" }, () => callTool("write_beat", beat("Written before the switch."), ctx));
    assert.equal(ctx.draft.script.scenes.length, 1);
    const another = await callTool("write_beat", beat("And here is another beat."), ctx);
    assert.equal(another.isError, undefined, another.text);
  }));

test("with approval asked, the plans are what the person approves, once every scene has one", () =>
  on(async () => {
    const ctx = context(opened(), { ...request, approveScenes: true });
    assert.match((await callTool("write_beat", beat("A lever."), ctx)).text, /approve the plan.*plan_video.*plan_scene/s);
    await callTool("plan_video", twoScenes, ctx);
    assert.equal(pausesForApproval("plan_video", ctx.draft, ctx.request), false);
    await callTool("plan_scene", { scene: 1, plan: "First." }, ctx);
    assert.equal(pausesForApproval("plan_scene", ctx.draft, ctx.request), false);
    const last = await callTool("plan_scene", { scene: 2, plan: "Second." }, ctx);
    assert.match(last.text, /pauses here until the person approves/);
    assert.equal(pausesForApproval("plan_scene", ctx.draft, ctx.request), true);
    assert.match(ctx.draft.sceneList!, /The video plan:[\s\S]*1\. A lever is a bar[\s\S]*First\.[\s\S]*Second\./);
    ctx.draft.sceneListApproved = true;
    assert.equal(pausesForApproval("plan_scene", ctx.draft, ctx.request), false);
  }));

test("a live job asked for approval pauses once every scene is planned, before any scene is drawn", () =>
  on(async () => {
    const dir = mkdtempSync(join(tmpdir(), "teaching-plan-live-"));
    const req = { ...request, approveScenes: true };
    let start: { turnId: string; callback: { token: string }; prompt: string; tools: { name: string }[] } | undefined;
    const connector = new Connector({ url: "http://127.0.0.1:1", token: "test" }, async (url, init) => {
      if (String(url).endsWith("/status")) return Response.json({ agent: "test", agents: [{ id: "test", installed: true, signedIn: true }] });
      if (String(url).endsWith("/turns")) { start = JSON.parse(String(init?.body)); return Response.json({ ok: true, agent: "test" }); }
      return Response.json({});
    });
    const jobs = new Jobs({ dataDir: dir, connector, voice: silentVoice(), styles: listStyles, callbackBase: () => "http://127.0.0.1:1", log: () => undefined, knowledge: false });
    try {
      jobs.create(req);
      for (let i = 0; i < 100 && !start; i++) await new Promise((resolve) => setTimeout(resolve, 5));
      assert.ok(start);
      assert.match(start.prompt, /plan_video/);
      assert.doesNotMatch(start.prompt, /plan_scenes/);
      const call = (name: string, args: unknown) => jobs.toolCall(start!.turnId, `Bearer ${start!.callback.token}`, { name, arguments: args });
      await call("plan_video", twoScenes);
      await call("plan_scene", { scene: 1, plan: "First." });
      assert.equal(jobs.get(req.id)!.state, "writing");
      const last = await call("plan_scene", { scene: 2, plan: "Second." });
      assert.equal(last?.isError, undefined);
      assert.equal(jobs.get(req.id)!.state, "stopped");
      assert.equal(jobs.get(req.id)!.awaitingApproval, true);
      assert.match(view(jobs.get(req.id)!).sceneList!, /The video plan:[\s\S]*Second\./);
      const draft = JSON.parse(readFileSync(join(dir, req.id, "draft.json"), "utf8"));
      assert.deepEqual(draft.scenes, {});
      assert.deepEqual(draft.scenePlans, { 1: "First.", 2: "Second." });
      await new Promise((resolve) => setTimeout(resolve, 20));
    } finally { await jobs.stop(req.id); rmSync(dir, { recursive: true, force: true }); }
  }));
