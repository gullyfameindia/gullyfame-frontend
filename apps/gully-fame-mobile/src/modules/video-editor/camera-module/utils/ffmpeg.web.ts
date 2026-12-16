// Web version of ffmpeg.ts: ffmpeg-kit-react-native has no web support, and the video editor is
// not offered on web (version 1). Same exports as ffmpeg.ts so any import still resolves; every
// operation fails with a clear "not supported" error instead of crashing the page.

export class FFmpegError extends Error {
  readonly logs: string;
  readonly returnCode: number | null;

  constructor(message: string, logs: string, returnCode: number | null) {
    super(message);
    this.name = "FFmpegError";
    this.logs = logs;
    this.returnCode = returnCode;
  }
}

export interface FFmpegRun {
  durationMs: number;
}

export interface RunFFmpegOptions {
  durationMs?: number;
  onProgress?: (fraction: number) => void;
}

export interface MediaProbe {
  width: number;
  height: number;
  hasAudio: boolean;
  audioCodec: string | null;
  duration: number;
  rotation: number;
}

const NOT_SUPPORTED = "Video editing is not supported on the web version. Please use the Gully Fame app.";

const notSupported = (): never => {
  throw new FFmpegError(NOT_SUPPORTED, "", null);
};

export const H264_ENCODE_ARGS = ["-c:v", "libopenh264", "-b:v", "8M", "-pix_fmt", "yuv420p"];
export const H264_ENCODE = H264_ENCODE_ARGS.join(" ");

export const toFFmpegPath = (uri: string) => uri.replace(/^file:\/\//, "");

export async function runFFmpeg(
  _args: string[] | string,
  _label = "ffmpeg",
  _options: RunFFmpegOptions = {}
): Promise<FFmpegRun> {
  return notSupported();
}

export async function videoEncodeArgs(): Promise<string[]> {
  return H264_ENCODE_ARGS;
}

const MP4_AUDIO_CODECS = new Set(["aac", "mp3", "alac", "opus", "ac3", "eac3"]);

export function mp4AudioArgs(audioCodec: string | null): string[] {
  return !audioCodec || MP4_AUDIO_CODECS.has(audioCodec) ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "128k"];
}

export async function probeMediaSize(_path: string): Promise<{ width: number; height: number }> {
  return notSupported();
}

export async function probeMedia(_path: string): Promise<MediaProbe> {
  return notSupported();
}
