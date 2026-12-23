import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Height the floating bar takes above the phone's bottom safe area: the 58 pt bar plus the gap under it. */
export const BOTTOM_NAV_BAR_HEIGHT = 66;
/** Extra space above the bar (the Create button no longer rises above it). */
export const BOTTOM_NAV_RAISE = 0;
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
