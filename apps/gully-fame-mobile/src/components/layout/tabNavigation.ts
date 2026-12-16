import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMemo } from "react";
import { Gesture } from "react-native-gesture-handler";
import { DEFAULT_ROLE, getProfileRoute } from "@/components/profile/shared/profileTypes";

export type MainTab = "Home" | "Reel" | "Upload" | "Search" | "MyFame";

/** Tabs a sideways swipe moves between, in bar order (Create is tap-only). */
export const SWIPE_TABS: MainTab[] = ["Home", "Reel", "Search", "MyFame"];

const PROTECTED: MainTab[] = ["Upload", "MyFame"];

/**
 * Opens a bottom-nav tab: the one place the bar and the swipe both go through.
 * Guests are sent to `onNeedLogin` for Create and Profile. Returns false when nothing opened.
 */
export async function goToTab(tab: MainTab, opts: { onNeedLogin?: () => void; role?: string | null } = {}): Promise<boolean> {
  if (PROTECTED.includes(tab)) {
    let loggedIn = false;
    try {
      loggedIn = (await AsyncStorage.getItem("isLoggedIn")) === "true";
    } catch {
      loggedIn = false;
    }
    if (!loggedIn) {
      opts.onNeedLogin?.();
      return false;
    }
  }
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

  // dismissTo goes back to the tab's screen when it is already in the history (e.g. Home under
  // a pushed MyFame) and only replaces the current screen when it is not. With replace, every
  // MyFame -> Home round trip left one more Home screen mounted underneath.
  if (tab === "Search") router.dismissTo("/(main)/search");
  else if (tab === "Home") router.dismissTo("/(main)/home");
  else if (tab === "Reel") router.dismissTo("/(main)/reel");
  else if (tab === "Upload") router.replace("/(main)/camera");
  else if (tab === "MyFame") {
    // Straight to the own profile screen; going through profile/[id] showed a spinner
    // screen and then a second navigation.
    let role = opts.role ?? null;
    if (!role) {
      try {
        role = await AsyncStorage.getItem("userRole");
      } catch {
        role = null;
      }
    }
    router.push(getProfileRoute((role || DEFAULT_ROLE) as any, true) as any);
  }
  return true;
}

/** The tab next to `current` in swipe order: +1 = the one on the right, -1 = on the left. */
export function neighbourTab(current: MainTab, step: 1 | -1): MainTab | null {
  const i = SWIPE_TABS.indexOf(current);
  if (i < 0) return null;
  return SWIPE_TABS[i + step] ?? null;
}

/** Distance or speed that counts as a deliberate sideways swipe. */
const SWIPE_DISTANCE = 70;
const SWIPE_VELOCITY = 650;

/**
 * Swipe left or right with one finger anywhere on a tab screen to open the next / previous tab
 * (finger moving left = the tab on the right, like turning a page). Up/down movement cancels it,
 * so vertical scrolling is untouched. Sideways rows must use react-native-gesture-handler's
 * ScrollView so they win over this swipe.
 */
export function useTabSwipe(current: MainTab, opts: { onNeedLogin?: () => void; enabled?: boolean } = {}) {
  const { onNeedLogin, enabled = true } = opts;
  return useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .maxPointers(1)
        .activeOffsetX([-25, 25])
        .failOffsetY([-18, 18])
        .runOnJS(true)
        .onEnd((e) => {
          const far = Math.abs(e.translationX) > SWIPE_DISTANCE || Math.abs(e.velocityX) > SWIPE_VELOCITY;
          if (!far) return;
          const next = neighbourTab(current, e.translationX < 0 ? 1 : -1);
          if (next) void goToTab(next, { onNeedLogin });
        }),
    [current, onNeedLogin, enabled]
  );
}
