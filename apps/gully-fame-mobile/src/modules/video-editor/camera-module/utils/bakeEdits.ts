import * as FileSystem from "expo-file-system/legacy";

import type { AudioTrack, CaptionItem, Clip, DoodleItem, EditorAdjust, EditorFilter, StickerItem, TextItem } from "@/types/editor.types";
import { ffmpegAdjustChain, ffmpegFilterChain } from "../components/preview/filterPresets";
import { buildTextAss, ensureFonts, type FrameSize } from "./bakeOverlays";
import { mp4AudioArgs, probeMedia, runFFmpeg, toFFmpegPath, videoEncodeArgs } from "./ffmpeg";
import { MIX_SAMPLE_RATE, audioTrackFilters, audioTrackLength } from "./audioEffects";
import { DEFAULT_MAX_HEIGHT, withBitRate } from "./videoQuality";

/** Default export height (keeps aspect); smaller media is left as is. See videoQuality for 1080p-4K. */
export const MAX_OUTPUT_HEIGHT = DEFAULT_MAX_HEIGHT;

export interface BakeEditsInput {
  mediaType: "photo" | "video";
  clips: Clip[];
  texts: TextItem[];
  filter: EditorFilter | null;
  /** Adjust sliders (brightness, contrast, saturation, exposure). */
  adjust?: EditorAdjust | null;
  /** Timed captions from the editor's Captions tool. */
  captions?: CaptionItem[];
  /** Freehand strokes from the editor's Draw tool. */
  doodles?: DoodleItem[];
  /** Stickers placed on the preview (image overlays). */
  stickers?: StickerItem[];
  /** Music and voiceovers mixed over the clips' own sound (video only). */
  audioTracks?: AudioTrack[];
  /** Volume of the clips' own sound, 0..1 (default 1). */
  originalVolume?: number;
  /** The on-screen media frame the edits were placed in. */
  frame: FrameSize;
  /** Longest side of the export in px (the camera quality; default 1280). Smaller media is not enlarged. */
  maxHeight?: number;
  /** 0..1 while FFmpeg encodes (video only). */
  onProgress?: (fraction: number) => void;
}

export interface BakeEditsResult {
  /** file:// uri of the export (the original file when nothing needed baking). */
  uri: string;
  /** Total video length in seconds (0 for a photo). */
  duration: number;
  /** Which edits are in the file, e.g. ["filter", "text"]. */
  baked: string[];
}

const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);

/** A local file for a sticker image or audio URL (http(s) files are downloaded to the cache once). */
const localCache = new Map<string, string>();
async function toLocalFile(uri: string, ext: string): Promise<string> {
  if (!/^https?:\/\//i.test(uri)) return uri;
  const cached = localCache.get(uri);
  if (cached && (await FileSystem.getInfoAsync(cached)).exists) return cached;
  const target = `${FileSystem.cacheDirectory}bake_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
  const { uri: local, status } = await FileSystem.downloadAsync(uri, target);
  if (status < 200 || status >= 300) throw new Error(`Download failed (${status})`);
  localCache.set(uri, local);
  return local;
}

const extOf = (uri: string, fallback: string) => {
  const m = uri.split("?")[0].match(/\.([a-z0-9]{2,4})$/i);
  return m ? `.${m[1].toLowerCase()}` : fallback;
};

/**
 * Bakes every preview edit in ONE FFmpeg command: trims, joining clips, scaling to
 * MAX_OUTPUT_HEIGHT, the colour filter and the texts. A photo comes out as a JPEG,
 * a video as H.264 (audio copied when it is untouched).
 */
export async function bakeEdits({
  mediaType,
  clips,
  texts,
  filter,
  adjust,
  stickers = [],
  captions = [],
  doodles = [],
  audioTracks = [],
  originalVolume = 1,
  frame,
  maxHeight = MAX_OUTPUT_HEIGHT,
  onProgress,
}: BakeEditsInput): Promise<BakeEditsResult> {
  if (clips.length === 0) throw new Error("Nothing to export");
  const isPhoto = mediaType === "photo";
  const used = isPhoto ? clips.slice(0, 1) : clips;
  const probes = await Promise.all(used.map((clip) => probeMedia(clip.uri)));

  const segments = used.map((clip, i) => {
    const full = clip.duration || probes[i].duration;
    const start = clip.trimStart ?? 0;
    const end = Math.min(clip.trimEnd ?? full, full || Infinity);
    return { start, length: Math.max(0, end - start), trimmed: start > 0 || end < full };
  });
  const duration = isPhoto ? 0 : segments.reduce((sum, seg) => sum + seg.length, 0);

  const filterChain = [ffmpegFilterChain(filter), ffmpegAdjustChain(adjust)].filter(Boolean).join(",");

  // Sticker images and audio tracks as local files; one that can't be read is left out
  // instead of failing the whole export.
  const stickerFiles: { sticker: StickerItem; path: string }[] = [];
  for (const sticker of stickers) {
    try {
      const path = await toLocalFile(sticker.imageUrl, extOf(sticker.imageUrl, ".png"));
      await probeMedia(path);
      stickerFiles.push({ sticker, path });
    } catch {
      // Unreadable sticker image: skip it.
    }
  }
  const audioFiles: { track: AudioTrack; path: string }[] = [];
  if (!isPhoto) {
    for (const track of audioTracks) {
      if (!track.url) continue;
      try {
        audioFiles.push({ track, path: await toLocalFile(track.url, extOf(track.url, ".mp3")) });
      } catch {
        // Unreachable music/voice file: skip it.
      }
    }
  }

  // The clips' own sound only needs re-mixing when its volume changed and there is sound.
  const originalSoundChanged = !isPhoto && Math.abs(originalVolume - 1) > 0.005 && probes.some((p) => p.hasAudio);
  const baked = [
    ...(filterChain ? ["filter"] : []),
    ...(texts.length || captions.length ? ["text"] : []),
    ...(doodles.length ? ["doodles"] : []),
    ...(stickerFiles.length ? ["stickers"] : []),
    ...(audioFiles.length || originalSoundChanged ? ["audio"] : []),
  ];
  const needsConcat = used.length > 1;

  // Nothing to change: hand over the original file, no re-encode at all.
  if (!filterChain && texts.length === 0 && captions.length === 0 && doodles.length === 0 && !stickerFiles.length && !audioFiles.length && !originalSoundChanged && !needsConcat && !segments[0].trimmed) {
    return { uri: used[0].uri, duration, baked };
  }

  const source = probes[0];
  const outH = source.height > maxHeight ? even(maxHeight) : even(source.height);
  const outW = even((source.width * outH) / source.height);
  // Same cover crop as the preview, so every clip lands on the first clip's size.
  const fit = `scale=${outW}:${outH}:force_original_aspect_ratio=increase,crop=${outW}:${outH},setsar=1`;

  const stamp = Date.now();
  const post: string[] = [];
  if (filterChain) post.push(filterChain);
  let assPath: string | null = null;
  if (texts.length || captions.length || doodles.length) {
    const { dir: fontsDir, fonts } = await ensureFonts(texts);
    assPath = `${FileSystem.cacheDirectory}texts_${stamp}.ass`;
    await FileSystem.writeAsStringAsync(assPath, buildTextAss(texts, frame, { width: outW, height: outH }, captions, doodles, fonts));
    post.push(`subtitles=filename=${toFFmpegPath(assPath)}:fontsdir=${fontsDir}`);
  }

  const args: string[] = [];
  used.forEach((clip, i) => {
    const seg = segments[i];
    if (!isPhoto && clip.type === "photo") {
      // A still inside a video: loop the frame for the clip's duration.
      args.push("-loop", "1", "-framerate", "30", "-t", seg.length.toFixed(3));
    } else if (!isPhoto) {
      if (seg.start > 0) args.push("-ss", seg.start.toFixed(3));
      if (seg.trimmed) args.push("-t", seg.length.toFixed(3));
    }
    args.push("-i", toFFmpegPath(clip.uri));
  });

  const graph: string[] = [];
  const anyAudio = probes.some((p) => p.hasAudio);
  if (needsConcat) {
    // Clips without a sound track get silence so the joined audio stays in sync.
    let nextInput = used.length;
    const audioIn = used.map((_, i) => {
      if (!anyAudio) return "";
      if (probes[i].hasAudio) return `[${i}:a]`;
      args.push("-f", "lavfi", "-t", segments[i].length.toFixed(3), "-i", "anullsrc=r=44100:cl=stereo");
      return `[${nextInput++}:a]`;
    });
    used.forEach((_, i) => graph.push(`[${i}:v]${fit}[v${i}]`));
    graph.push(
      `${used.map((_, i) => `[v${i}]${audioIn[i]}`).join("")}concat=n=${used.length}:v=1:a=${anyAudio ? 1 : 0}[vc]${anyAudio ? "[aout]" : ""}`
    );
    graph.push(`[vc]${post.join(",") || "null"}[vbase]`);
  } else {
    graph.push(`[0:v]${[fit, ...post].join(",")}[vbase]`);
  }

  // Stickers: same cover mapping as the texts (frame point -> media pixel), centred on x/y,
  // sized size*frameWidth*scale, rotated clockwise, shown from startTime to endTime.
  let videoLabel = "[vbase]";
  if (stickerFiles.length) {
    const s = Math.max(frame.width / outW, frame.height / outH);
    const offX = (frame.width - outW * s) / 2;
    const offY = (frame.height - outH * s) / 2;
    stickerFiles.forEach(({ sticker, path }, k) => {
      const input = args.filter((a) => a === "-i").length;
      args.push("-i", toFFmpegPath(path));
      const boxW = even(Math.max(2, (sticker.size * frame.width * (sticker.scale || 1)) / s));
      const boxH = sticker.boxHeight ? even(Math.max(2, (sticker.boxHeight * frame.height * (sticker.scale || 1)) / s)) : boxW;
      const fit = sticker.fill ? "" : ":force_original_aspect_ratio=decrease";
      const cx = (sticker.x * frame.width - offX) / s;
      const cy = (sticker.y * frame.height - offY) / s;
      const angle = ((sticker.rotation || 0) * Math.PI) / 180;
      const rotate = Math.abs(angle) > 1e-3
        ? `,rotate=${angle.toFixed(4)}:c=none:ow=rotw(${angle.toFixed(4)}):oh=roth(${angle.toFixed(4)})`
        : "";
      graph.push(`[${input}:v]format=rgba,scale=${boxW}:${boxH}${fit}${rotate}[st${k}]`);
      const start = sticker.startTime || 0;
      const end = sticker.endTime ?? null;
      const enable = !isPhoto && (start > 0 || end !== null)
        ? `:enable='between(t,${start.toFixed(3)},${(end ?? duration + 1).toFixed(3)})'`
        : "";
      const next = `[vst${k}]`;
      graph.push(`${videoLabel}[st${k}]overlay=x=${cx.toFixed(1)}-overlay_w/2:y=${cy.toFixed(1)}-overlay_h/2${enable}${next}`);
      videoLabel = next;
    });
  }
  graph.push(`${videoLabel}null[vout]`);

  // Audio: the clips' own sound plus music/voiceovers, each trimmed, given its effect, volume
  // and fades, delayed to its start and mixed.
  let audioOut: string | null = null;
  if (!isPhoto && (audioFiles.length || originalSoundChanged)) {
    const mixIn: string[] = [];
    const baseAudio = needsConcat ? (anyAudio ? "[aout]" : null) : probes[0].hasAudio ? "[0:a]" : null;
    if (baseAudio) {
      graph.push(`${baseAudio}volume=${originalVolume.toFixed(2)}[abase]`);
      mixIn.push("[abase]");
    }
    audioFiles.forEach(({ track, path }, k) => {
      const input = args.filter((a) => a === "-i").length;
      args.push("-i", toFFmpegPath(path));
      const from = Math.max(0, track.trimStart || 0);
      const to = track.trimEnd && track.trimEnd > from ? `:end=${track.trimEnd.toFixed(3)}` : "";
      const start = Math.max(0, track.startTime || 0);
      const delayMs = Math.round(start * 1000);
      // How long the track is heard: until it runs out or the video ends.
      const length = audioTrackLength(track);
      const audible = Math.max(0, length > 0 ? Math.min(length, duration - start) : duration - start);
      const chain = [
        `atrim=start=${from.toFixed(3)}${to}`,
        "asetpts=PTS-STARTPTS",
        `aresample=${MIX_SAMPLE_RATE}`,
        ...audioTrackFilters(track, audible),
        ...(delayMs ? [`adelay=${delayMs}|${delayMs}`] : []),
      ];
      graph.push(`[${input}:a]${chain.join(",")}[at${k}]`);
      mixIn.push(`[at${k}]`);
    });
    graph.push(
      `${mixIn.join("")}amix=inputs=${mixIn.length}:duration=longest:normalize=0,atrim=end=${duration.toFixed(3)}[amix]`
    );
    audioOut = "[amix]";
  }

  args.push("-filter_complex", graph.join(";"), "-map", "[vout]");

  const output = toFFmpegPath(`${FileSystem.cacheDirectory}export_${stamp}.${isPhoto ? "jpg" : "mp4"}`);
  try {
    if (isPhoto) {
      args.push("-frames:v", "1", "-update", "1", "-q:v", "2", "-y", output);
      await runFFmpeg(args, "bake photo");
    } else {
      if (audioOut) args.push("-map", audioOut, "-c:a", "aac", "-b:a", "128k");
      else if (needsConcat && anyAudio) args.push("-map", "[aout]", "-c:a", "aac", "-b:a", "128k");
      else args.push("-map", "0:a?", ...mp4AudioArgs(probes[0].audioCodec));
      // Above 720p the bit rate grows with the size, so 1080p-4K exports stay sharp.
      const encode = await videoEncodeArgs();
      args.push(...(outH > MAX_OUTPUT_HEIGHT ? withBitRate(encode, outH) : encode), "-y", output);
      await runFFmpeg(args, "bake video", { durationMs: duration * 1000, onProgress });
    }
  } finally {
    if (assPath) await FileSystem.deleteAsync(assPath, { idempotent: true });
  }
  return { uri: `file://${output}`, duration, baked };
}
