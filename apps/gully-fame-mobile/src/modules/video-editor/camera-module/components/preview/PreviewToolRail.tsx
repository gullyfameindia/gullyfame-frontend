import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";

import type { PreviewMediaType } from "./PreviewMedia";
import { useEditorConfig } from "@/hooks/useEditorConfig";
import { isToolEnabled, type EditorTool } from "@/config/editorConfig";

export type PreviewRailTool = "stickers" | "filters" | "adjust" | "voiceover";

interface PreviewToolRailProps {
  mediaType: PreviewMediaType;
  /** Tools that currently have something applied (shown with an orange dot). */
  active?: Partial<Record<PreviewRailTool, boolean>>;
  onPress: (tool: PreviewRailTool) => void;
}

const ACCENT = "#EC9A15";
const ICON_SIZE = 26;

/** The admin-panel switch behind each rail button. */
const SWITCH: Record<PreviewRailTool, EditorTool> = { stickers: "stickers", filters: "filters", adjust: "adjust", voiceover: "voice" };

const TOOLS: { id: PreviewRailTool; label: string; icon: (color: string) => React.ReactNode; videoOnly?: boolean }[] = [
  { id: "stickers", label: "Stickers", icon: (c) => <MaterialCommunityIcons name="sticker-emoji" size={ICON_SIZE} color={c} /> },
  { id: "filters", label: "Filters", icon: (c) => <Ionicons name="color-filter-outline" size={ICON_SIZE} color={c} /> },
  { id: "adjust", label: "Adjust", icon: (c) => <Ionicons name="options-outline" size={ICON_SIZE} color={c} /> },
  { id: "voiceover", label: "Voiceover", icon: (c) => <Ionicons name="mic-outline" size={ICON_SIZE} color={c} />, videoOnly: true },
];

/**
 * Right-hand tool rail, top-aligned under the sound button: plain icons with a soft shadow so they
 * read on any video. A tool that is already used turns orange and shows a small dot.
 */
const PreviewToolRail: React.FC<PreviewToolRailProps> = ({ mediaType, active = {}, onPress }) => {
  const cfg = useEditorConfig();
  return (
  <View style={styles.rail} pointerEvents="box-none">
    {TOOLS.filter((t) => (!t.videoOnly || mediaType === "video") && isToolEnabled(cfg, SWITCH[t.id])).map((tool) => {
      const on = !!active[tool.id];
      return (
        <TouchableOpacity
          key={tool.id}
          style={styles.item}
          onPress={() => onPress(tool.id)}
          accessibilityRole="button"
          accessibilityLabel={`${tool.label}${on ? ", in use" : ""}`}
          hitSlop={6}
          activeOpacity={0.6}
        >
          <View style={styles.icon}>{tool.icon(on ? ACCENT : "#fff")}</View>
          <Text style={[styles.label, on && styles.labelOn]}>{tool.label}</Text>
          <View style={[styles.dot, !on && styles.dotHidden]} />
        </TouchableOpacity>
      );
    })}
  </View>
  );
};

const shadow = {
  textShadowColor: "rgba(0,0,0,0.55)",
  textShadowRadius: 4,
  textShadowOffset: { width: 0, height: 1 },
};

const styles = StyleSheet.create({
  rail: {
    position: "absolute",
    // Centred under the sound button (right 16, 40 wide).
    right: 4,
    top: 72,
    alignItems: "center",
    gap: 10,
  },
  item: { alignItems: "center", width: 64 },
  // Icons draw as text, so a text shadow keeps them readable on bright video.
  icon: { height: 30, justifyContent: "center", ...shadow },
  label: { color: "#fff", fontSize: 11, fontFamily: "Inter_500Medium", marginTop: 2, ...shadow },
  labelOn: { color: ACCENT, fontFamily: "Inter_600SemiBold" },
  dot: { width: 4, height: 4, borderRadius: 2, marginTop: 3, backgroundColor: ACCENT },
  dotHidden: { backgroundColor: "transparent" },
});

export default PreviewToolRail;
