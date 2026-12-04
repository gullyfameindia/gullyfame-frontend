// Checks the FFmpeg command bakeEdits builds for stickers, adjust, captions and mixed audio.
const mockRunFFmpeg = jest.fn(async () => ({ durationMs: 1 }));
jest.mock("expo-file-system/legacy", () => ({
  cacheDirectory: "file:///cache/",
  getInfoAsync: jest.fn(async () => ({ exists: false })),
  downloadAsync: jest.fn(async (_url: string, target: string) => ({ uri: target, status: 200 })),
  makeDirectoryAsync: jest.fn(async () => undefined),
  writeAsStringAsync: jest.fn(async () => undefined),
  deleteAsync: jest.fn(async () => undefined),
  copyAsync: jest.fn(async () => undefined),
}));
jest.mock("expo-asset", () => ({ Asset: { loadAsync: jest.fn(async () => [{ localUri: "file:///font.ttf" }]) } }));
jest.mock("@/modules/video-editor/camera-module/components/preview/textStyles", () => ({
  TEXT_FONTS: [],
  TEXT_PAD_X: 0.2,
  TEXT_PAD_Y: 0.1,
  fontById: () => ({ assFamily: "Rubik", assSizeFactor: 1 }),
  resolveTextColors: () => ({ text: "#FFFFFF", box: null }),
}));
jest.mock("@/modules/video-editor/camera-module/utils/ffmpeg", () => ({
  runFFmpeg: (...a: unknown[]) => (mockRunFFmpeg as any)(...a),
  toFFmpegPath: (u: string) => u.replace(/^file:\/\//, ""),
  videoEncodeArgs: async () => ["-c:v", "libopenh264"],
  mp4AudioArgs: () => ["-c:a", "copy"],
  probeMedia: async (p: string) =>
    /sticker/.test(p)
      ? { width: 200, height: 200, hasAudio: false, audioCodec: null, duration: 0, rotation: 0 }
      : { width: 720, height: 1280, hasAudio: true, audioCodec: "aac", duration: 10, rotation: 0 },
}));

import { bakeEdits } from "@/modules/video-editor/camera-module/utils/bakeEdits";

describe("bakeEdits", () => {
  beforeEach(() => mockRunFFmpeg.mockClear());

  it("overlays stickers, applies adjust and mixes music + voiceover", async () => {
    const result = await bakeEdits({
      mediaType: "video",
      clips: [{ id: "a", uri: "file:///clip.mp4", duration: 10, type: "video", source: "camera" }],
      texts: [],
      filter: null,
      adjust: { brightness: 10, contrast: 20, saturation: 0, exposure: 0, temperature: 0, vignette: 0, sharpen: 0 },
      stickers: [
        { id: "s", type: "sticker", name: "x", imageUrl: "https://cdn/sticker.png", category: "c", x: 0.5, y: 0.5, scale: 1, rotation: 30, size: 0.3, startTime: 0, endTime: null },
      ] as any,
      captions: [
        { id: "c", type: "caption", text: "Hi", startTime: 1, endTime: 3, fontSize: 18, fontFamily: "System", color: "#fff", backgroundColor: "#000", position: "bottom", animation: "none" },
      ] as any,
      audioTracks: [
        { id: "audio-1", title: "Song", artist: "", url: "https://cdn/song.mp3", startTime: 0, duration: 30, volume: 0.8, trimStart: 5, trimEnd: 0, originalDuration: 30 },
        { id: "voice-1", title: "Voice", artist: "", url: "file:///voice.m4a", startTime: 2, duration: 3, volume: 1, trimStart: 0, trimEnd: 0, originalDuration: 3 },
      ],
      frame: { width: 360, height: 640 },
    });

    expect(result.baked).toEqual(expect.arrayContaining(["filter", "text", "stickers", "audio"]));
    const args = (mockRunFFmpeg.mock.calls[0] as any)[0] as string[];
    const graph = args[args.indexOf("-filter_complex") + 1];
    // inputs: clip, sticker, song, voice
    expect(args.filter((a) => a === "-i")).toHaveLength(4);
    expect(graph).toContain("colorchannelmixer=");
    expect(graph).toContain("lutrgb=");
    expect(graph).toContain("subtitles=");
    expect(graph).toMatch(/\[1:v\]format=rgba,scale=\d+:\d+:force_original_aspect_ratio=decrease,rotate=/);
    expect(graph).toMatch(/overlay=x=360\.0-overlay_w\/2:y=640\.0-overlay_h\/2\[vst0\]/);
    expect(graph).toContain("[0:a]volume=1.00[abase]");
    expect(graph).toContain("[2:a]atrim=start=5.000,asetpts=PTS-STARTPTS,aresample=44100,volume=0.80[at0]");
    expect(graph).toContain("adelay=2000|2000[at1]");
    expect(graph).toContain("[abase][at0][at1]amix=inputs=3:duration=longest:normalize=0,atrim=end=10.000[amix]");
    expect(args.slice(args.indexOf("-map", args.indexOf("[vout]")))).toEqual(expect.arrayContaining(["[amix]", "aac"]));
  });

  it("writes doodles and timed captions into the subtitle script", async () => {
    const fs = jest.requireMock("expo-file-system/legacy");
    fs.writeAsStringAsync.mockClear();
    const result = await bakeEdits({
      mediaType: "video",
      clips: [{ id: "a", uri: "file:///clip.mp4", duration: 10, type: "video", source: "camera" }],
      texts: [],
      filter: null,
      captions: [
        { id: "c", type: "caption", text: "Hello", startTime: 1.5, endTime: 3, fontSize: 18, fontFamily: "System", color: "#FFFFFF", backgroundColor: "transparent", position: "top", animation: "none" },
      ] as any,
      doodles: [
        { id: "d", type: "doodle", points: [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 }], color: "#FF0000", width: 0.02, startTime: 0, endTime: 3 },
      ] as any,
      frame: { width: 360, height: 640 },
    });
    expect(result.baked).toEqual(expect.arrayContaining(["text", "doodles"]));
    const ass: string = fs.writeAsStringAsync.mock.calls[0][1];
    expect(ass).toContain("Dialogue: 0,0:00:01.50,0:00:03.00");
    expect(ass).toMatch(/\\p1\\bord7\.2\\1a&HFF&\\3c&H000000FF\\shad0\}m 72 128 l 360 640 72 128\{\\p0\}/);
  });

  it("returns the original file when nothing needs baking", async () => {
    const result = await bakeEdits({
      mediaType: "video",
      clips: [{ id: "a", uri: "file:///clip.mp4", duration: 10, type: "video", source: "camera" }],
      texts: [],
      filter: null,
      frame: { width: 360, height: 640 },
    });
    expect(result.uri).toBe("file:///clip.mp4");
    expect(mockRunFFmpeg).not.toHaveBeenCalled();
  });
});
