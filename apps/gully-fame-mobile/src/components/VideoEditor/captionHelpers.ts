/** Caption maths for the Captions panel (kept out of the component so it can be tested). */

export interface CaptionStyle {
  fontSize: number;
  fontFamily: string;
  color: string;
  backgroundColor: string;
  position: "top" | "center" | "bottom";
  animation: "none" | "fade" | "slide" | "typewriter";
}

export interface TimedLine {
  id: string;
  text: string;
  startTime: number;
  endTime: number;
}

export const CAPTION_BOX = "rgba(0,0,0,0.7)";
export const NO_BOX = "transparent";
/** Shortest a caption may be, in seconds. */
export const MIN_CAPTION = 0.5;

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
  fontSize: 20,
  fontFamily: "System",
  color: "#FFFFFF",
  backgroundColor: CAPTION_BOX,
  position: "bottom",
  // Not drawn by the preview or the export yet, so the panel doesn't offer it.
  animation: "none",
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Lines from the auto-caption result: the server's own timings when it sends segments,
 * otherwise the plain text split into 6-word lines spread over the video by word count.
 */
export function linesFromTranscript(
  data: { segments?: { text: string; start: number; end: number }[]; caption?: string },
  videoDuration: number,
  stamp: number
): TimedLine[] {
  const segments = (data.segments ?? []).filter((seg) => seg.text?.trim() && seg.end > seg.start);
  if (segments.length > 0) {
    return segments.map((seg, i) => ({
      id: `caption-${stamp}-${i}`,
      text: seg.text.trim(),
      startTime: Math.max(0, seg.start),
      endTime: Math.min(videoDuration || seg.end, seg.end),
    }));
  }
  const words = (data.caption || "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const total = Math.max(videoDuration, 1);
  const perWord = total / words.length;
  const lines: TimedLine[] = [];
  let t = 0;
  for (let i = 0; i < words.length; i += 6) {
    const chunk = words.slice(i, i + 6);
    const length = chunk.length * perWord;
    lines.push({ id: `caption-${stamp}-${lines.length}`, text: chunk.join(" "), startTime: t, endTime: Math.min(total, t + length) });
    t += length;
  }
  return lines;
}

/** Where a new typed caption goes: right after the last one, 2 s long, inside the video. */
export function nextCaptionSlot(lines: Pick<TimedLine, "endTime">[], videoDuration: number): { startTime: number; endTime: number } {
  const total = Math.max(videoDuration, MIN_CAPTION);
  const lastEnd = lines.reduce((max, l) => Math.max(max, l.endTime), 0);
  const start = lastEnd + MIN_CAPTION > total ? Math.max(0, total - 2) : lastEnd;
  return { startTime: round1(start), endTime: round1(Math.min(total, start + 2)) };
}

/** Moves a caption's start or end by delta seconds, keeping it inside the video and at least MIN_CAPTION long. */
export function nudgeCaption<T extends TimedLine>(c: T, field: "startTime" | "endTime", delta: number, videoDuration: number): T {
  if (field === "startTime") {
    const start = Math.max(0, Math.min(c.startTime + delta, c.endTime - MIN_CAPTION));
    return { ...c, startTime: round1(start) };
  }
  const end = Math.min(Math.max(videoDuration, c.endTime), Math.max(c.endTime + delta, c.startTime + MIN_CAPTION));
  return { ...c, endTime: round1(end) };
}
