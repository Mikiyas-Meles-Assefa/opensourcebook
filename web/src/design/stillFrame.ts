/** Drawing one frame of a video as a still (VideoStill.tsx). */

/** How far a frame's shape may differ from its box before it is shown whole, on its own edge colours, not cropped. */
const CROP_TOLERANCE = 0.15;
/** How much larger than whole a frame of another shape may be drawn, so its drawing reads on a small card. */
const WHOLE_ZOOM = 1.5;
/** How wide the frame is sampled to find where its drawing is, in pixels. */
const PROBE_WIDTH = 64;
/** How far a sampled pixel's colour may stray from the background (summed over red, green and blue) and still be background. */
const BACKGROUND_SLACK = 48;
/** Room kept around the drawing found, as a share of the frame's side, so nothing drawn touches the card's edge. */
const CONTENT_MARGIN = 0.06;
/** How near the frame's edge a drawing may come and still count as stopping short of it, as a share of the side. */
const EDGE = 0.02;

/** A part of the frame, each side as a share of the frame's own (0 to 1). */
export interface Part {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Draws the video's current frame to fill a `w` by `h` box, cropped or whole as `layoutFrame` says, any room left on
 * the colour of the frame's own edges.
 */
export function drawFrame(c: HTMLCanvasElement, video: HTMLVideoElement, w: number, h: number) {
  const scale = Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const left = edgeColour(video, 0, 0, 2, vh);
  const fit = layoutFrame(vw, vh, c.width, c.height, drawnPart(video, left));
  if (fit.w < c.width - 0.5) {
    ctx.fillStyle = css(left);
    ctx.fillRect(0, 0, c.width / 2, c.height);
    ctx.fillStyle = css(edgeColour(video, vw - 2, 0, 2, vh));
    ctx.fillRect(c.width / 2, 0, c.width / 2, c.height);
  }
  if (fit.h < c.height - 0.5) {
    ctx.fillStyle = css(edgeColour(video, 0, 0, vw, 2));
    ctx.fillRect(0, 0, c.width, c.height / 2);
    ctx.fillStyle = css(edgeColour(video, 0, vh - 2, vw, 2));
    ctx.fillRect(0, c.height / 2, c.width, c.height / 2);
  }
  ctx.drawImage(video, fit.x, fit.y, fit.w, fit.h);
  // Reading a pixel back throws when the frame is not this page's own, so a still that cannot be shown is found here.
  ctx.getImageData(0, 0, 1, 1);
}

/**
 * Where a `vw` by `vh` frame goes in a `bw` by `bh` box, so that nothing drawn, a title most of all, is cut mid-line.
 * `drawn` says where the frame's drawing is, when known. A frame near the box's shape covers the box, unless that
 * would cut a drawing that stops short of the frame's edge; then it is drawn just small enough to keep it. A frame of
 * another shape is shown whole, centred, and larger (up to WHOLE_ZOOM) only where plain page around its drawing can
 * be cut. A drawing that runs to the frame's edge (a photograph) is cropped like any picture.
 */
export function layoutFrame(vw: number, vh: number, bw: number, bh: number, drawn?: Part): { mode: "cover" | "whole"; x: number; y: number; w: number; h: number } {
  const near = Math.abs(vw / vh / (bw / bh) - 1) <= CROP_TOLERANCE;
  const whole = Math.min(bw / vw, bh / vh);
  const cover = Math.max(bw / vw, bh / vh);
  const part = drawn && drawn.w > 0 && drawn.h > 0 ? drawn : undefined;
  const kept = part ? withMargin(part) : undefined;
  let k: number;
  if (near) {
    // Only the side that covering cuts matters; a drawing touching either end of it is a picture, cropped as one.
    const cutsWidth = vw * cover > bw + 0.5;
    const inside = part && (cutsWidth ? part.x > EDGE && part.x + part.w < 1 - EDGE : part.y > EDGE && part.y + part.h < 1 - EDGE);
    const fits = inside && kept ? (cutsWidth ? bw / (vw * kept.w) : bh / (vh * kept.h)) : cover;
    k = Math.max(whole, Math.min(cover, fits));
  } else {
    k = kept ? Math.max(whole, Math.min(whole * WHOLE_ZOOM, cover, bw / (vw * kept.w), bh / (vh * kept.h))) : whole;
  }
  const w = vw * k;
  const h = vh * k;
  const mid = (p: number | undefined, len: number | undefined) => (p === undefined || len === undefined ? 0.5 : p + len / 2);
  return { mode: near ? "cover" : "whole", x: place(bw, w, mid(kept?.x, kept?.w)), y: place(bh, h, mid(kept?.y, kept?.h)), w, h };
}

/** Where along one side a drawn length `len` starts in a box side `box`, so the point at `centre` (a share) sits mid-box, never showing past the frame's own ends. */
function place(box: number, len: number, centre: number): number {
  if (len <= box) return (box - len) / 2;
  return Math.min(0, Math.max(box - len, box / 2 - centre * len));
}

function withMargin(p: Part): Part {
  const x = Math.max(0, p.x - CONTENT_MARGIN);
  const y = Math.max(0, p.y - CONTENT_MARGIN);
  return { x, y, w: Math.min(1, p.x + p.w + CONTENT_MARGIN) - x, h: Math.min(1, p.y + p.h + CONTENT_MARGIN) - y };
}

/**
 * The part of a `w` by `h` grid of RGBA pixels that differs from the background colour `bg`: the drawing on a plain
 * page. Undefined when nothing does.
 */
export function contentPart(pixels: ArrayLike<number>, w: number, h: number, bg: readonly [number, number, number]): Part | undefined {
  let top = h;
  let bottom = -1;
  let left = w;
  let right = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const off = Math.abs(pixels[i]! - bg[0]) + Math.abs(pixels[i + 1]! - bg[1]) + Math.abs(pixels[i + 2]! - bg[2]);
      if (off <= BACKGROUND_SLACK) continue;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      if (x < left) left = x;
      if (x > right) right = x;
    }
  if (bottom < 0) return undefined;
  return { x: left / w, y: top / h, w: (right + 1 - left) / w, h: (bottom + 1 - top) / h };
}

/** Where the video's current frame has its drawing, found on a small copy of it against the colour of its left edge. */
function drawnPart(video: HTMLVideoElement, bg: readonly [number, number, number]): Part | undefined {
  const pw = PROBE_WIDTH;
  const ph = Math.max(1, Math.round((PROBE_WIDTH * video.videoHeight) / video.videoWidth));
  const probe = document.createElement("canvas");
  probe.width = pw;
  probe.height = ph;
  const p = probe.getContext("2d", { willReadFrequently: true });
  if (!p) return undefined;
  p.drawImage(video, 0, 0, pw, ph);
  return contentPart(p.getImageData(0, 0, pw, ph).data, pw, ph, bg);
}

/** The average colour of a strip of the frame (`sw` by `sh` from `sx`, `sy`): the colour of that edge. */
function edgeColour(video: HTMLVideoElement, sx: number, sy: number, sw: number, sh: number): [number, number, number] {
  const probe = document.createElement("canvas");
  probe.width = 1;
  probe.height = 1;
  const p = probe.getContext("2d");
  if (!p) return [15, 23, 42];
  p.drawImage(video, Math.max(0, sx), Math.max(0, sy), sw, sh, 0, 0, 1, 1);
  const [r, g, b] = p.getImageData(0, 0, 1, 1).data;
  return [r!, g!, b!];
}

function css([r, g, b]: readonly [number, number, number]): string {
  return `rgb(${r} ${g} ${b})`;
}
