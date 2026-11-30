/**
 * A style's toolkit (`design.world.toolkit`): what the style is built to draw and move, each a line and a snippet. The
 * snippets build as written in their own style.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { emptyToolbox } from "../engine/language/toolbox.ts";
import { themeFrom } from "../engine/render/theme.ts";
import { resolveWorld, toolkitStandsAlone, toolkitText, WORLD_TOOLKIT_BYTES } from "../engine/style/world.ts";
import { closeRenderer } from "../pipeline/stages/scene.ts";
import { useChrome } from "../src/chrome.ts";
import { buildScene } from "../src/scene.ts";
import { allStyles, styleFile } from "../src/styles.ts";
import { estimate } from "../src/voice.ts";

useChrome();
const folder = mkdtempSync(join(tmpdir(), "opensourcebook-style-toolkit-"));
after(async () => {
  await closeRenderer();
  rmSync(folder, { recursive: true, force: true });
});

type Entry = { does: string; write: string };
const toolkitOf = (style: string): Entry[] => themeFrom(style).design?.world?.toolkit ?? [];
const withToolkit = allStyles().map((s) => s.id).filter((id) => toolkitOf(id).length);

// A picture for snippets that show one, kept as the agent keeps one with save_image.
const fixtures = new URL("./fixtures/", import.meta.url).pathname;
const assets = { root: fixtures, files: { photo: "documentary-map.png" } };

test("every style with a world offers a compact toolkit, each entry one line and a snippet", () => {
  const worlds = allStyles().map((s) => s.id).filter((id) => (styleFile(id) as { design?: { world?: unknown } }).design?.world);
  assert.ok(worlds.length >= 4, "the styles with worlds");
  assert.deepEqual(withToolkit, worlds, "each style with a world says what it is built to draw and move");
  for (const style of withToolkit) {
    const entries = toolkitOf(style);
    assert.ok(toolkitStandsAlone(entries[0]!.write), `${style}: the first snippet stands on its own`);
    for (const e of entries) assert.ok(!e.does.includes("\n") && e.write.trim().length > 0, `${style}: ${e.does}`);
    const bytes = Buffer.byteLength(toolkitText(themeFrom(style)));
    assert.ok(bytes >= 600 && bytes <= WORLD_TOOLKIT_BYTES, `${style}'s toolkit is ${bytes} bytes`);
  }
});

test("a toolkit that is not a list of one-line entries with snippets is refused", () => {
  const world = structuredClone((styleFile("blueprint") as unknown as { design: { world: Record<string, unknown> } }).design.world);
  const refused = (toolkit: unknown, why: RegExp) => assert.throws(() => resolveWorld({ ...world, toolkit }), why);
  refused([], /at least one entry/);
  refused([{ does: "x", write: "@0\nbox a" , extra: 1 }], /unknown setting/);
  refused([{ does: "two\nlines", write: "@0\nbox a" }], /one line/);
  refused([{ does: "x", write: " " }], /non-empty string/);
  refused(Array.from({ length: 11 }, () => ({ does: "x", write: "@0\nbox a" })), /at most 10/);
  refused(Array.from({ length: 4 }, () => ({ does: "x".repeat(200), write: "y".repeat(400) })), /keep the whole toolkit/);
});

// Each snippet builds as the agent would write it: one that stands alone as a scene, one that does not as a later keep
// state of the last one that did. The narration is long enough for every spoken moment the snippets name.
const narration = "First we look at the whole thing, then we take it apart piece by piece, measure the part that matters, and finally put every piece back where it belongs so you can see it working again from the start.";
for (const style of withToolkit) {
  test(`every snippet of the ${style} toolkit builds in its style`, async () => {
    let ground = "";
    for (const [i, e] of toolkitOf(style).entries()) {
      let source = e.write;
      if (toolkitStandsAlone(e.write)) ground = e.write;
      else {
        const last = Math.max(...[...ground.matchAll(/^@(\d+)/gm)].map((m) => Number(m[1])));
        source = `${ground}\n@${last + 2} keep\n${e.write}`;
      }
      for (const m of source.matchAll(/@(\d+)/g)) assert.ok(Number(m[1]) < narration.split(" ").length);
      const scene = { id: "s1", narration, onScreenText: [], visual: e.does, cites: [] };
      const built = await buildScene({ title: "t", idea: e.does, brief: "", style, frame: { width: 1080, height: 1920 }, scene, timing: estimate(narration), toolbox: emptyToolbox(), assets }, `${source}\n`, join(folder, style, String(i)));
      assert.deepEqual(built.problems, [], `${style} toolkit ${i} (${e.does}):\n${source}`);
      assert.equal(built.ok, true);
    }
  });
}
