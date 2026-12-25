import type { FlowEdits, FlowSource } from "./webPostFlow.web";

export interface CropBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2);

/** The part of the picture that is kept, in video pixels; null when nothing is cut off. */
export function cropBox(source: Pick<FlowSource, "width" | "height">, edits: Pick<FlowEdits, "ratio" | "x" | "y">): CropBox | null {
  if (edits.ratio === null) return null;
  const width = even(Math.min(source.width, source.height * edits.ratio));
  const height = even(Math.min(source.height, source.width / edits.ratio));
  // Already that shape (give or take a rounding pixel or two).
  if (source.width - width < 4 && source.height - height < 4) return null;
  return { left: Math.round((source.width - width) * edits.x), top: Math.round((source.height - height) * edits.y), width, height };
}

/** Pictures of a video at the given seconds (JPEG data URLs), at most `maxSide` pixels long. */
export async function grabFrames(uri: string, times: number[], maxSide: number, crop: CropBox | null): Promise<string[]> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  const once = (name: string) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("frame_timeout")), 10_000);
      video.addEventListener(name, () => (clearTimeout(timer), resolve()), { once: true });
      video.addEventListener("error", () => (clearTimeout(timer), reject(new Error("frame_error"))), { once: true });
    });
  try {
    const ready = once("loadeddata");
    video.src = uri;
    await ready;
    const box = crop ?? { left: 0, top: 0, width: video.videoWidth, height: video.videoHeight };
    const scale = Math.min(1, maxSide / Math.max(box.width, box.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(box.width * scale);
    canvas.height = Math.round(box.height * scale);
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("no_canvas");
    const list: string[] = [];
    for (const time of times) {
      if (Math.abs(video.currentTime - time) > 0.001) {
        const moved = once("seeked");
        video.currentTime = time;
        await moved;
      }
      pen.drawImage(video, box.left, box.top, box.width, box.height, 0, 0, canvas.width, canvas.height);
      list.push(canvas.toDataURL("image/jpeg", 0.85));
    }
    return list;
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}
