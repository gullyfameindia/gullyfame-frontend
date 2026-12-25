// Web version of fitUploadSize.ts (FFmpeg and expo-file-system do not run in a browser).
import { convertVideo } from "@/utils/webConvert.web";

export const UPLOAD_MAX_BYTES = 190 * 1024 * 1024;

const AUDIO_BPS = 128_000;
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

function readSize(uri: string): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => resolve({ width: video.videoWidth, height: video.videoHeight, duration: video.duration });
    video.onerror = () => reject(new Error("unreadable"));
    video.src = uri;
  });
}

/** Returns `uri` when it is already small enough, otherwise a smaller copy that fits `maxBytes`. */
export async function fitUploadSize(uri: string, maxBytes: number = UPLOAD_MAX_BYTES, onProgress?: (fraction: number) => void): Promise<string> {
  const blob = await (await fetch(uri)).blob();
  if (blob.size <= maxBytes) return uri;

  const { width, height, duration } = await readSize(uri);
  const seconds = Number.isFinite(duration) && duration > 0 ? duration : 60;
  let budget = maxBytes;
  for (let attempt = 0; attempt < 3; attempt++) {
    const videoBitrate = Math.max(600_000, Math.min(12_000_000, Math.floor((budget * 8 * 0.85) / seconds) - AUDIO_BPS));
    const long = videoBitrate >= 5_000_000 ? 1920 : videoBitrate >= 2_500_000 ? 1280 : 960;
    const scale = Math.min(1, long / Math.max(width, height));
    const smaller = await convertVideo(blob, { videoBitrate, resize: { width: even(width * scale), height: even(height * scale) } }, onProgress);
    if (smaller.size <= maxBytes) return URL.createObjectURL(smaller);
    budget *= 0.75;
  }
  throw new Error("This video is too long to post. Trim it a little and try again.");
}
