/** Cuts, crops, mutes or shrinks a video inside the browser and returns a new MP4. */
export interface ConvertOptions {
  trim?: { start: number; end: number };
  crop?: { left: number; top: number; width: number; height: number };
  mute?: boolean;
  resize?: { width: number; height: number };
  videoBitrate?: number;
  /** Stops the work (the window was closed). */
  signal?: AbortSignal;
}

export async function convertVideo(blob: Blob, options: ConvertOptions, onProgress?: (fraction: number) => void): Promise<Blob> {
  // Loaded only when a video really has to be changed.
  const { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS } = await import("mediabunny");
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const conversion = await Conversion.init({
    input,
    output,
    trim: options.trim,
    // H.264 and AAC play on every phone.
    video: {
      codec: "avc",
      ...(options.crop ? { crop: options.crop } : {}),
      ...(options.resize ? { ...options.resize, fit: "fill" as const } : {}),
      ...(options.videoBitrate ? { bitrate: options.videoBitrate, forceTranscode: true } : {}),
    },
    audio: options.mute ? { discard: true } : { codec: "aac" },
    showWarnings: false,
  });

  // A lost picture or an unasked-for silent video must not be posted.
  const lost = conversion.discardedTracks.filter(({ track, reason }) => reason !== "discarded_by_user" && (track.type === "video" || !options.mute));
  if (!conversion.isValid || lost.length) throw new Error("unsupported_video");

  conversion.onProgress = (p) => onProgress?.(p);
  const stop = () => void conversion.cancel();
  options.signal?.addEventListener("abort", stop);
  try {
    options.signal?.throwIfAborted();
    await conversion.execute();
  } finally {
    options.signal?.removeEventListener("abort", stop);
  }
  if (!target.buffer) throw new Error("empty_output");
  return new Blob([target.buffer], { type: "video/mp4" });
}
