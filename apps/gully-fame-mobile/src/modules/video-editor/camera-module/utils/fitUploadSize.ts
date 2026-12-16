import * as FileSystem from "expo-file-system/legacy";
import { probeMedia, runFFmpeg, toFFmpegPath, videoEncodeArgs } from "./ffmpeg";

/**
 * The server refuses reel files over REEL_MAX_MB (200 MB by default). A 4K export runs at
 * 35 Mbit/s, so anything over about 45 seconds would be refused after a long upload.
 * Uploads are kept under this size; a bigger file is re-encoded to fit first.
 */
export const UPLOAD_MAX_BYTES = 190 * 1024 * 1024;

const AUDIO_BPS = 128_000;
/** Share of the size budget the encoder may use: bit rates are targets, not hard caps. */
const SAFETY = 0.85;

export async function fileSizeOf(uri: string): Promise<number> {
  const info = await FileSystem.getInfoAsync(uri);
  return info.exists && "size" in info && typeof info.size === "number" ? info.size : 0;
}

/** Largest long side worth keeping at a given video bit rate. */
function longSideFor(videoBps: number): number {
  if (videoBps >= 10_000_000) return 2560;
  if (videoBps >= 5_000_000) return 1920;
  if (videoBps >= 2_500_000) return 1280;
  return 960;
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/**
 * Returns `uri` when it is already small enough, otherwise a smaller copy (lower bit rate and,
 * when needed, a smaller size) that fits `maxBytes`. `onProgress` gets 0..1 while re-encoding.
 */
export async function fitUploadSize(
  uri: string,
  maxBytes: number = UPLOAD_MAX_BYTES,
  onProgress?: (fraction: number) => void
): Promise<string> {
  const size = await fileSizeOf(uri);
  if (size > 0 && size <= maxBytes) return uri;

  const probe = await probeMedia(uri);
  let budget = maxBytes;
  for (let attempt = 0; attempt < 3; attempt++) {
    const duration = probe.duration > 0 ? probe.duration : 60;
    const videoBps = Math.max(600_000, Math.min(12_000_000, Math.floor((budget * 8 * SAFETY) / duration) - AUDIO_BPS));
    const long = Math.max(probe.width, probe.height);
    const targetLong = Math.min(long, longSideFor(videoBps));
    const scale =
      targetLong < long
        ? probe.height >= probe.width
          ? `scale=${even((probe.width * targetLong) / probe.height)}:${even(targetLong)}`
          : `scale=${even(targetLong)}:${even((probe.height * targetLong) / probe.width)}`
        : null;

    const encode = [...(await videoEncodeArgs())];
    const rateAt = encode.indexOf("-b:v");
    if (rateAt >= 0) encode[rateAt + 1] = String(videoBps);
    else encode.push("-b:v", String(videoBps));

    const out = `${FileSystem.cacheDirectory}upload_fit_${Date.now()}.mp4`;
    await runFFmpeg(
      [
        "-i", toFFmpegPath(uri),
        ...(scale ? ["-vf", scale] : []),
        ...encode,
        ...(probe.hasAudio ? ["-c:a", "aac", "-b:a", "128k"] : ["-an"]),
        "-movflags", "+faststart",
        "-y", toFFmpegPath(out),
      ],
      "fit-upload-size",
      { durationMs: duration * 1000, onProgress }
    );
    const outSize = await fileSizeOf(out);
    if (outSize > 0 && outSize <= maxBytes) return out;
    await FileSystem.deleteAsync(out, { idempotent: true });
    budget *= 0.75;
  }
  throw new Error("This video is too long to post. Trim it a little and try again.");
}
