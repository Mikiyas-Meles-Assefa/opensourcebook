import { useEffect, useRef, useState } from "react";
import { drawFrame } from "./stillFrame";

/** Where a video with no moment of its own is shown: a second in, past a first frame that is often blank. */
const DEFAULT_AT_MS = 1_000;

/**
 * One frame of a video as a still picture: the video is loaded only once its box is near the screen, sought to
 * `atMs`, drawn on a canvas and let go, so a page of cards holds pictures, not players. A frame whose shape does not
 * suit its box (a tall video on a wide card) is shown whole, its sides filled with the colour of its own edges. When
 * the frame cannot be drawn, the video itself stays, at that moment. Give it a `key` of its source and moment, so a
 * new one starts afresh.
 */
export function VideoStill({ src, atMs }: { src: string; atMs?: number }) {
  const box = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  // Where the page cannot tell what is on screen, every still loads at once.
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
  const [state, setState] = useState<"loading" | "drawn" | "video">("loading");
  const at = Math.max(0, atMs ?? DEFAULT_AT_MS) / 1000;

  useEffect(() => {
    const el = box.current;
    if (!el || near) return;
    const seen = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "400px" });
    seen.observe(el);
    return () => seen.disconnect();
  }, [near]);

  function seek(video: HTMLVideoElement) {
    const end = Number.isFinite(video.duration) && video.duration > 0 ? video.duration - 0.05 : at;
    const to = Math.min(at, end);
    if (Math.abs(video.currentTime - to) < 0.01) draw(video);
    else video.currentTime = to;
  }

  function draw(video: HTMLVideoElement) {
    const c = canvas.current;
    const holder = box.current;
    if (!c || !holder || !video.videoWidth || !video.videoHeight) return setState("video");
    try {
      drawFrame(c, video, holder.clientWidth || 320, holder.clientHeight || 200);
      setState("drawn");
    } catch {
      setState("video");
    }
  }

  return (
    <span ref={box} className={`still ${state}`}>
      <canvas ref={canvas} />
      {near && state !== "drawn" && (
        <video
          src={`${src}#t=${at}`}
          preload="auto"
          muted
          playsInline
          tabIndex={-1}
          onLoadedData={(e) => seek(e.currentTarget)}
          onSeeked={(e) => e.currentTarget.readyState >= 2 && draw(e.currentTarget)}
          onError={() => setState("video")}
        />
      )}
    </span>
  );
}
