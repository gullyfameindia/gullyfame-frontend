import * as FileSystem from "expo-file-system/legacy";
import { probeMedia, runFFmpeg, toFFmpegPath, videoEncodeArgs } from "./ffmpeg";
import { DEFAULT_MAX_HEIGHT, withBitRate } from "./videoQuality";

/**
 * FFmpeg atempo chain for any speed: each atempo step stays inside 0.5..2,
 * the range every FFmpeg build accepts (3x = 2 then 1.5, 5x = 2, 2 then 1.25).
 */
export function atempoChain(speed: number): string {
  const steps: string[] = [];
  let rest = speed;
  while (rest > 2) {
    steps.push("atempo=2");
    rest /= 2;
  }
  while (rest < 0.5) {
    steps.push("atempo=0.5");
    rest /= 0.5;
  }
  if (Math.abs(rest - 1) > 1e-6 || steps.length === 0) steps.push(`atempo=${Number(rest.toFixed(6))}`);
  return steps.join(",");
}

/**
 * Re-times a recorded clip for the camera's speed setting (0.5x slow motion, 1.5x-5x fast).
 * Video: setpts; audio: atempo (chained above 2x). Returns a new file:// URI.
 */
export async function applyClipSpeed(uri: string, speed: number): Promise<string> {
  if (!speed || speed === 1) return uri;
  const probe = await probeMedia(uri);
  const out = `${FileSystem.cacheDirectory}speed_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.mp4`;
  // 1080p-4K recordings keep a bit rate that suits their size.
  const baseEncode = await videoEncodeArgs();
  const encode = probe.height > DEFAULT_MAX_HEIGHT ? withBitRate(baseEncode, probe.height) : baseEncode;
  const audio = probe.hasAudio
    ? ["-filter:a", atempoChain(speed), "-c:a", "aac", "-b:a", "128k"]
    : ["-an"];
  await runFFmpeg(
    ["-y", "-i", toFFmpegPath(uri), "-filter:v", `setpts=PTS/${speed}`, ...audio, ...encode, toFFmpegPath(out)],
    "clip speed",
    probe.duration ? { durationMs: (probe.duration / speed) * 1000 } : {}
  );
  return out;
}
