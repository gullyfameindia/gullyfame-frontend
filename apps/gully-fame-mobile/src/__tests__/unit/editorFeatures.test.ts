// Editor features brought over from the old standalone video editor:
// clip reordering, one-step undo for slider changes, video sound volume, 3x/5x speed and voice effects.
import reducer, {
  effectiveOriginalVolume,
  moveClip,
  saveUndoPoint,
  setOriginalVolume,
  startSession,
  undo,
  updateClip,
} from "@/store/slices/editorSlice";
import { atempoChain } from "@/modules/video-editor/camera-module/utils/clipSpeed";
import { AUDIO_EFFECTS, audioTrackFilters, audioTrackLength } from "@/modules/video-editor/camera-module/utils/audioEffects";
import type { AudioTrack, Clip } from "@/types/editor.types";

jest.mock("expo-file-system/legacy", () => ({ cacheDirectory: "file:///cache/" }));
jest.mock("@/modules/video-editor/camera-module/utils/ffmpeg", () => ({}));

const clip = (id: string): Clip => ({ id, uri: `file:///${id}.mp4`, duration: 10, type: "video", source: "camera" });
const track = (over: Partial<AudioTrack> = {}): AudioTrack => ({
  id: "voice-1", title: "Voice", artist: "", url: "file:///v.m4a", startTime: 0, duration: 4, volume: 1,
  trimStart: 0, trimEnd: 0, originalDuration: 4, ...over,
});
const session = () => reducer(undefined, startSession({ key: "k", mediaType: "video", clips: [clip("a"), clip("b"), clip("c")] }));

describe("editor slice", () => {
  it("moves a clip earlier or later and can undo it", () => {
    let state = reducer(session(), moveClip({ id: "c", direction: -1 }));
    expect(state.clips.map((c) => c.id)).toEqual(["a", "c", "b"]);
    state = reducer(state, moveClip({ id: "a", direction: -1 })); // already first: no change, no undo entry
    expect(state.clips.map((c) => c.id)).toEqual(["a", "c", "b"]);
    expect(state.undoStack).toHaveLength(1);
    state = reducer(state, undo());
    expect(state.clips.map((c) => c.id)).toEqual(["a", "b", "c"]);
  });

  it("undoes a trim in one step thanks to the undo point", () => {
    let state = reducer(session(), saveUndoPoint());
    state = reducer(state, updateClip({ id: "a", updates: { trimStart: 2, trimEnd: 6 } }));
    expect(state.clips[0]).toMatchObject({ trimStart: 2, trimEnd: 6 });
    state = reducer(state, undo());
    expect(state.clips[0].trimStart).toBeUndefined();
  });

  it("uses the chosen video sound volume, otherwise the automatic one", () => {
    const camSong = [track({ id: "audio-camera-1" })];
    expect(effectiveOriginalVolume(null, [])).toBe(1);
    expect(effectiveOriginalVolume(null, camSong)).toBe(0.35);
    const state = reducer(session(), setOriginalVolume(0.6));
    expect(effectiveOriginalVolume(state.originalVolume, camSong)).toBe(0.6);
    expect(effectiveOriginalVolume(0, camSong)).toBe(0);
  });
});

describe("clip speed", () => {
  it("keeps every atempo step inside 0.5..2", () => {
    expect(atempoChain(2)).toBe("atempo=2");
    expect(atempoChain(0.5)).toBe("atempo=0.5");
    expect(atempoChain(1.5)).toBe("atempo=1.5");
    expect(atempoChain(3)).toBe("atempo=2,atempo=1.5");
    expect(atempoChain(5)).toBe("atempo=2,atempo=2,atempo=1.25");
    expect(atempoChain(0.25)).toBe("atempo=0.5,atempo=0.5");
  });
});

describe("audio effects", () => {
  it("has a filter for every effect except none", () => {
    for (const e of AUDIO_EFFECTS) expect(Boolean(e.filter)).toBe(e.id !== "none");
  });

  it("keeps fades inside the audible part and skips them when unset", () => {
    expect(audioTrackFilters(track(), 4)).toEqual(["volume=1.00"]);
    expect(audioTrackFilters(track({ fadeIn: 5, fadeOut: 1, volume: 0.3 }), 2)).toEqual([
      "volume=0.30",
      "afade=t=in:st=0:d=2.00",
      "afade=t=out:st=1.000:d=1.00",
    ]);
    expect(audioTrackFilters(track({ effect: "radio" }), 4)[0]).toContain("highpass");
  });

  it("measures a track after its own trim", () => {
    expect(audioTrackLength(track({ trimStart: 1 }))).toBe(3);
    expect(audioTrackLength(track({ trimStart: 1, trimEnd: 2 }))).toBe(1);
  });
});

import {
  QUALITY_OPTIONS,
  bitRateFor,
  deviceSupportsQuality,
  exportMaxHeight,
  qualityById,
  withBitRate,
} from "@/modules/video-editor/camera-module/utils/videoQuality";

describe("video quality (HD / Full HD / 2K / 4K)", () => {
  it("exports at the highest quality the clips were recorded at, 720p by default", () => {
    expect(exportMaxHeight([{}, { resolution: null }])).toBe(1280);
    expect(exportMaxHeight([{ resolution: "HD" }])).toBe(1280);
    expect(exportMaxHeight([{ resolution: "FHD" }, { resolution: "4K" }, {}])).toBe(3840);
    expect(qualityById("nonsense").id).toBe("HD");
  });

  it("raises the bit rate with the size and swaps it into the encoder args", () => {
    expect(bitRateFor(1280)).toBe(6_000_000);
    expect(bitRateFor(3840)).toBe(35_000_000);
    expect(withBitRate(["-c:v", "h264_mediacodec", "-b:v", "6M"], 3840)).toEqual(["-c:v", "h264_mediacodec", "-b:v", "35M"]);
    expect(withBitRate(["-c:v", "x"], 1920)).toEqual(["-c:v", "x", "-b:v", "12M"]);
  });

  it("checks the lens's video sizes in either orientation", () => {
    const fourK = QUALITY_OPTIONS.find((q) => q.id === "4K")!;
    expect(deviceSupportsQuality([{ width: 3840, height: 2160 }], fourK)).toBe(true);
    expect(deviceSupportsQuality([{ width: 1920, height: 1080 }], fourK)).toBe(false);
  });
});
