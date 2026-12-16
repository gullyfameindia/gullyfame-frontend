import * as FileSystem from "expo-file-system/legacy";
import { FileSystemUploadType } from "expo-file-system/legacy";
import { ApiError } from "../client";
import {
  type PresignedUpload,
  EXTENSION_MIME,
  fileNameFromUri,
  guessMimeType,
  requestUploadUrl,
  type UploadAssetType,
  type UploadProgress,
} from "./uploadCommon";

/**
 * Direct-to-S3 uploads.
 *
 * POST /reels/upload-url { fileName, fileType, assetType, fileSize } -> { uploadUrl, fileUrl, key }
 * then PUT the raw file bytes to `uploadUrl` with the same Content-Type.
 * The backend only accepts assetType "reels" or "voiceovers" (anything else
 * lands in "reels"). The file is streamed from disk, so large videos never
 * load into JS memory.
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

/**
 * Upload links are valid for 15 minutes and the server allows a limited number per hour, so a
 * retry of the same file reuses its link while it is still fresh instead of asking again.
 */
const LINK_REUSE_MS = 12 * 60 * 1000;
const linkCache = new Map<string, { presigned: PresignedUpload; at: number }>();

/**
 * S3 error codes that mean the upload link itself is wrong (signed by the server with a bad
 * checksum, bad keys or a missing permission). Retrying with another link from the same server
 * gives the same answer, so these are reported instead of being retried as connection trouble.
 */
const STORAGE_SETUP_CODES = new Set([
  "BadDigest",
  "InvalidDigest",
  "XAmzContentChecksumMismatch",
  "InvalidAccessKeyId",
  "AccessDenied",
  "NoSuchBucket",
  "AuthorizationHeaderMalformed",
  "InvalidRequest",
]);

/** Writes a `data:` URI to a cache file so it can be streamed like any other file. */
async function materializeDataUri(dataUri: string): Promise<{ uri: string; mime: string }> {
  const match = /^data:([^;]+);base64,(.*)$/s.exec(dataUri);
  if (!match) throw new ApiError("Unsupported image format.");
  const [, mime, base64] = match;
  const ext = Object.keys(EXTENSION_MIME).find((k) => EXTENSION_MIME[k] === mime) || "bin";
  const uri = `${FileSystem.cacheDirectory}upload_${Date.now()}.${ext}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  return { uri, mime };
}

/**
 * Uploads a local file (file://, content:// or data:) and returns its public URL.
 */
export async function uploadLocalFile(
  localUri: string,
  options: {
    fileType?: string;
    assetType?: UploadAssetType;
    onProgress?: (p: UploadProgress) => void;
    /** Receives the running task so callers can cancel it. */
    onTask?: (task: FileSystem.UploadTask) => void;
  } = {}
): Promise<string> {
  let uri = localUri;
  let fileType = options.fileType;

  if (uri.startsWith("data:")) {
    const written = await materializeDataUri(uri);
    uri = written.uri;
    fileType = fileType || written.mime;
  }

  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) throw new ApiError("The selected file could not be found.");

  fileType = fileType || guessMimeType(uri);
  const size = "size" in info ? info.size : undefined;
  const cacheKey = `${uri}|${fileType}|${size ?? ""}|${options.assetType ?? "reels"}`;
  const cached = linkCache.get(cacheKey);
  const presigned =
    cached && Date.now() - cached.at < LINK_REUSE_MS
      ? cached.presigned
      : await requestUploadUrl(fileNameFromUri(uri), fileType, options.assetType, size);
  if (presigned !== cached?.presigned) linkCache.set(cacheKey, { presigned, at: Date.now() });

  const task = FileSystem.createUploadTask(
    presigned.uploadUrl,
    uri,
    {
      httpMethod: "PUT",
      uploadType: FileSystemUploadType.BINARY_CONTENT,
      headers: { "Content-Type": fileType },
    },
    ({ totalBytesSent, totalBytesExpectedToSend }) => {
      if (!options.onProgress || !totalBytesExpectedToSend) return;
      options.onProgress({
        loaded: totalBytesSent,
        total: totalBytesExpectedToSend,
        percentage: Math.round((totalBytesSent / totalBytesExpectedToSend) * 100),
      });
    }
  );

  options.onTask?.(task);
  let result: Awaited<ReturnType<typeof task.uploadAsync>>;
  try {
    result = await task.uploadAsync();
  } catch (e) {
    // The connection dropped mid-upload (or the OS stopped the transfer).
    throw new ApiError("The upload was interrupted. Check your connection.", {
      key: "storage_upload_failed",
      isNetworkError: true,
      data: { cause: (e as Error)?.message },
    });
  }
  if (!result) throw new ApiError("Upload cancelled", { isCancelled: true });
  if (result.status < 200 || result.status >= 300) {
    // A refused link (expired, clock skew) is never reused.
    if (result.status === 400 || result.status === 403) linkCache.delete(cacheKey);
    const body = String(result.body ?? "");
    const s3Code = /<Code>([^<]+)<\/Code>/.exec(body)?.[1] ?? null;
    // eslint-disable-next-line no-console
    if (__DEV__) console.warn(`[upload] storage refused the file: HTTP ${result.status} ${s3Code ?? ""}`);
    // A link the server signed wrongly is refused every time, whatever the connection.
    if (s3Code && STORAGE_SETUP_CODES.has(s3Code)) {
      throw new ApiError(
        "The server isn't accepting video uploads right now (upload link problem). Your post is kept: tap Retry once it's fixed.",
        { status: result.status, key: "storage_setup_error", data: { s3Code, body: body.slice(0, 300) } }
      );
    }
    // Storage refused the file (expired link, clock skew, timeout, server error...). A fresh
    // upload link usually fixes it, so callers treat this as worth retrying.
    throw new ApiError("Upload failed. Please check your connection and try again.", {
      status: result.status,
      key: "storage_upload_failed",
      data: { s3Code, body: body.slice(0, 300) },
    });
  }
  linkCache.delete(cacheKey);
  return presigned.fileUrl;
}

export const isLocalUri = (uri?: string | null): uri is string =>
  !!uri && /^(file:|content:|data:|ph:|assets-library:)/i.test(uri);
