import * as FileSystem from "expo-file-system/legacy";
import { probeMedia, runFFmpeg, toFFmpegPath, videoEncodeArgs } from "./ffmpeg";

/**
 * Re-times a recorded clip for the camera's speed setting (0.5x slow motion, 1.5x / 2x fast).
 * Video: setpts; audio: atempo (0.5..2 is valid in one pass). Returns a new file:// URI.
 */
export async function applyClipSpeed(uri: string, speed: number): Promise<string> {
  if (!speed || speed === 1) return uri;
  const probe = await probeMedia(uri);
  const out = `${FileSystem.cacheDirectory}speed_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.mp4`;
  const encode = await videoEncodeArgs();
  const audio = probe.hasAudio
    ? ["-filter:a", `atempo=${speed}`, "-c:a", "aac", "-b:a", "128k"]
    : ["-an"];
  await runFFmpeg(
    ["-y", "-i", toFFmpegPath(uri), "-filter:v", `setpts=PTS/${speed}`, ...audio, ...encode, toFFmpegPath(out)],
    "clip speed",
    probe.duration ? { durationMs: (probe.duration / speed) * 1000 } : {}
  );
  return out;
}
