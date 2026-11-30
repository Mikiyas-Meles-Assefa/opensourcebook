import { expect, test } from "vitest";
import { contentPart, layoutFrame } from "./stillFrame";

test("a frame near the card's shape covers it, a photograph running to its edges too", () => {
  expect(layoutFrame(1920, 1080, 320, 200)).toMatchObject({ mode: "cover", w: 320 * (1080 / 1080) * (200 / 180), h: 200 });
  expect(layoutFrame(1920, 1080, 320, 200, { x: 0, y: 0, w: 1, h: 1 })).toMatchObject({ mode: "cover", h: 200 });
});

test("a frame near the card's shape whose title sits just inside its top is drawn small enough to keep the title", () => {
  // A little taller than the card, so covering it cuts top and bottom.
  const fit = layoutFrame(1600, 1080, 320, 200, { x: 0.3, y: 0.03, w: 0.4, h: 0.9 });
  expect(fit.h).toBeLessThan(1080 * (320 / 1600));
  expect(fit.h).toBeGreaterThanOrEqual(200 - 0.01);
  // The title, and the plain page above it, are inside the box.
  expect(fit.y).toBeGreaterThanOrEqual(-0.01);
  // Drawing that stops short only of the sides it does not cut leaves it covering.
  expect(layoutFrame(1600, 1080, 320, 200, { x: 0.3, y: 0, w: 0.4, h: 1 }).w).toBeCloseTo(320);
});

test("a tall frame on a wide card with nothing known of its drawing is shown whole, centred, never cut", () => {
  const tall = layoutFrame(1080, 1920, 320, 200);
  expect(tall.mode).toBe("whole");
  expect(tall.h).toBeCloseTo(200);
  expect(tall.y).toBeCloseTo(0);
  expect(tall.x).toBeCloseTo((320 - tall.w) / 2);
});

test("a tall frame filled top to bottom with drawing stays whole, so a title at its top is not cut", () => {
  const tall = layoutFrame(1080, 1920, 320, 200, { x: 0.1, y: 0.02, w: 0.8, h: 0.96 });
  expect(tall.y).toBeCloseTo(0);
  expect(tall.y + tall.h).toBeCloseTo(200);
});

test("a tall frame with plain page above and below its drawing is drawn larger, cutting only the plain page", () => {
  const drawn = { x: 0.1, y: 0.3, w: 0.8, h: 0.4 };
  const tall = layoutFrame(1080, 1920, 320, 200, drawn);
  expect(tall.h).toBeCloseTo(200 * 1.5);
  // The drawing, with its margin, is inside the box.
  expect(tall.y + (drawn.y - 0.06) * tall.h).toBeGreaterThanOrEqual(-0.01);
  expect(tall.y + (drawn.y + drawn.h + 0.06) * tall.h).toBeLessThanOrEqual(200.01);
});

test("a drawing near the frame's top keeps the frame's top edge in the box rather than showing past it", () => {
  const tall = layoutFrame(1080, 1920, 320, 200, { x: 0.1, y: 0.0, w: 0.8, h: 0.5 });
  expect(tall.y).toBeCloseTo(0);
  expect(tall.h).toBeGreaterThan(200);
});

test("the drawing on a plain page is found against the page's colour", () => {
  const w = 4;
  const h = 6;
  const px = new Uint8ClampedArray(w * h * 4).fill(250);
  const ink = (x: number, y: number) => px.set([20, 20, 20, 255], (y * w + x) * 4);
  ink(1, 2);
  ink(2, 3);
  expect(contentPart(px, w, h, [250, 250, 250])).toEqual({ x: 0.25, y: 2 / 6, w: 0.5, h: 2 / 6 });
  expect(contentPart(new Uint8ClampedArray(w * h * 4).fill(250), w, h, [250, 250, 250])).toBeUndefined();
});
