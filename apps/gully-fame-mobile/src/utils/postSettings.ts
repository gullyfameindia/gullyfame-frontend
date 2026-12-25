import type { ReelSettings } from "@/api/services/videoUploadService";

/**
 * The creator's choices for one post: who can see it and what other people may do with it.
 * They are made on the post screen, saved and enforced by the server, and followed on the reel screen.
 */

/** What a new post starts with. The server uses the same values for a reel without saved choices. */
const DEFAULT_SETTINGS: ReelSettings = {
  visibility: "everyone",
  commentsOff: false,
  allowShare: true,
  allowSave: true,
  allowRemix: true,
  hideLikeCount: false,
  hideCommentCount: false,
  hideShareCount: false,
  hideSaveCount: false,
};

export const VISIBILITY_OPTIONS: { value: ReelSettings["visibility"]; label: string; note: string }[] = [
  { value: "everyone", label: "Everyone", note: "Anyone on GullyFame" },
  { value: "followers", label: "Followers only", note: "Only people who follow you" },
  { value: "private", label: "Private (only me)", note: "Only you, on your profile" },
];

/** All choices of a reel or draft. Older servers and older posts leave some or all of them out. */
export const fullSettings = (saved?: Partial<ReelSettings> | null): ReelSettings => ({ ...DEFAULT_SETTINGS, ...saved });

/** The choices of a reopened draft, passed to the post screen as JSON text. */
export function settingsFromParam(param: unknown): ReelSettings {
  try {
    return fullSettings(param ? JSON.parse(String(param)) : null);
  } catch {
    return fullSettings();
  }
}

/** What the person watching a reel gets. A creator can always save their own reel and see its counts. */
export function reelRules(settings: ReelSettings, isMine: boolean) {
  const { visibility } = settings;
  return {
    canComment: !settings.commentsOff,
    // A link to a private reel opens nothing for anyone else, so its creator can't share it either.
    canShare: visibility !== "private" && (isMine || settings.allowShare),
    /** Bookmark and download. */
    canSave: isMine || settings.allowSave,
    showLikes: isMine || !settings.hideLikeCount,
    showComments: isMine || !settings.hideCommentCount,
    showShares: isMine || !settings.hideShareCount,
    showSaves: isMine || !settings.hideSaveCount,
    /** Reminds the creator that not everyone can see this reel; empty for a public one and for other people. */
    audience: !isMine || visibility === "everyone" ? "" : visibility === "private" ? "Only you" : "Followers only",
  };
}
