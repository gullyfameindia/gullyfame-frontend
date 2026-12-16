// Web version of videoCover.ts: draws a frame of the picked video into a canvas.
// Returns a data: URL, which uploadService.web.ts can upload directly.
import { captureFrame } from "./videoThumbnailCache.web";

export function getVideoCoverUri(videoUri: string): Promise<string> {
  return captureFrame(videoUri, 0.5);
}
