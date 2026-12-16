import type { CaptionItem } from "@/types/editor.types";

/** Caption font size in frame pixels (fontSize is set for a 360px-wide frame). */
export const captionFontPx = (c: Pick<CaptionItem, "fontSize">, frameWidth: number) => c.fontSize * (frameWidth / 360);

/** Box padding around a caption, in frame pixels at scale 1. */
export const CAPTION_PAD = { x: 10, y: 4 };

/**
 * The caption's centre, normalized to the frame. A caption that was never moved sits at its
 * top / centre / bottom slot (a one-line box: its height is estimated, so the export can match).
 */
export function captionCenter(c: CaptionItem, frameWidth: number, frameHeight: number) {
  if (c.x !== undefined && c.y !== undefined) return { x: c.x, y: c.y };
  const half = (captionFontPx(c, frameWidth) * 1.25 + CAPTION_PAD.y * 2) / 2 / frameHeight;
  const y = c.position === "top" ? 0.08 + half : c.position === "center" ? 0.45 + half : 0.9 - half;
  return { x: 0.5, y };
}
