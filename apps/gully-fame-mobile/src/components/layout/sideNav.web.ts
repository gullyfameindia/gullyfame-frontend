import { useSyncExternalStore } from "react";

/** From this window width the side menu replaces the bottom bar. */
export const SIDE_NAV_FROM = 768;
/** The menu shows icons only, and opens over the page to this width while the pointer is on it. */
export const SIDE_NAV_RAIL = 76;
export const SIDE_NAV_WIDE = 244;

const subscribe = (onChange: () => void) => {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
};

// window.innerWidth, not Dimensions: webLayout.web.ts caps Dimensions to the app column.
export const useWindowWidth = (): number =>
  useSyncExternalStore(
    subscribe,
    () => window.innerWidth,
    () => 0
  );

export const useSideNavWidth = (): number => (useWindowWidth() >= SIDE_NAV_FROM ? SIDE_NAV_RAIL : 0);
