import { loadImage, type Image as NitroImage } from "react-native-nitro-image";
import * as FileSystem from "expo-file-system/legacy";
import type { CameraRef } from "react-native-vision-camera";

import { FULL_FRAME, type Lens } from "./lenses";

// NitroImage can only load local files here (no web loader installed), so the lens
// overlay (an admin-uploaded https URL) is downloaded to the cache first.
async function loadLensImage(url: string): Promise<NitroImage> {
  const target = `${FileSystem.cacheDirectory}lens-${encodeURIComponent(url).slice(-80)}`;
  const info = await FileSystem.getInfoAsync(target);
  if (!info.exists) {
    const res = await FileSystem.downloadAsync(url, target);
    if (res.status < 200 || res.status >= 300) {
      await FileSystem.deleteAsync(target, { idempotent: true });
      throw new Error("Lens image could not be downloaded");
    }
  }
  return await loadImage({ filePath: target.replace("file://", "") });
}

/**
 * Captures the current preview frame and burns the lens overlay into it,
 * using the same placement LensOverlay uses on screen.
 * Uses the preview snapshot so the camera's outputs/binding stay untouched.
 */
export async function capturePhotoWithLens(camera: CameraRef, lens: Lens | null): Promise<string> {
  let photo: NitroImage = await camera.takeSnapshot();

  if (lens) {
    const overlay = await loadLensImage(lens.overlayUrl);
    const rect = lens.overlayRect ?? FULL_FRAME;
    let x = rect.x * photo.width;
    let y = rect.y * photo.height;
    let w = rect.width * photo.width;
    let h = rect.height * photo.height;

    // Stickers use contentFit="contain" on screen; full frames use "fill".
    if (lens.overlayRect) {
      const aspect = overlay.width / overlay.height;
      if (w / h > aspect) {
        const fitted = h * aspect;
        x += (w - fitted) / 2;
        w = fitted;
      } else {
        const fitted = w / aspect;
        y += (h - fitted) / 2;
        h = fitted;
      }
    }
    photo = await photo.renderIntoAsync(overlay, x, y, w, h);
  }

  const path = await photo.saveToTemporaryFileAsync("jpg", 92);
  return path.startsWith("file://") ? path : `file://${path}`;
}
