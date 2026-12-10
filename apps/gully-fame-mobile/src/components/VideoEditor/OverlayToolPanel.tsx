import { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { showPermissionSettingsAlert } from "@/utils/permissionSettings";
import PanelSheet, { panel } from "./PanelSheet";
import { formatSeconds } from "./soundFXFilter";

export interface OverlayItem {
  id: string;
  type: "image" | "video";
  uri: string;
  x: number; // Position (0-1 relative)
  y: number;
  width: number; // Size (0-1 relative)
  height: number;
  rotation: number;
  opacity: number; // 0-1
  startTime: number;
  endTime: number;
  blendMode: "normal" | "multiply" | "screen" | "overlay";
}

interface OverlayToolPanelProps {
  onClose: () => void;
  onAddOverlay: (overlay: Omit<OverlayItem, "id">) => void;
  currentTime: number;
  videoDuration: number;
  existingOverlays?: OverlayItem[];
}


/** How long the image stays on screen. null = until the end of the video. */
const DURATIONS: (number | null)[] = [2, 3, 5, 10, null];

export default function OverlayToolPanel({ onClose, onAddOverlay, currentTime, videoDuration }: OverlayToolPanelProps) {
  const [picking, setPicking] = useState(false);
  const [duration, setDuration] = useState<number | null>(3);
  const [error, setError] = useState<string | null>(null);

  const remaining = Math.max(0.5, videoDuration - currentTime);

  const pickImage = async () => {
    setError(null);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        if (!permission.canAskAgain) showPermissionSettingsAlert("Photo library access");
        else setError("Allow photo access to add an image.");
        return;
      }
      setPicking(true);
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: false, quality: 1 });
      const asset = !result.canceled ? result.assets[0] : undefined;
      if (!asset) return;
      onAddOverlay({
        type: "image",
        uri: asset.uri,
        x: 0.5,
        y: 0.5,
        width: 0.5,
        height: 0.5,
        rotation: 0,
        // Overlays are placed fully opaque with a normal blend (the export draws them as image layers).
        opacity: 1,
        startTime: currentTime,
        endTime: duration === null ? videoDuration : Math.min(currentTime + duration, videoDuration),
        blendMode: "normal",
      });
    } catch {
      setError("Couldn't open your photos. Please try again.");
    } finally {
      setPicking(false);
    }
  };

  return (
    <PanelSheet
      title="Overlay"
      subtitle={`Put a photo on top of your video from ${formatSeconds(currentTime)}.`}
      onClose={onClose}
      height="42%"
    >
      <Text style={panel.sectionLabel}>Show it for</Text>
      <View style={styles.chips}>
        {DURATIONS.map((d) => {
          const tooLong = d !== null && d > remaining + 0.01 && d !== DURATIONS[0];
          const on = d === duration;
          return (
            <TouchableOpacity
              key={String(d)}
              style={[panel.chip, on && panel.chipOn, tooLong && panel.disabled]}
              onPress={() => setDuration(d)}
              disabled={tooLong}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: tooLong }}
            >
              <Text style={[panel.chipText, on && panel.chipTextOn]}>{d === null ? "Until end" : `${d}s`}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.spacer} />

      {error ? <Text style={[panel.errorText, styles.message]}>{error}</Text> : null}
      <TouchableOpacity
        style={[panel.primaryButton, picking && panel.disabled]}
        onPress={pickImage}
        disabled={picking}
        accessibilityRole="button"
      >
        {picking ? (
          <ActivityIndicator size="small" color="#000" />
        ) : (
          <>
            <Ionicons name="image-outline" size={20} color="#000" />
            <Text style={panel.primaryButtonText}>Choose a photo</Text>
          </>
        )}
      </TouchableOpacity>
      <Text style={panel.hint}>Then drag to move it, pinch to resize or rotate. Tap it on the timeline to change timing.</Text>
    </PanelSheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  spacer: { flex: 1, minHeight: 16 },
  message: { marginBottom: 10 },
});
