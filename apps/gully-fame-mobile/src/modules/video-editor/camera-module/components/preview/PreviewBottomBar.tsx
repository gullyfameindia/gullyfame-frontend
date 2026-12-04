import React from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";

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
    <View style={[styles.iconCircle, on && styles.iconCircleOn]}>
      <MaterialCommunityIcons name={icon as any} size={24} color={on ? ACCENT : "#fff"} />
    </View>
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
        <ActivityIndicator color="#fff" />
      ) : (
        <>
          <Text style={styles.nextText}>Next</Text>
          <Ionicons name="arrow-forward" size={18} color="#fff" />
        </>
      )}
    </TouchableOpacity>
  </View>
);

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 16,
    backgroundColor: "#0B0B0B",
    borderTopWidth: 1,
    borderTopColor: "#1F1F1F",
  },
  button: { alignItems: "center", minWidth: 48 },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#1A1A1A",
    borderWidth: 1,
    borderColor: "#2A2A2A",
    alignItems: "center",
    justifyContent: "center",
  },
  iconCircleOn: { borderColor: ACCENT, backgroundColor: "rgba(236,154,21,0.15)" },
  label: { color: "#CAD7D8", fontSize: 11, fontFamily: "Inter_600SemiBold", marginTop: 5 },
  labelOn: { color: ACCENT },
  spacer: { flex: 1 },
  next: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 22,
    height: 48,
    borderRadius: 24,
    backgroundColor: ACCENT,
    alignItems: "center",
    justifyContent: "center",
  },
  nextBusy: { opacity: 0.7 },
  nextText: { color: "#fff", fontSize: 16, fontFamily: "Inter_700Bold" },
});

export default PreviewBottomBar;
