import React from "react";
import { View, StyleSheet, ScrollView, TouchableOpacity, Text } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EDITOR_ACCENT, ICON_TOOLBAR, LABEL_TOOLBAR } from "./editorTheme";

export type ToolId =
  | "audio"
  | "text"
  | "voice"
  | "links"
  | "captions"
  | "doodles"
  | "adjust"
  | "filters"
  | "overlay"
  | "soundfx"
  | "cutout"
  | "stickers"
  | "paste";

interface Tool {
  id: ToolId;
  label: string;
  icon: string;
}

interface BottomToolbarProps {
  selectedTool: ToolId | null;
  onSelectTool: (tool: ToolId) => void;
  /** Tools that already have something applied (orange dot). */
  active?: Partial<Record<ToolId, boolean>>;
}

/**
 * Grouped so related tools sit together: sound, things placed on the video, then the look.
 * "Cutout" (background removal) is hidden until a segmentation service exists; see
 * EDITOR_BACKEND_REQUIREMENTS.md in the project root.
 */
const GROUPS: { title: string; tools: Tool[] }[] = [
  {
    title: "Sound",
    tools: [
      { id: "audio", label: "Music", icon: "music-note-plus" },
      { id: "voice", label: "Voice", icon: "microphone-outline" },
      { id: "soundfx", label: "Sound FX", icon: "waveform" },
    ],
  },
  {
    title: "Add",
    tools: [
      { id: "text", label: "Text", icon: "format-text" },
      { id: "captions", label: "Captions", icon: "closed-caption-outline" },
      { id: "stickers", label: "Stickers", icon: "sticker-emoji" },
      { id: "overlay", label: "Overlay", icon: "image-plus" },
      { id: "doodles", label: "Draw", icon: "draw" },
      { id: "links", label: "Link", icon: "link-variant" },
      { id: "paste", label: "Paste", icon: "content-paste" },
    ],
  },
  {
    title: "Look",
    tools: [
      { id: "filters", label: "Filters", icon: "palette-outline" },
      { id: "adjust", label: "Adjust", icon: "tune-variant" },
    ],
  },
];

const BottomToolbar: React.FC<BottomToolbarProps> = ({ selectedTool, onSelectTool, active = {} }) => {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.container, { paddingBottom: insets.bottom + 8 }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.scrollView}
        contentContainerStyle={styles.content}
      >
        {GROUPS.map((group, gi) => (
          <View key={group.title} style={[styles.group, gi > 0 && styles.groupDivider]}>
            <Text style={styles.groupTitle}>{group.title}</Text>
            <View style={styles.groupRow}>
              {group.tools.map((tool) => {
                const isSelected = selectedTool === tool.id;
                const isActive = !!active[tool.id];
                const tint = isSelected || isActive ? EDITOR_ACCENT : "#fff";
                return (
                  <TouchableOpacity
                    key={tool.id}
                    style={styles.toolButton}
                    onPress={() => onSelectTool(tool.id)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={tool.label}
                    accessibilityState={{ selected: isSelected }}
                  >
                    <View style={[styles.tile, isSelected && styles.tileSelected, isActive && !isSelected && styles.tileActive]}>
                      <MaterialCommunityIcons name={tool.icon as any} size={ICON_TOOLBAR} color={tint} />
                      {isActive && <View style={styles.dot} />}
                    </View>
                    <Text style={[styles.toolLabel, (isSelected || isActive) && styles.toolLabelActive]} numberOfLines={1}>
                      {tool.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#0B0B0B",
    borderTopWidth: 1,
    borderTopColor: "#1F1F1F",
    paddingTop: 10,
  },
  // No flex here: a flexed horizontal ScrollView collapsed to zero height.
  scrollView: { flexGrow: 0 },
  content: { paddingHorizontal: 12 },
  group: { paddingRight: 12 },
  groupDivider: { paddingLeft: 12, borderLeftWidth: 1, borderLeftColor: "#1F1F1F" },
  groupTitle: {
    color: "#8A8F90",
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginBottom: 6,
    marginLeft: 4,
  },
  groupRow: { flexDirection: "row", gap: 6 },
  toolButton: { alignItems: "center", width: 60 },
  tile: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: "#1A1A1A",
    borderWidth: 1,
    borderColor: "#2A2A2A",
    alignItems: "center",
    justifyContent: "center",
  },
  tileSelected: { borderColor: EDITOR_ACCENT, backgroundColor: "rgba(236,154,21,0.18)" },
  tileActive: { borderColor: "rgba(236,154,21,0.5)" },
  dot: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: EDITOR_ACCENT,
  },
  toolLabel: {
    color: "#CAD7D8",
    fontSize: LABEL_TOOLBAR,
    marginTop: 5,
    fontFamily: "Inter_500Medium",
  },
  toolLabelActive: { color: EDITOR_ACCENT, fontFamily: "Inter_600SemiBold" },
});

export default BottomToolbar;
