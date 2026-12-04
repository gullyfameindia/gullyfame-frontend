import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";

import type { PreviewMediaType } from "./PreviewMedia";

export type PreviewRailTool = "stickers" | "filters" | "adjust" | "voiceover";

interface PreviewToolRailProps {
  mediaType: PreviewMediaType;
  /** Tools that currently have something applied (shown with an orange dot). */
  active?: Partial<Record<PreviewRailTool, boolean>>;
  onPress: (tool: PreviewRailTool) => void;
}

const ACCENT = "#EC9A15";
const ICON_SIZE = 24;

const TOOLS: { id: PreviewRailTool; label: string; icon: (color: string) => React.ReactNode; videoOnly?: boolean }[] = [
  { id: "stickers", label: "Stickers", icon: (c) => <MaterialCommunityIcons name="sticker-emoji" size={ICON_SIZE} color={c} /> },
  { id: "filters", label: "Filters", icon: (c) => <Ionicons name="color-filter-outline" size={ICON_SIZE} color={c} /> },
  { id: "adjust", label: "Adjust", icon: (c) => <Ionicons name="options-outline" size={ICON_SIZE} color={c} /> },
  { id: "voiceover", label: "Voiceover", icon: (c) => <Ionicons name="mic-outline" size={ICON_SIZE} color={c} />, videoOnly: true },
];

/** Right-hand tool rail: round icon buttons with a label underneath, in the app's dark + orange theme. */
const PreviewToolRail: React.FC<PreviewToolRailProps> = ({ mediaType, active = {}, onPress }) => (
  <View style={styles.rail} pointerEvents="box-none">
    {TOOLS.filter((t) => !t.videoOnly || mediaType === "video").map((tool) => {
      const on = !!active[tool.id];
      return (
        <TouchableOpacity
          key={tool.id}
          style={styles.item}
          onPress={() => onPress(tool.id)}
          accessibilityRole="button"
          accessibilityLabel={tool.label}
          accessibilityState={{ selected: on }}
          hitSlop={6}
        >
          <View style={[styles.iconCircle, on && styles.iconCircleOn]}>
            {tool.icon(on ? ACCENT : "#fff")}
            {on && <View style={styles.dot} />}
          </View>
          <Text style={[styles.label, on && styles.labelOn]}>{tool.label}</Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  rail: {
    position: "absolute",
    right: 12,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    gap: 18,
  },
  item: { alignItems: "center", width: 64 },
  iconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(26,26,26,0.7)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  iconCircleOn: { borderColor: ACCENT, backgroundColor: "rgba(236,154,21,0.18)" },
  dot: {
    position: "absolute",
    top: 3,
    right: 3,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: ACCENT,
  },
  label: {
    color: "#fff",
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    marginTop: 4,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 1 },
  },
  labelOn: { color: ACCENT },
});

export default PreviewToolRail;
