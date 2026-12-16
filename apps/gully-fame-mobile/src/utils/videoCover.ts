// Cover image (one frame) for a video being posted. Android and iOS use expo-video-thumbnails;
// the web build uses videoCover.web.ts.
import * as VideoThumbnails from "expo-video-thumbnails";

export async function getVideoCoverUri(videoUri: string): Promise<string> {
  return (await VideoThumbnails.getThumbnailAsync(videoUri, { time: 500, quality: 0.7 })).uri;
}
