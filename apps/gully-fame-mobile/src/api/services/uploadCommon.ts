import { apiPost, ApiError } from "../client";

// Shared by uploadService.ts (Android/iOS) and uploadService.web.ts (browser).
export type UploadAssetType = "reels" | "voiceovers" | "profiles";

export interface PresignedUpload {
  uploadUrl: string;
  fileUrl: string;
  key: string;
}

export interface UploadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

export const EXTENSION_MIME: Record<string, string> = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  m4v: "video/x-m4v",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  m4a: "audio/mp4",
  aac: "audio/aac",
  mp3: "audio/mpeg",
  wav: "audio/wav",
};

export function guessMimeType(uri: string, fallback = "application/octet-stream"): string {
  const ext = uri.split("?")[0].split(".").pop()?.toLowerCase() || "";
  return EXTENSION_MIME[ext] || fallback;
}

export function fileNameFromUri(uri: string, fallbackExt = "bin"): string {
  const raw = uri.split("?")[0].split("/").pop() || "";
  const safe = raw.replace(/[^A-Za-z0-9._-]/g, "_");
  return safe.includes(".") ? safe : `${safe || "upload"}_${Date.now()}.${fallbackExt}`;
}

export async function requestUploadUrl(
  fileName: string,
  fileType: string,
  assetType: UploadAssetType = "reels",
  fileSize?: number
): Promise<PresignedUpload> {
  // With fileSize the server checks the size limit and signs the link for exactly that many
  // bytes, so S3 refuses any other file. Left out when the platform can't report a size.
  const body: Record<string, unknown> = { fileName, fileType, assetType };
  if (typeof fileSize === "number" && Number.isInteger(fileSize) && fileSize > 0) body.fileSize = fileSize;
  const data = await apiPost<PresignedUpload>("reels/upload-url", body);
  if (!data?.uploadUrl || !data?.fileUrl) {
    throw new ApiError("Could not prepare the upload. Please try again.");
  }
  return data;
}
