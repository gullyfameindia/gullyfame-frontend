import { useEffect, useRef } from "react";
import { useScreenActive } from "./useScreenActive";

/** How often counts such as "joined" are re-read while a screen is on show. */
export const LIVE_REFRESH_MS = 15000;

/**
 * Keeps a screen's numbers current: calls `refresh` every `intervalMs` while the screen is
 * focused and the app is in the foreground, and once straight away when it comes back (another
 * tab, the background) after being away. Nothing runs while the screen is hidden.
 * `refresh` should update quietly (no full-screen spinner); a failed refresh is ignored.
 */
export function useLiveRefresh(refresh: () => unknown, intervalMs: number = LIVE_REFRESH_MS, enabled = true) {
  const active = useScreenActive() && enabled;
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  });
  const wasActive = useRef(active);

  useEffect(() => {
    const run = () => {
      try {
        Promise.resolve(refreshRef.current()).catch(() => undefined);
      } catch {
        // A failed refresh keeps the numbers already on screen.
      }
    };
    if (!active) {
      wasActive.current = false;
      return;
    }
    // Coming back to the screen: catch up at once instead of waiting a whole interval.
    if (!wasActive.current) run();
    wasActive.current = true;
    const timer = setInterval(run, intervalMs);
    return () => clearInterval(timer);
  }, [active, intervalMs]);
}
