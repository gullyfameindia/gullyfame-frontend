import { validatePickedAsset } from "@/utils/fileValidation";
import { startFlow } from "@/utils/webPostFlow.web";

/** Reads the picked file in the browser; null when the browser can't play it. */
function readVideo(uri: string): Promise<{ width: number; height: number; duration: number } | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const finish = (info: { width: number; height: number; duration: number } | null) => {
      video.removeAttribute("src");
      resolve(info);
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const { videoWidth: width, videoHeight: height, duration } = video;
      finish(width && height && Number.isFinite(duration) && duration > 0 ? { width, height, duration } : null);
    };
    video.onerror = () => finish(null);
    video.src = uri;
  });
}

type PickedVideo = { uri: string; type?: any; mimeType?: string; fileSize?: number; duration?: number | null };

/** Checks a chosen video and opens the editor with it. Returns a message when it can't be used. */
export async function openPostWithVideo(asset: PickedVideo, params: Record<string, string> = {}): Promise<string | null> {
  const invalid = validatePickedAsset(asset, ["video"]);
  if (invalid) return invalid;

  const info = await readVideo(asset.uri);
  if (!info) return "Your browser can't open this video. Please choose an MP4 file.";

  startFlow({ uri: asset.uri, mimeType: asset.mimeType ?? "", ...info }, params);
  return null;
}
