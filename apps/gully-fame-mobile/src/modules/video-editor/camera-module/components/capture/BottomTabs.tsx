import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { CAPTURE_YELLOW, iconShadow } from "./theme";

export type CaptureTab = "live" | "camera";

interface BottomTabsProps {
  bottomInset: number;
  activeTab: CaptureTab;
  galleryThumbUri?: string | null;
  onTabChange: (tab: CaptureTab) => void;
  onGallery: () => void;
}

const TABS: CaptureTab[] = ["camera"];

const BottomTabs: React.FC<BottomTabsProps> = ({
  bottomInset,
  activeTab,
  galleryThumbUri,
  onTabChange,
  onGallery,
}) => (
  <View style={[styles.row, { paddingBottom: bottomInset + 8 }]}>
    <TouchableOpacity style={styles.side} onPress={onGallery} accessibilityRole="button" accessibilityLabel="Upload from gallery">
      <View style={styles.thumb}>
        {galleryThumbUri ? (
          <Image source={{ uri: galleryThumbUri }} style={styles.thumbImage} />
        ) : (
          <MaterialCommunityIcons name="image-multiple-outline" size={22} color="#fff" />
        )}
      </View>
      <Text style={styles.sideLabel}>Upload</Text>
    </TouchableOpacity>

    {/* Mode tabs only appear when there is more than one mode. "Live" is hidden until the backend
        has a streaming server, so today there is nothing to switch to. */}
    {TABS.length > 1 ? (
      <View style={styles.tabs}>
        {TABS.map((tab) => {
          const active = activeTab === tab;
          return (
            <TouchableOpacity key={tab} style={styles.tab} onPress={() => onTabChange(tab)} accessibilityState={{ selected: active }}>
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab === "live" ? "Live" : "Camera"}</Text>
              <View style={[styles.underline, active && styles.underlineActive]} />
            </TouchableOpacity>
          );
        })}
      </View>
    ) : null}

    {/* Mirrors the Gallery slot so the tabs stay centred. */}
    <View style={styles.side} />
  </View>
);

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 10 },
  side: { minWidth: 72, alignItems: "center" },
  sideLabel: { alignSelf: "stretch", textAlign: "center", color: "#fff", fontSize: 11, fontFamily: "Inter_500Medium", marginTop: 4, ...iconShadow },
  thumb: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "#fff",
    backgroundColor: "rgba(0,0,0,0.35)",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  thumbImage: { width: "100%", height: "100%" },
  badge: {
    position: "absolute",
    right: -6,
    bottom: -6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: CAPTURE_YELLOW,
    alignItems: "center",
    justifyContent: "center",
  },
  tabs: { flexDirection: "row", gap: 28, paddingBottom: 6 },
  tab: { alignItems: "center" },
  tabText: { color: "rgba(255,255,255,0.55)", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  tabTextActive: { color: "#fff" },
  underline: { marginTop: 6, width: 44, height: 3, borderRadius: 2, backgroundColor: "transparent" },
  underlineActive: { backgroundColor: CAPTURE_YELLOW },
});

export default BottomTabs;
