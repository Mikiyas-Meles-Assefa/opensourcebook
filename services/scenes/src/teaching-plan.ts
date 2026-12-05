/**
 * The video is planned before it is drawn: first the whole video, then each scene, then the scenes are written.
 *
 * `plan_video` keeps who is watching, what they should be able to do at the end, what is left out, what carries across
 * scenes, and the scenes in order, each with its one new idea and what it needs from earlier scenes. `plan_scene` keeps
 * one scene's plan, by its number in the video plan. Both can be sent again at any time. `write_beat` takes no scene
 * until the video plan exists and every scene in it has a plan; that check is existence only, never what a plan says.
 * The owner decided this as a named exception to "no gates on the agent". Each taken beat's answer carries its scene's
 * plan and the next one's. All of it is behind the `teachingPlan` switch; off, nothing here is offered or checked.
 */
import { featureEnabled, type FeatureEnv, type FeatureFlags } from "./features.ts";
import type { Draft, Tool, ToolAnswer, ToolContext } from "./tools.ts";

/** The whole video's plan: the words, and the scenes in order. */
export interface VideoPlan {
  plan: string;
  scenes: { idea: string; needs?: string }[];
}

/** What this module keeps in the job's draft. */
export interface PlanDraft {
  videoPlan?: VideoPlan;
  /** Each scene's plan, by its number in the video plan (1 is the first). */
  scenePlans?: Record<string, string>;
}

export const teachingPlanOn = (flags?: Partial<FeatureFlags>, env?: FeatureEnv) => featureEnabled("teachingPlan", flags, env);

/** The page on planning, opened with read_skill. */
export const PLANNING_PAGE = "teaching/references/planning.md";

/** Sane upper sizes, never a judgment of what a plan says. */
export const PLAN_CAP = { videoPlan: 12_000, scenePlan: 12_000, idea: 1_000, needs: 1_000 };

const fail = (text: string): ToolAnswer => ({ text, isError: true });
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const pageLine = () => {
  const [skill, ...rest] = PLANNING_PAGE.split("/");
  return `The page on planning is read_skill ${skill} ${rest.join("/")}.`;
};

/** The scene numbers of the video plan that have no scene plan yet, in order. */
export function unplanned(draft: PlanDraft): number[] {
  const count = draft.videoPlan?.scenes.length ?? 0;
  return Array.from({ length: count }, (_, i) => i + 1).filter((n) => !draft.scenePlans?.[n]);
}

/** True when there is a video plan and every scene in it has a scene plan. */
export const allPlanned = (draft: PlanDraft) => !!draft.videoPlan && unplanned(draft).length === 0;

const sceneLine = (n: number, s: VideoPlan["scenes"][number]) => `${n}. ${s.idea}${s.needs ? ` (needs: ${s.needs})` : ""}`;
const squeeze = (s: string) => s.replace(/\n{2,}/g, "\n").trim();

/** The video plan and every scene plan together, compact: what the read-through and the person's approval show. */
export function plansText(draft: PlanDraft): string {
  const v = draft.videoPlan;
  if (!v) return "";
  return [
    "The video plan:",
    squeeze(v.plan),
    "",
    ...v.scenes.flatMap((s, i) => {
      const plan = draft.scenePlans?.[i + 1];
      return [sceneLine(i + 1, s), plan ? squeeze(plan).split("\n").map((l) => `   ${l}`).join("\n") : "   (no scene plan yet)"];
    }),
  ].join("\n");
}

/**
 * Why write_beat cannot take a scene yet, in one or two lines; empty when it can. Empty with the switch off, and for a
 * draft that already has beats and was never planned (made before the switch), which is never refused.
 */
export function planOwed(draft: Draft & PlanDraft): string {
  if (!teachingPlanOn()) return "";
  if (!draft.videoPlan) {
    if (draft.script?.scenes.length) return "";
    return "No scene is written before the video is planned. Send plan_video first (the whole video and its scenes), then plan_scene for each scene; then send this beat again.";
  }
  const owed = unplanned(draft);
  if (!owed.length) return "";
  return `No scene is written before every scene in the video plan has its plan. Still to plan with plan_scene: ${owed.map((n) => `scene ${n}`).join(", ")}. Then send this beat again.`;
}

/**
 * What a taken beat's answer ends with: the plan of the scene it is (the Nth beat is scene N) and the next scene's plan.
 * Empty when the beat is not a planned scene.
 */
export function plansBeside(draft: Draft & PlanDraft, beatId: string): string[] {
  if (!teachingPlanOn() || !draft.videoPlan) return [];
  const n = (draft.script?.scenes.findIndex((s) => s.id === beatId) ?? -1) + 1;
  const plan = n > 0 ? draft.scenePlans?.[n] : undefined;
  if (!plan) return [];
  const next = draft.scenePlans?.[n + 1];
  return [`This beat is scene ${n} of the plan. Its plan:\n${plan.trim()}`, ...(next ? [`Next, scene ${n + 1}'s plan:\n${next.trim()}`] : [])];
}

/**
 * When the person asked to approve the plan and every scene now has one: the plans become the text they approve, and
 * the video pauses. True when it should.
 */
export function readyForApproval(ctx: ToolContext): boolean {
  const d = ctx.draft as Draft & PlanDraft;
  if (!ctx.request.approveScenes || d.sceneListApproved || !allPlanned(d)) return false;
  d.sceneList = plansText(d);
  return true;
}

export const planVideo: Tool = {
  name: "plan_video",
  description:
    "Plan the whole video before any scene is written. In plan, in your own words: who is watching and what they already have, what they should be able to do or see at the end, what is left out and why, and what carries across scenes. In scenes, the scenes in order, each with the one new idea it brings and what it needs from earlier scenes. Send it again any time to change it; scene plans of scenes still in it are kept. Scenes are written once the video and each of its scenes have a plan.",
  inputSchema: {
    type: "object",
    properties: {
      plan: { type: "string", description: "The whole video's plan, in words." },
      scenes: {
        type: "array",
        description: "The scenes in order.",
        items: { type: "object", properties: { idea: { type: "string", description: "The one new idea of this scene." }, needs: { type: "string", description: "What it needs from earlier scenes, if anything." } }, required: ["idea"] },
      },
    },
    required: ["plan", "scenes"],
  },
  async run(input, ctx) {
    const d = ctx.draft as Draft & PlanDraft;
    const plan = text(input.plan);
    const list = Array.isArray(input.scenes) ? input.scenes : [];
    const max = ctx.request.limits.maxScenes;
    const problems: string[] = [];
    if (!plan) problems.push("plan: the whole video's plan, in words.");
    else if (plan.length > PLAN_CAP.videoPlan) problems.push(`plan: at most ${PLAN_CAP.videoPlan} characters.`);
    if (!list.length) problems.push("scenes: at least one scene, each with its idea.");
    else if (list.length > max) problems.push(`scenes: at most ${max}.`);
    const scenes = list.map((item, i) => {
      const s = (typeof item === "object" && item !== null ? item : {}) as Record<string, unknown>;
      const idea = text(s.idea);
      const needs = text(s.needs);
      if (!idea) problems.push(`scene ${i + 1}: its idea.`);
      else if (idea.length > PLAN_CAP.idea) problems.push(`scene ${i + 1}: an idea of at most ${PLAN_CAP.idea} characters.`);
      if (needs.length > PLAN_CAP.needs) problems.push(`scene ${i + 1}: needs of at most ${PLAN_CAP.needs} characters.`);
      return { idea, ...(needs ? { needs } : {}) };
    });
    if (problems.length) return fail(["Not taken:", ...problems.map((p) => `- ${p}`)].join("\n"));
    ctx.step("Planning the video");
    d.videoPlan = { plan, scenes };
    // Scene plans of scenes that are still in the plan are kept.
    if (d.scenePlans) for (const k of Object.keys(d.scenePlans)) if (Number(k) > scenes.length) delete d.scenePlans[k];
    const pause = readyForApproval(ctx);
    ctx.save();
    const owed = unplanned(d);
    return {
      text: [
        "The video plan is saved. Its scenes:",
        ...scenes.map((s, i) => sceneLine(i + 1, s)),
        "",
        pause
          ? "Every scene has its plan. The video pauses here until the person approves it."
          : owed.length
            ? `Next, plan scene ${owed[0]} with plan_scene: its steps in order, what is on screen and how it moves, and why that helps the viewer. ${pageLine()}`
            : "Every scene still has its plan; send plan_scene for any scene whose plan should change.",
      ].join("\n"),
    };
  },
};

export const planScene: Tool = {
  name: "plan_scene",
  description:
    "Plan one scene of the video plan before it is written, by its number there. In plan, in words: the steps of the scene in order, and for each the spoken words that start it, what is on screen and where it sits next to what is already there, how it arrives, moves or changes, and why that helps the viewer; which way of showing it you chose and one you turned down; where it is slow and where it speeds up. Send it again any time to change it.",
  inputSchema: {
    type: "object",
    properties: {
      scene: { type: "number", description: "The scene's number in the video plan, 1 for the first." },
      plan: { type: "string", description: "The scene's plan, in words." },
    },
    required: ["scene", "plan"],
  },
  async run(input, ctx) {
    const d = ctx.draft as Draft & PlanDraft;
    if (!d.videoPlan) return fail("There is no video plan yet. Send plan_video first, with the whole video and its scenes; then plan each scene.");
    const count = d.videoPlan.scenes.length;
    const n = Number(input.scene);
    if (!Number.isInteger(n) || n < 1 || n > count) return fail(`There is no scene ${String(input.scene ?? "")} in the video plan; it has scenes 1 to ${count}. Send plan_video again to add one.`);
    const plan = text(input.plan);
    if (!plan) return fail(`Send scene ${n}'s plan, in words.`);
    if (plan.length > PLAN_CAP.scenePlan) return fail(`Scene ${n}'s plan: at most ${PLAN_CAP.scenePlan} characters.`);
    ctx.step(`Planning scene ${n}`);
    const wasOwed = unplanned(d);
    const changed = !!d.scenePlans?.[n];
    (d.scenePlans ??= {})[n] = plan;
    const pause = readyForApproval(ctx);
    ctx.save();
    const owed = unplanned(d);
    const saved = `Scene ${n}'s plan is ${changed ? "changed" : "saved"}.`;
    if (owed.length) return { text: `${saved} Next, plan scene ${owed[0]} with plan_scene.` };
    // The last scene planned: every plan together, to read once as the viewer.
    if (wasOwed.length)
      return {
        text: [
          `${saved} Every scene has its plan now:`,
          "",
          plansText(d),
          "",
          "Read them once as the viewer would, from the start: does anything repeat, and does any scene need something no earlier scene gave? Send plan_scene again for any scene to change it.",
          pause ? "The video pauses here until the person approves this plan." : "Then write the scenes with write_beat, scene 1 first.",
        ].join("\n"),
      };
    return { text: `${saved}${pause ? " The video pauses here until the person approves this plan." : ""}` };
  },
};

export const PLAN_TOOLS: Tool[] = [planVideo, planScene];
