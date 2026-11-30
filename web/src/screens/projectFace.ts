import type { Glimpse } from "../api/types";
import { SLOT_COUNT } from "../design/formatLook";

/** How many of a project's newest outputs Home looks through for its picture. */
export const FACE_LOOKS_AT = 12;

/**
 * The made thing whose face stands for a project: the newest with a moving picture, else the newest with a still one,
 * else simply the newest. `made` is newest first, as the engine lists it.
 */
export function bestMade<T extends { glimpse?: Glimpse | undefined }>(made: readonly T[]): T | undefined {
  return made.find((o) => o.glimpse?.media?.kind === "video") ?? made.find((o) => o.glimpse?.media?.kind === "image") ?? made[0];
}

/** A colour slot for a project with nothing made yet, the same each time for the same project; never the neutral one. */
export function projectSlot(seed: string): number {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return (h % (SLOT_COUNT - 1)) + 1;
}

/** The first letter or digit of a title, for its face when it has nothing made yet. */
export function initialOf(title: string): string {
  const first = title.match(/[\p{L}\p{N}]/u)?.[0];
  return first ? first.toLocaleUpperCase() : "";
}
