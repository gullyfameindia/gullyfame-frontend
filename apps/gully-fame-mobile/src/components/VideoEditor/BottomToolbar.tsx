import React from "react";
import { View, StyleSheet, ScrollView, TouchableOpacity, Text } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EDITOR_ACCENT, ICON_TOOLBAR, LABEL_TOOLBAR } from "./editorTheme";
import { useEditorConfig } from "@/hooks/useEditorConfig";
import { isToolEnabled, type EditorTool } from "@/config/editorConfig";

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
  id: Exclude<ToolId, "cutout">;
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
 * BACKEND_CHANGES.md (part C) in root-files.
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

/** The admin-panel switch (App Content > Video Editor > Tools) behind each toolbar button. */
const SWITCH: Record<Tool["id"], EditorTool> = {
  audio: "music",
  voice: "voice",
  soundfx: "soundfx",
  text: "text",
  captions: "captions",
  stickers: "stickers",
  overlay: "overlay",
  doodles: "draw",
  links: "link",
  paste: "paste",
  filters: "filters",
  adjust: "adjust",
};

const BottomToolbar: React.FC<BottomToolbarProps> = ({ selectedTool, onSelectTool, active = {} }) => {
  const insets = useSafeAreaInsets();
  const cfg = useEditorConfig();
  const groups = GROUPS.map((g) => ({ ...g, tools: g.tools.filter((t) => isToolEnabled(cfg, SWITCH[t.id])) })).filter((g) => g.tools.length > 0);
  return (
    <View style={[styles.container, { paddingBottom: insets.bottom + 8 }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.scrollView}
        contentContainerStyle={styles.content}
      >
        {groups.map((group, gi) => (
          <View key={group.title} style={styles.group}>
            {gi > 0 && <View style={styles.separator} />}
            {group.tools.map((tool) => {
              const isSelected = selectedTool === tool.id;
              const isActive = !!active[tool.id];
              return (
                <TouchableOpacity
                  key={tool.id}
                  style={styles.toolButton}
                  onPress={() => onSelectTool(tool.id)}
                  activeOpacity={0.6}
                  accessibilityRole="button"
                  accessibilityLabel={`${tool.label}${isActive ? ", in use" : ""}`}
                  accessibilityState={{ selected: isSelected }}
                >
                  <MaterialCommunityIcons name={tool.icon as any} size={ICON_TOOLBAR} color={isSelected ? EDITOR_ACCENT : "#fff"} />
                  <Text style={[styles.toolLabel, isSelected && styles.toolLabelSelected]} numberOfLines={1}>
                    {tool.label}
                  </Text>
                  {/* Small dot: this tool already has something in the video. */}
                  <View style={[styles.dot, !isActive && styles.dotHidden]} />
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#000",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#2F2318",
    paddingTop: 10,
  },
  // No flex here: a flexed horizontal ScrollView collapsed to zero height.
  scrollView: { flexGrow: 0 },
  content: { paddingHorizontal: 6 },
  group: { flexDirection: "row", alignItems: "flex-start" },
  separator: { width: StyleSheet.hairlineWidth, height: 36, backgroundColor: "#3A2B1D", marginHorizontal: 6, marginTop: 6 },
  toolButton: { alignItems: "center", width: 62, paddingTop: 2 },
  toolLabel: {
    color: "#B8C0C1",
    fontSize: LABEL_TOOLBAR,
    marginTop: 6,
    fontFamily: "Inter_500Medium",
  },
  toolLabelSelected: { color: EDITOR_ACCENT, fontFamily: "Inter_600SemiBold" },
  dot: { width: 4, height: 4, borderRadius: 2, marginTop: 4, backgroundColor: EDITOR_ACCENT },
  dotHidden: { backgroundColor: "transparent" },
});

export default BottomToolbar;
