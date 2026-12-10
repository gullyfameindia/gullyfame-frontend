import type { AudioEffectId, AudioTrack } from "@/types/editor.types";

/** Sample rate every track is resampled to before mixing (bakeEdits). */
export const MIX_SAMPLE_RATE = 44100;

/**
 * Pitch shift that keeps the length: play faster/slower (asetrate), go back to the mix rate,
 * then undo the speed change (atempo). factor > 1 = higher voice.
 */
const pitch = (factor: number) =>
  `asetrate=${MIX_SAMPLE_RATE}*${factor},aresample=${MIX_SAMPLE_RATE},atempo=${Number((1 / factor).toFixed(4))}`;

export interface AudioEffect {
  id: AudioEffectId;
  label: string;
  /** MaterialCommunityIcons name. */
  icon: string;
  /** FFmpeg audio filters, for input already at MIX_SAMPLE_RATE ("" = untouched). */
  filter: string;
}

/** Voice effects (from the old editor's Helium / Low / Robot / Toy speaker presets). */
export const AUDIO_EFFECTS: AudioEffect[] = [
  { id: "none", label: "None", icon: "cancel", filter: "" },
  { id: "helium", label: "Helium", icon: "balloon", filter: pitch(1.45) },
  { id: "deep", label: "Deep", icon: "account-voice", filter: pitch(0.75) },
  { id: "robot", label: "Robot", icon: "robot-outline", filter: `${pitch(0.9)},aecho=0.8:0.88:6:0.6` },
  { id: "echo", label: "Echo", icon: "surround-sound", filter: "aecho=0.8:0.85:350|700:0.4|0.25" },
  { id: "radio", label: "Radio", icon: "radio", filter: "highpass=f=400,lowpass=f=3200,volume=1.6" },
];

export const audioEffectById = (id?: AudioEffectId) => AUDIO_EFFECTS.find((e) => e.id === id) ?? AUDIO_EFFECTS[0];

/** Longest fade the editor offers, in seconds. */
export const MAX_FADE = 3;

/** Seconds of the track that are actually used (after its own trim). */
export function audioTrackLength(track: AudioTrack): number {
  const end = track.trimEnd || track.originalDuration || track.duration;
  return Math.max(0, end - (track.trimStart || 0));
}

/**
 * Effect, volume and fades for one track, after it has been trimmed and resampled.
 * `audible` is how long the track is heard inside the video, so the fade-out ends
 * when the video (or the track) ends.
 */
export function audioTrackFilters(track: AudioTrack, audible: number): string[] {
  const filters: string[] = [];
  const effect = audioEffectById(track.effect).filter;
  if (effect) filters.push(effect);
  filters.push(`volume=${(track.volume ?? 1).toFixed(2)}`);
  if (audible > 0) {
    const fadeIn = Math.min(Math.max(0, track.fadeIn ?? 0), audible);
    const fadeOut = Math.min(Math.max(0, track.fadeOut ?? 0), audible);
    if (fadeIn > 0) filters.push(`afade=t=in:st=0:d=${fadeIn.toFixed(2)}`);
    if (fadeOut > 0) filters.push(`afade=t=out:st=${(audible - fadeOut).toFixed(3)}:d=${fadeOut.toFixed(2)}`);
  }
  return filters;
}
