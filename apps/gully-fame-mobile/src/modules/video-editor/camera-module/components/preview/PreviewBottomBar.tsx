import React from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import type { PreviewMediaType } from "./PreviewMedia";

export type PreviewBarTool = "editClips" | "editPhoto" | "music" | "text";

interface PreviewBottomBarProps {
  mediaType: PreviewMediaType;
  bottomInset: number;
  busy?: boolean;
  /** Tools that currently have something applied (shown in orange). */
  active?: Partial<Record<PreviewBarTool, boolean>>;
  onPress: (tool: PreviewBarTool) => void;
  onNext: () => void;
}

const ACCENT = "#EC9A15";

const BarButton: React.FC<{ icon: string; label: string; on?: boolean; onPress: () => void }> = ({ icon, label, on, onPress }) => (
  <TouchableOpacity style={styles.button} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4}>
    <MaterialCommunityIcons name={icon as any} size={26} color={on ? ACCENT : "#fff"} />
    <Text style={[styles.label, on && styles.labelOn]}>{label}</Text>
  </TouchableOpacity>
);

const PreviewBottomBar: React.FC<PreviewBottomBarProps> = ({ mediaType, bottomInset, busy, active = {}, onPress, onNext }) => (
  <View style={[styles.bar, { paddingBottom: bottomInset + 12 }]}>
    {mediaType === "video" ? (
      <BarButton icon="movie-open-edit-outline" label="Edit" onPress={() => onPress("editClips")} />
    ) : (
      <BarButton icon="crop-rotate" label="Edit" onPress={() => onPress("editPhoto")} />
    )}
    {mediaType === "video" && (
      <BarButton icon="music-note-plus" label="Music" on={!!active.music} onPress={() => onPress("music")} />
    )}
    <BarButton icon="format-text" label="Text" on={!!active.text} onPress={() => onPress("text")} />

    <View style={styles.spacer} />

    <TouchableOpacity
      style={[styles.next, busy && styles.nextBusy]}
      onPress={onNext}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel="Next"
    >
      {busy ? (
        <ActivityIndicator color="#000" />
      ) : (
        <Text style={styles.nextText}>Next</Text>
      )}
    </TouchableOpacity>
  </View>
);

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 10,
    gap: 4,
    backgroundColor: "#000",
  },
  button: { alignItems: "center", width: 60, paddingVertical: 2 },
  label: { color: "#B8C0C1", fontSize: 11, fontFamily: "Inter_500Medium", marginTop: 4 },
  labelOn: { color: ACCENT, fontFamily: "Inter_600SemiBold" },
  spacer: { flex: 1 },
  next: {
    paddingHorizontal: 28,
    height: 44,
    borderRadius: 22,
    backgroundColor: ACCENT,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 96,
  },
  nextBusy: { opacity: 0.7 },
  nextText: { color: "#000", fontSize: 15, fontFamily: "Inter_700Bold" },
});

export default PreviewBottomBar;
