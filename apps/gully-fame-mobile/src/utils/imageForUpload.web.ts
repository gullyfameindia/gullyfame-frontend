/**
 * Web version of imageForUpload.ts: pictures are uploaded unchanged, as before. Browsers differ in
 * whether they can save WebP (Safari's canvas can't), so the resize/convert step runs on phones only.
 */

export const IMAGE_MAX_SIDE = {
  thumbnail: 1280,
  profile: 800,
} as const;

export interface PreparedImage {
  uri: string;
  mimeType?: string;
}

export async function prepareImageForUpload(
  uri: string,
  _maxSide: number,
  fallbackMimeType?: string
): Promise<PreparedImage> {
  return { uri, mimeType: fallbackMimeType };
}
