import * as MediaLibrary from "expo-media-library/legacy";

export type SaveToGalleryResult = "saved" | "denied";

/**
 * Saves a local photo or video file to the phone's gallery, in a "GullyFame" album when the
 * app may read the library. Uses write-only access, so no READ_MEDIA_* permission is needed
 * (same approach as the reel download). Throws when the file can't be saved.
 */
export async function saveToGallery(fileUri: string): Promise<SaveToGalleryResult> {
  const { status } = await MediaLibrary.requestPermissionsAsync(true);
  if (status !== "granted") return "denied";
  const asset = await MediaLibrary.createAssetAsync(fileUri);
  // Album grouping needs read access; without it the file is still in the gallery.
  try {
    const album = await MediaLibrary.getAlbumAsync("GullyFame");
    if (album) await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
    else await MediaLibrary.createAlbumAsync("GullyFame", asset, false);
  } catch {
    // Album grouping is optional.
  }
  return "saved";
}
