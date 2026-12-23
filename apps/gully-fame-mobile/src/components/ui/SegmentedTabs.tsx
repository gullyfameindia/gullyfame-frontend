import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";

const HEIGHT = 34;
const PAD = 3;

export interface SegmentedTab<T extends string> {
  id: T;
  label: string;
  /** Shows a small lock after the label (private tabs). */
  locked?: boolean;
}

/**
 * Compact segmented switch: a dark track with a thumb that slides behind the selected tab.
 * Tabs share the width equally.
 */
export default function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  testIDPrefix,
}: {
  tabs: SegmentedTab<T>[];
  value: T;
  onChange: (id: T) => void;
  testIDPrefix?: string;
}) {
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, tabs.findIndex((t) => t.id === value));
  const slot = width > 0 ? (width - PAD * 2) / tabs.length : 0;

  const x = useSharedValue(-1);
  useEffect(() => {
    if (slot <= 0) return;
    const target = PAD + slot * index;
    x.value = x.value < 0 || reduceMotion ? target : withSpring(target, { damping: 22, stiffness: 260 });
  }, [slot, index, reduceMotion, x]);

  const thumbStyle = useAnimatedStyle(() => ({
    opacity: x.value < 0 ? 0 : 1,
    width: slot,
    transform: [{ translateX: Math.max(0, x.value) }],
  }));

  return (
    <View
      style={styles.track}
      accessibilityRole="tablist"
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
    >
      <Animated.View pointerEvents="none" style={[styles.thumb, thumbStyle]} />
      {tabs.map((tab) => {
        const selected = tab.id === value;
        return (
          <Pressable
            key={tab.id}
            style={styles.tab}
            onPress={() => {
              if (selected) return;
              Haptics.selectionAsync().catch(() => {});
              onChange(tab.id);
            }}
            testID={testIDPrefix ? `${testIDPrefix}${tab.id}` : undefined}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
          >
            <View style={styles.labelRow}>
              <Text numberOfLines={1} style={[styles.label, selected && styles.labelOn]}>
                {tab.label}
              </Text>
              {tab.locked ? <Ionicons name="lock-closed" size={11} color={selected ? "#F2B74A" : "#BBAA96"} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: HEIGHT,
    flexDirection: "row",
    padding: PAD,
    borderRadius: 999,
    backgroundColor: "#241A11",
  },
  thumb: {
    position: "absolute",
    top: PAD,
    left: 0,
    bottom: PAD,
    borderRadius: 999,
    backgroundColor: "#3A2A18",
    borderWidth: 1,
    borderColor: "rgba(242, 183, 74, 0.35)",
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center" },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  label: { color: "#BBAA96", fontSize: 13, fontFamily: "Inter_500Medium" },
  labelOn: { color: "#F2B74A", fontFamily: "Inter_600SemiBold" },
});
