// Web version of saveToGallery.ts: browsers have no photo gallery, so the file is downloaded
// with a normal browser download instead (expo-media-library has no web support).

export type SaveToGalleryResult = "saved" | "denied";

export async function saveToGallery(fileUri: string): Promise<SaveToGalleryResult> {
  // A cross-origin link ignores the download attribute, so fetch it into a same-origin blob first.
  let href = fileUri;
  let revoke = false;
  if (/^https?:/i.test(fileUri)) {
    const response = await fetch(fileUri);
    if (!response.ok) throw new Error(`Download failed (${response.status})`);
    href = URL.createObjectURL(await response.blob());
    revoke = true;
  }
  const ext = fileUri.split("?")[0].match(/\.([a-z0-9]{2,4})$/i)?.[1] || "mp4";
  const link = document.createElement("a");
  link.href = href;
  link.download = `GullyFame_${Date.now()}.${ext}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (revoke) setTimeout(() => URL.revokeObjectURL(href), 10000);
  return "saved";
}
