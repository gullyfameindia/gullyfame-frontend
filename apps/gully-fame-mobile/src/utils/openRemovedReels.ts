import { router } from "expo-router";
import { safeIdParam } from "./routeParams";

/** Notifications about a reel an admin removed (the reel itself can't be played). */
const REMOVAL_TYPES = new Set(["REEL_REMOVED", "REEL_REMOVAL_UPHELD"]);

/** The reel id when this notification is about a removed reel ("" if it carries none), otherwise null. */
export function removedReelOf(type: unknown, data: Record<string, unknown> | undefined): string | null {
  if (typeof type !== "string" || !REMOVAL_TYPES.has(type)) return null;
  return safeIdParam(data?.reelId);
}

/** Opens the removed-reels screen, highlighting (and offering to appeal) one reel when given. */
export function openRemovedReels(reelId?: string) {
  router.push({ pathname: "/(main)/settings/removed-reels", params: reelId ? { reelId } : {} } as any);
}
