/**
 * Video quality the user picks on the camera (resolution + frame rate). The camera records at
 * this size and the export keeps it, instead of always shrinking to 720p.
 */

export type QualityId = "HD" | "FHD" | "2K" | "4K";
export type FrameRate = 24 | 30 | 60;

export interface QualityOption {
  id: QualityId;
  label: string;
  /** Recording target for the camera (portrait, width x height). */
  record: { width: number; height: number };
  /** Longest side of the exported video, in pixels. */
  maxHeight: number;
  /** Export video bit rate, in bits per second. */
  bitRate: number;
}

/**
 * HD keeps today's behaviour: record at 1080p (sharper source), export at 720p.
 * The others export at the size they record.
 */
export const QUALITY_OPTIONS: QualityOption[] = [
  { id: "HD", label: "HD 720p", record: { width: 1080, height: 1920 }, maxHeight: 1280, bitRate: 6_000_000 },
  { id: "FHD", label: "Full HD 1080p", record: { width: 1080, height: 1920 }, maxHeight: 1920, bitRate: 12_000_000 },
  { id: "2K", label: "2K 1440p", record: { width: 1440, height: 2560 }, maxHeight: 2560, bitRate: 20_000_000 },
  { id: "4K", label: "4K 2160p", record: { width: 2160, height: 3840 }, maxHeight: 3840, bitRate: 35_000_000 },
];

export const FRAME_RATES: FrameRate[] = [24, 30, 60];

export const DEFAULT_QUALITY: { resolution: QualityId; frameRate: FrameRate } = { resolution: "HD", frameRate: 30 };

/** Export size when the user picks nothing (gallery clips, older drafts). */
export const DEFAULT_MAX_HEIGHT = 1280;
/** Largest size the export falls back to when the phone can't encode the chosen one. */
export const FALLBACK_MAX_HEIGHT = 1920;

export const qualityById = (id?: string | null) => QUALITY_OPTIONS.find((q) => q.id === id) ?? QUALITY_OPTIONS[0];

/** Export size for a set of clips: the highest quality any of them was recorded at. */
export function exportMaxHeight(clips: { resolution?: string | null }[]): number {
  return clips.reduce((max, c) => (c.resolution ? Math.max(max, qualityById(c.resolution).maxHeight) : max), DEFAULT_MAX_HEIGHT);
}

/** Bit rate for an export whose longest side is `height` px: the smallest option that covers it. */
export function bitRateFor(height: number): number {
  const option = QUALITY_OPTIONS.find((q) => height <= q.maxHeight) ?? QUALITY_OPTIONS[QUALITY_OPTIONS.length - 1];
  return option.bitRate;
}

/** FFmpeg encoder args with the bit rate swapped for one that suits `height`. */
export function withBitRate(encodeArgs: string[], height: number): string[] {
  const i = encodeArgs.indexOf("-b:v");
  const rate = `${Math.round(bitRateFor(height) / 1_000_000)}M`;
  if (i < 0) return [...encodeArgs, "-b:v", rate];
  const next = [...encodeArgs];
  next[i + 1] = rate;
  return next;
}

/**
 * Whether the lens can record this quality: one of its video sizes covers the target
 * (either orientation; sensors report landscape sizes).
 */
export function deviceSupportsQuality(sizes: { width: number; height: number }[], option: QualityOption): boolean {
  const long = Math.max(option.record.width, option.record.height);
  const short = Math.min(option.record.width, option.record.height);
  return sizes.some((s) => Math.max(s.width, s.height) >= long * 0.98 && Math.min(s.width, s.height) >= short * 0.98);
}
