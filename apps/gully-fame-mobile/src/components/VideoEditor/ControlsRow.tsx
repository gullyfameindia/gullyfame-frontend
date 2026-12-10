import React, { useMemo } from "react";
import { View, StyleSheet, TouchableOpacity, Text } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";

interface ControlsRowProps {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  canUndo: boolean;
  canRedo: boolean;
  onPlayPress: () => void;
  onUndoPress: () => void;
  onRedoPress: () => void;
}

const ControlsRow: React.FC<ControlsRowProps> = ({
  isPlaying,
  currentTime,
  duration,
  canUndo,
  canRedo,
  onPlayPress,
  onUndoPress,
  onRedoPress,
}) => {
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const currentTimeStr = useMemo(() => formatTime(currentTime), [currentTime]);
  const durationStr = useMemo(() => formatTime(duration), [duration]);

  return (
    <View style={styles.container}>
      {/* Left: where you are / how long the video is. Fixed-width digits so the text never jumps. */}
      <View style={styles.side}>
        <Text style={styles.time} numberOfLines={1}>
          {currentTimeStr}
          <Text style={styles.total}> / {durationStr}</Text>
        </Text>
      </View>

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? "Pause" : "Play"}
        style={styles.playButton}
        onPress={onPlayPress}
        activeOpacity={0.8}
      >
        <MaterialIcons name={isPlaying ? "pause" : "play-arrow"} size={26} color="#000" />
      </TouchableOpacity>

      <View style={[styles.side, styles.right]}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Undo"
          hitSlop={8}
          style={[styles.iconButton, !canUndo && styles.disabled]}
          onPress={onUndoPress}
          disabled={!canUndo}
        >
          <MaterialIcons name="undo" size={22} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Redo"
          hitSlop={8}
          style={[styles.iconButton, !canRedo && styles.disabled]}
          onPress={onRedoPress}
          disabled={!canRedo}
        >
          <MaterialIcons name="redo" size={22} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#000",
  },
  side: { flex: 1, flexDirection: "row", alignItems: "center" },
  right: { justifyContent: "flex-end", gap: 4 },
  time: { color: "#fff", fontSize: 13, fontFamily: "Inter_600SemiBold", fontVariant: ["tabular-nums"] },
  total: { color: "#7C8283", fontFamily: "Inter_400Regular" },
  playButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
  },
  iconButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.3 },
});

export default ControlsRow;
