import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Height of the bar itself, above the phone's bottom safe area (home indicator / gesture bar). */
export const BOTTOM_NAV_BAR_HEIGHT = 42;
/** How far the round Create button rises above the bar. */
export const BOTTOM_NAV_RAISE = 8;
/** Bottom padding when the phone reports no safe area (3-button Android navigation). */
export const BOTTOM_NAV_MIN_PAD = 4;

/** The bar's full height from the screen's bottom edge, including the safe area. */
export function useBottomNavHeight(): number {
  return BOTTOM_NAV_BAR_HEIGHT + useBottomNavPad();
}

/**
 * Padding under the tabs. The home indicator / gesture bar only needs part of the safe area
 * cleared, so the bar tucks a little into it instead of sitting fully above it.
 */
export function useBottomNavPad(): number {
  const { bottom } = useSafeAreaInsets();
  return Math.max(Math.round(bottom * 0.6), BOTTOM_NAV_MIN_PAD);
}

/** Space a scrolling screen should leave at its end so nothing sits under the bar or the button. */
export function useBottomNavSpace(): number {
  return useBottomNavHeight() + BOTTOM_NAV_RAISE;
}
