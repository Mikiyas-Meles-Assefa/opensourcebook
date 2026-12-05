/**
 * A draft whose agent already opened the page on designing from the idea and planned the video, so its first beat is
 * taken (test/design-page.test.ts tests the page's refusal, test/teaching-plan.test.ts the plan's).
 */
import { emptyMaking } from "../../src/making.ts";
import { emptyDraft, type Draft } from "../../src/tools.ts";

export const openedDraft = (): Draft => ({ ...emptyDraft(), made: { ...emptyMaking(), designPage: "read_skill" }, ...plannedDraft() });

/** A video plan of one scene, with that scene's plan: enough for write_beat to take any beat. */
export const plannedDraft = (): Pick<Draft, "videoPlan" | "scenePlans"> => ({ videoPlan: { plan: "A test video.", scenes: [{ idea: "The one idea." }] }, scenePlans: { 1: "One step." } });

/** The calls that plan a video of two scenes, as an agent would send them before its first beat. */
export const PLAN_CALLS: [string, Record<string, unknown>][] = [
  ["plan_video", { plan: "For someone who has never used a lever: by the end they can say why a long arm lifts a heavy load.", scenes: [{ idea: "A lever is a bar on a fulcrum." }, { idea: "A long arm trades distance for force.", needs: "the lever" }] }],
  ["plan_scene", { scene: 1, plan: "The bar is drawn on its fulcrum as the voice names it." }],
  ["plan_scene", { scene: 2, plan: "The long arm is pushed down and the load near the fulcrum rises." }],
];
