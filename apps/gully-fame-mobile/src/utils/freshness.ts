import { getLastWriteAt } from "@api/client";

/** How long a screen keeps recently loaded data before reloading it on its next visit. */
export const SCREEN_DATA_MAX_AGE_MS = 60 * 1000;

/**
 * Remembers when some data was last loaded, so returning to a screen does not reload it every
 * time. Data counts as fresh while it is younger than `maxAgeMs` AND the app has changed nothing
 * on the server since that load started (a vote, save, follow, post or edit makes it stale at once).
 */
export function createFreshness(maxAgeMs: number = SCREEN_DATA_MAX_AGE_MS) {
  let loadStartedAt = 0;
  return {
    /** Call when a load starts; returns the stamp to pass to `loaded`. */
    start(): number {
      return Date.now();
    },
    /** Call when a load succeeded, with the stamp from `start`. */
    loaded(startedAt: number) {
      loadStartedAt = Math.max(loadStartedAt, startedAt);
    },
    isFresh(): boolean {
      return loadStartedAt > 0 && Date.now() - loadStartedAt < maxAgeMs && getLastWriteAt() < loadStartedAt;
    },
    /** Forget the last load, so the next check reloads (e.g. pull-to-refresh, sign-out). */
    reset() {
      loadStartedAt = 0;
    },
  };
}
