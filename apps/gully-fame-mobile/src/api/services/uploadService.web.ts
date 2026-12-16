import { ApiError } from "../client";
import {
  EXTENSION_MIME,
  fileNameFromUri,
  guessMimeType,
  requestUploadUrl,
  type UploadAssetType,
  type UploadProgress,
} from "./uploadCommon";

/**
 * Web version of uploadService.ts (expo-file-system has no web support).
 *
 * Same flow as on phones: POST /reels/upload-url, then PUT the raw file bytes to the presigned
 * S3 link. In the browser a picked file is a `blob:` (or `data:`) URL, so it is read into a Blob
 * and sent with XMLHttpRequest, which reports upload progress (fetch does not).
 * The S3 bucket's CORS rules must allow PUT from the website's origin.
 */

export {
  guessMimeType,
  fileNameFromUri,
  requestUploadUrl,
  EXTENSION_MIME,
  type UploadAssetType,
  type PresignedUpload,
  type UploadProgress,
} from "./uploadCommon";

/** Matches the part of expo-file-system's UploadTask that callers use (cancelling). */
export interface WebUploadTask {
  cancelAsync: () => Promise<void>;
}

const extensionForMime = (mime: string) =>
  Object.keys(EXTENSION_MIME).find((ext) => EXTENSION_MIME[ext] === mime) || "bin";

async function readBlob(uri: string): Promise<Blob> {
  try {
    const response = await fetch(uri);
    if (!response.ok) throw new Error(String(response.status));
    return await response.blob();
  } catch {
    throw new ApiError("The selected file could not be found.");
  }
}

function putBlob(
  url: string,
  blob: Blob,
  fileType: string,
  onProgress?: (p: UploadProgress) => void,
  onTask?: (task: WebUploadTask) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", fileType);
    xhr.upload.onprogress = (e) => {
      if (!onProgress || !e.lengthComputable || !e.total) return;
      onProgress({ loaded: e.loaded, total: e.total, percentage: Math.round((e.loaded / e.total) * 100) });
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else
        reject(
          new ApiError("Upload failed. Please check your connection and try again.", { status: xhr.status })
        );
    };
    xhr.onerror = () => reject(new ApiError("Upload failed. Please check your connection and try again."));
    xhr.onabort = () => reject(new ApiError("Upload cancelled", { isCancelled: true }));
    onTask?.({
      cancelAsync: async () => {
        xhr.abort();
      },
    });
    xhr.send(blob);
  });
}

/** Uploads a browser file (blob:, data: or http URL) and returns its public URL. */
export async function uploadLocalFile(
  localUri: string,
  options: {
    fileType?: string;
    assetType?: UploadAssetType;
    onProgress?: (p: UploadProgress) => void;
    /** Receives the running task so callers can cancel it. */
    onTask?: (task: WebUploadTask) => void;
  } = {}
): Promise<string> {
  const blob = await readBlob(localUri);
  const fileType = options.fileType || blob.type || guessMimeType(localUri);
  // blob: URLs carry no file name or extension, so build one from the type.
  const fileName = /^(blob:|data:)/i.test(localUri)
    ? `upload_${Date.now()}.${extensionForMime(fileType)}`
    : fileNameFromUri(localUri);

  const presigned = await requestUploadUrl(fileName, fileType, options.assetType, blob.size || undefined);
  await putBlob(presigned.uploadUrl, blob, fileType, options.onProgress, options.onTask);
  return presigned.fileUrl;
}

/** On web, picked files are blob: or data: URLs; phone-style schemes are kept for safety. */
export const isLocalUri = (uri?: string | null): uri is string =>
  !!uri && /^(blob:|data:|file:|content:|ph:|assets-library:)/i.test(uri);
