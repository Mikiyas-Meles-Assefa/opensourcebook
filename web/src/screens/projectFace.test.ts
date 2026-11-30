import { expect, test } from "vitest";
import { bestMade, initialOf, projectSlot } from "./projectFace";

test("a project's face is its newest video, else its newest picture, else its newest thing", () => {
  const quiz = { id: "q", glimpse: { text: "What is it?" } };
  const image = { id: "i", glimpse: { media: { kind: "image", url: "/a" } } };
  const video = { id: "v", glimpse: { media: { kind: "video", url: "/b", atMs: 9_500 } } };
  expect(bestMade([quiz, image, video])?.id).toBe("v");
  expect(bestMade([quiz, image])?.id).toBe("i");
  expect(bestMade([quiz])?.id).toBe("q");
  expect(bestMade([])).toBeUndefined();
});

test("a project with nothing made keeps one colour of its own and shows its first letter", () => {
  expect(projectSlot("p1")).toBe(projectSlot("p1"));
  for (const seed of ["a", "p1", "a much longer id 1234", ""]) {
    expect(projectSlot(seed)).toBeGreaterThanOrEqual(1);
    expect(projectSlot(seed)).toBeLessThanOrEqual(7);
  }
  expect(initialOf("why sourdough rises")).toBe("W");
  expect(initialOf("  “2024 taxes”")).toBe("2");
  expect(initialOf("…")).toBe("");
});
