import * as FileSystem from "expo-file-system/legacy";
import { ImageManipulator, SaveFormat, type ImageRef } from "expo-image-manipulator";

/**
 * Pictures uploaded straight to S3 (presigned link) never pass through the server, which converts
 * everything else to WebP, so the app shrinks and converts them itself before asking for the link.
 */

/** Longest side, in pixels, for each kind of picture. */
export const IMAGE_MAX_SIDE = {
  thumbnail: 1280,
  profile: 800,
} as const;

export interface PreparedImage {
  uri: string;
  /** Left out when the original is returned and no fallback type was given (the upload guesses it). */
  mimeType?: string;
}

const COMPRESS = 0.8;

const FORMATS = [
  { format: SaveFormat.WEBP, mimeType: "image/webp", ext: "webp" },
  { format: SaveFormat.JPEG, mimeType: "image/jpeg", ext: "jpg" },
] as const;

/** Makes sure the file name ends in the right extension, since the upload's file name is taken from it. */
async function withExtension(uri: string, ext: string): Promise<string> {
  if (uri.split("?")[0].toLowerCase().endsWith(`.${ext}`)) return uri;
  const to = `${FileSystem.cacheDirectory}upload_${Date.now()}.${ext}`;
  await FileSystem.copyAsync({ from: uri, to });
  return to;
}

/**
 * Resizes so the longest side is at most `maxSide` (never enlarging, keeping the aspect ratio)
 * and saves as WebP at 0.8, or JPEG at 0.8 when WebP fails. Never throws: if both fail, the
 * original picture is returned with `fallbackMimeType`, so the upload goes ahead as before.
 */
export async function prepareImageForUpload(
  uri: string,
  maxSide: number,
  fallbackMimeType?: string
): Promise<PreparedImage> {
  const refs: ImageRef[] = [];
  try {
    const original = await ImageManipulator.manipulate(uri).renderAsync();
    refs.push(original);
    let image = original;
    const { width, height } = original;
    if (Math.max(width, height) > maxSide) {
      const resize = width >= height ? { width: maxSide } : { height: maxSide };
      image = await ImageManipulator.manipulate(original).resize(resize).renderAsync();
      refs.push(image);
    }

    for (const { format, mimeType, ext } of FORMATS) {
      try {
        const saved = await image.saveAsync({ format, compress: COMPRESS });
        return { uri: await withExtension(saved.uri, ext), mimeType };
      } catch (e) {
        // eslint-disable-next-line no-console
        if (__DEV__) console.warn(`[upload] could not save picture as ${ext}`, e);
      }
    }
  } catch (e) {
    // eslint-disable-next-line no-console
    if (__DEV__) console.warn("[upload] could not read picture, uploading it unchanged", e);
  } finally {
    for (const ref of refs) {
      try {
        ref.release();
      } catch {
        // Already freed.
      }
    }
  }
  return { uri, mimeType: fallbackMimeType };
}
