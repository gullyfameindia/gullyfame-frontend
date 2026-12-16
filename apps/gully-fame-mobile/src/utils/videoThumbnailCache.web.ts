// Web version of videoThumbnailCache.ts (expo-video-thumbnails has no web support).
// Draws one frame of the video into a canvas. This needs the video host (S3/CDN) to send CORS
// headers; without them the canvas is "tainted", no frame can be read, and null is returned,
// so the tile simply shows no poster. Kept in memory only (data URLs are too big for localStorage).

const memory = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const failedThisSession = new Set<string>();
const queue: (() => void)[] = [];
let running = 0;
const MAX_CONCURRENT = 3;
const TIMEOUT_MS = 12000;
const MAX_WIDTH = 360;

function runNext() {
  if (running >= MAX_CONCURRENT) return;
  const job = queue.shift();
  if (job) {
    running += 1;
    job();
  }
}

/** Seeks to ~0.5 s and returns that frame as a JPEG data URL. */
export function captureFrame(videoUrl: string, timeSec = 0.5): Promise<string> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    let timer: ReturnType<typeof setTimeout>;
    const done = (fn: () => void) => {
      clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      fn();
    };
    timer = setTimeout(() => done(() => reject(new Error("timeout"))), TIMEOUT_MS);
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onerror = () => done(() => reject(new Error("load failed")));
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(timeSec, Math.max(0, (video.duration || 1) - 0.1));
    };
    video.onseeked = () => {
      try {
        const scale = Math.min(1, MAX_WIDTH / (video.videoWidth || MAX_WIDTH));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round((video.videoWidth || MAX_WIDTH) * scale);
        canvas.height = Math.round((video.videoHeight || MAX_WIDTH) * scale);
        canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
        const uri = canvas.toDataURL("image/jpeg", 0.6);
        done(() => resolve(uri));
      } catch (e) {
        done(() => reject(e)); // Tainted canvas (no CORS headers).
      }
    };
    video.src = videoUrl;
  });
}

export function getCachedThumbnail(videoUrl: string): string | null {
  return memory.get(videoUrl) ?? null;
}

export function getVideoThumbnail(videoUrl: string): Promise<string | null> {
  const known = memory.get(videoUrl);
  if (known) return Promise.resolve(known);
  if (failedThisSession.has(videoUrl)) return Promise.resolve(null);
  const pending = inflight.get(videoUrl);
  if (pending) return pending;

  const promise = new Promise<string | null>((resolve) => {
    queue.push(async () => {
      try {
        const uri = await captureFrame(videoUrl);
        memory.set(videoUrl, uri);
        resolve(uri);
      } catch {
        failedThisSession.add(videoUrl);
        resolve(null);
      } finally {
        running -= 1;
        inflight.delete(videoUrl);
        runNext();
      }
    });
    runNext();
  });

  inflight.set(videoUrl, promise);
  return promise;
}
