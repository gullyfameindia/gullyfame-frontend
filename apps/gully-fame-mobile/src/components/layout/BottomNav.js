import React, { useState, useCallback, useEffect } from "react";
import { useFocusEffect } from "expo-router";
import * as Haptics from "expo-haptics";
import { StyleSheet, Text, Pressable, View, Platform, Image, Keyboard } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import UpgradeFanToParticipantModal from "@/components/modals/UpgradeFanToParticipantModal/UpgradeFanToParticipantModal";
import { goToTab } from "./tabNavigation";
import { BOTTOM_NAV_BAR_HEIGHT, BOTTOM_NAV_RAISE, useBottomNavPad } from "./bottomNavMetrics";

const ACCENT = "#EC9A15";
const BAR_BG = "#0E0E0E"; // = colors.bar (theme/tokens.ts); the profile posts section uses it too
const IDLE = "rgba(255,255,255,0.72)";
const CREATE_SIZE = 38;
const ICON_SCALE = 0.8;
const BAR_PAD_X = 4;
/** A quick flick that stays on one tab still moves to the next one (points per second). */
const FLICK_VELOCITY = 600;

/**
 * The same name under each tab on every screen (screens only pass the tab list and icons).
 * "Upload" is the round Create button in the middle.
 */
const TAB_LABELS = {
  Home: "Home",
  Reel: "Reels",
  Upload: "Create",
  Search: "Search",
  MyFame: "Profile",
};

// Screen-reader names for the tabs.
const TAB_A11Y_LABELS = {
  Home: "Home",
  Reel: "Gully Reels",
  Upload: "Create a video",
  Search: "Search",
  MyFame: "My profile",
};

const tabA11yProps = (tab, isActive) => ({
  accessibilityRole: "tab",
  accessibilityLabel: TAB_A11Y_LABELS[tab.name] || tab.label || tab.name,
  accessibilityState: { selected: !!isActive },
});

// iOS fires "will" events before the keyboard animates, so the nav is gone before anything moves;
// Android only fires "did" events.
const KB_SHOW = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
const KB_HIDE = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(KB_SHOW, () => setOpen(true));
    const hide = Keyboard.addListener(KB_HIDE, () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

export default function BottomNav({ activeTab, setActiveTab, tabs, onOpenDrawer }) {
  const navPad = useBottomNavPad();
  const [profileImage, setProfileImage] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  // Known ahead of time so MyFame can open the right profile screen without a lookup.
  const [userRole, setUserRole] = useState(null);

  const keyboardOpen = useKeyboardOpen();


  const loadProfileImage = useCallback(async () => {
    try {
      const loginStatus = await AsyncStorage.getItem("isLoggedIn");
      const loggedIn = loginStatus === "true";
      setIsLoggedIn(loggedIn);

      if (loggedIn) {
        const [[, image], [, role]] = await AsyncStorage.multiGet(["userProfileImage", "userRole"]);
        setUserRole(role || null);
        if (image && image.trim() !== "") {
          setProfileImage(image);
        } else {
          setProfileImage(null);
        }
      } else {
        setProfileImage(null);
      }
    } catch {
      setProfileImage(null);
      setIsLoggedIn(false);
    }
  }, []);

  // Re-read login/avatar state when the screen regains focus, instead of polling every 1.5s.
  useFocusEffect(
    useCallback(() => {
      loadProfileImage();
    }, [loadProfileImage])
  );

  const handlePress = async (tabName) => {
    // Tapping the tab you are already on should do nothing (no remount, no flicker).
    if (tabName === activeTab) return;
    // MyFame is pushed on top of this screen, so this screen stays mounted underneath. Marking it
    // active would leave the highlight and the "already on this tab" check wrong after coming back.
    // The other tabs replace the screen, so they are safe to mark (only once it really opened).
    const opened = await goToTab(tabName, { onNeedLogin: onOpenDrawer, role: userRole });
    if (opened && tabName !== "MyFame") setActiveTab(tabName);
  };

  // ---- Drag along the bar to change tab ----
  // The highlight follows the finger; letting go opens the tab under it. A quick flick that
  // doesn't leave the current tab moves one tab in that direction.
  const [barWidth, setBarWidth] = useState(0);
  const [hoverIndex, setHoverIndex] = useState(-1);
  const activeIndex = tabs.findIndex((t) => t.name === activeTab);
  const shownIndex = hoverIndex >= 0 ? hoverIndex : activeIndex;
  // Plain numbers only inside the gesture worklets (the tab list holds icon components).
  const tabCount = tabs.length;
  const slotWidth = barWidth > 0 ? (barWidth - BAR_PAD_X * 2) / Math.max(1, tabCount) : 0;

  const startIndex = useSharedValue(-1);
  const lastIndex = useSharedValue(-1);
  const indexAt = (x) => {
    "worklet";
    if (slotWidth <= 0) return -1;
    return Math.max(0, Math.min(tabCount - 1, Math.floor((x - BAR_PAD_X) / slotWidth)));
  };
  const hover = (index) => {
    setHoverIndex(index);
    if (index >= 0) Haptics.selectionAsync().catch(() => {});
  };
  const finish = (index) => {
    setHoverIndex(-1);
    const tab = tabs[index];
    if (tab) handlePress(tab.name);
  };
  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-24, 24])
    .onStart((e) => {
      const i = indexAt(e.x);
      startIndex.value = i;
      lastIndex.value = i;
      runOnJS(hover)(i);
    })
    .onUpdate((e) => {
      const i = indexAt(e.x);
      if (i !== lastIndex.value) {
        lastIndex.value = i;
        runOnJS(hover)(i);
      }
    })
    .onEnd((e) => {
      let i = indexAt(e.x);
      if (i === startIndex.value && Math.abs(e.velocityX) > FLICK_VELOCITY) {
        i = Math.max(0, Math.min(tabCount - 1, i + (e.velocityX > 0 ? 1 : -1)));
      }
      runOnJS(finish)(i);
    })
    .onFinalize((_e, success) => {
      if (!success) runOnJS(setHoverIndex)(-1);
    });

  // One sliding dot under the active (or hovered) tab.
  const dotX = useSharedValue(0);
  useEffect(() => {
    if (slotWidth > 0 && shownIndex >= 0) {
      dotX.value = withSpring(BAR_PAD_X + slotWidth * shownIndex + slotWidth / 2 - 2, { damping: 18, stiffness: 220 });
    }
  }, [slotWidth, shownIndex, dotX]);
  const dotStyle = useAnimatedStyle(() => ({ transform: [{ translateX: dotX.value }] }));
  const showDot = shownIndex >= 0 && tabs[shownIndex]?.name !== "Upload";

  // The nav stays anchored to the screen bottom, where the open keyboard covers it. Without this,
  // Android's window resize (softwareKeyboardLayoutMode "resize") and screens wrapped in
  // KeyboardAvoidingView would push it up to sit on top of the keyboard.
  const upgradeModal = (
    <UpgradeFanToParticipantModal isVisible={showUpgrade} onClose={() => setShowUpgrade(false)} />
  );
  if (keyboardOpen) return upgradeModal;

  const bottomPad = navPad;

  return (
    <GestureDetector gesture={pan}>
      <View
        style={[styles.bar, { height: BOTTOM_NAV_BAR_HEIGHT + bottomPad, paddingBottom: bottomPad }]}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        {tabs.map((tab, index) => {
          const isActive = activeTab === tab.name;
          const lit = index === shownIndex;
          const hovered = index === hoverIndex;
          const label = TAB_LABELS[tab.name] || tab.label || tab.name;

          if (tab.name === "Upload") {
            return (
              <Pressable
                key={tab.name}
                testID={`bottom-nav-${tab.name.toLowerCase()}`}
                style={styles.item}
                {...tabA11yProps(tab, isActive)}
                onPress={() => handlePress(tab.name)}
              >
                {({ pressed }) => (
                  <>
                    <View style={[styles.create, (pressed || hovered) && styles.createPressed]}>
                      <Ionicons name="add" size={22} color="#111" />
                    </View>
                    <Text numberOfLines={1} style={[styles.label, styles.createLabel]}>
                      {label}
                    </Text>
                  </>
                )}
              </Pressable>
            );
          }

          const IconComponent = tab.icon;
          if (!IconComponent || typeof IconComponent !== "function") return null;
          const showAvatar = tab.name === "MyFame" && isLoggedIn && profileImage;

          return (
            <Pressable
              key={tab.name}
              testID={`bottom-nav-${tab.name.toLowerCase()}`}
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}
              {...tabA11yProps(tab, isActive)}
              onPress={() => handlePress(tab.name)}
            >
              <View style={[styles.iconBox, hovered && styles.iconHover]}>
                {showAvatar ? (
                  <Image source={{ uri: profileImage }} style={[styles.avatar, lit && styles.avatarActive]} />
                ) : (
                  <View style={styles.iconScale}>
                    <IconComponent color={lit ? ACCENT : IDLE} />
                  </View>
                )}
              </View>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.label, lit && styles.labelActive]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
        {showDot && <Animated.View pointerEvents="none" style={[styles.dot, dotStyle]} />}
        {upgradeModal}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: BAR_BG,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.1)",
    paddingTop: 5,
    paddingHorizontal: BAR_PAD_X,
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-start",
    minHeight: 34,
  },
  pressed: { opacity: 0.6 },
  iconBox: {
    height: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  iconScale: { transform: [{ scale: ICON_SCALE }] },
  iconHover: { transform: [{ scale: 1.15 }] },
  label: {
    marginTop: 1,
    fontSize: 9,
    lineHeight: 11,
    fontFamily: "Inter_500Medium",
    color: IDLE,
    textAlign: "center",
    includeFontPadding: false,
  },
  labelActive: {
    color: ACCENT,
    fontFamily: "Inter_600SemiBold",
  },
  dot: {
    position: "absolute",
    left: 0,
    top: 38,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: ACCENT,
  },
  avatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: IDLE,
  },
  avatarActive: {
    borderColor: ACCENT,
    borderWidth: 2,
  },
  // Round button rising above the bar; the dark ring makes it look cut into the bar.
  create: {
    width: CREATE_SIZE,
    height: CREATE_SIZE,
    borderRadius: CREATE_SIZE / 2,
    marginTop: -(5 + BOTTOM_NAV_RAISE),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ACCENT,
    borderWidth: 2.5,
    borderColor: BAR_BG,
    shadowColor: ACCENT,
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  createPressed: { transform: [{ scale: 0.92 }] },
  createLabel: {
    marginTop: 1,
    color: "#fff",
    fontFamily: "Inter_600SemiBold",
  },
});
