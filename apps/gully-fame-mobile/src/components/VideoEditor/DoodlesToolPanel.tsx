import { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import PanelSheet, { panel } from "./PanelSheet";
import { EDITOR_ACCENT } from "./editorTheme";
import { useEditorConfig } from "@/hooks/useEditorConfig";
import { formatSeconds } from "./soundFXFilter";

export interface DoodlePath {
  id: string;
  points: { x: number; y: number }[];
  color: string;
  width: number;
  timestamp: number; // When this doodle appears in video
  duration: number; // How long it stays visible
}

export interface DoodleState {
  paths: DoodlePath[];
  isDrawing: boolean;
  currentColor: string;
  currentWidth: number;
}

interface DoodlesToolPanelProps {
  onClose: () => void;
  onDoodlesChange: (doodles: DoodlePath[]) => void;
  currentTime: number;
  videoDuration: number;
  initialDoodles?: DoodlePath[];
  isDrawingMode?: boolean;
  onDrawingModeChange?: (mode: boolean) => void;
  brushColor?: string;
  onBrushColorChange?: (color: string) => void;
  brushSize?: number;
  onBrushSizeChange?: (size: number) => void;
  /** How long each new stroke stays on screen, in seconds (0 = until the end). */
  duration?: number;
  onDurationChange?: (seconds: number) => void;
}

const NO_DOODLES: DoodlePath[] = [];


const BRUSH_SIZES = [
  { label: "Thin", value: 2 },
  { label: "Medium", value: 5 },
  { label: "Thick", value: 10 },
  { label: "Wide", value: 20 },
];

/** Seconds each stroke stays visible; 0 = until the end of the video. */
const DURATIONS = [2, 3, 5, 10, 0];

/** Dark tick on light swatches so it stays visible. */
function isLight(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6;
}

export default function DoodlesToolPanel({
  onClose,
  onDoodlesChange,
  currentTime,
  initialDoodles = NO_DOODLES,
  isDrawingMode: externalDrawing,
  onDrawingModeChange,
  brushColor: externalColor,
  onBrushColorChange,
  brushSize: externalSize,
  onBrushSizeChange,
  duration: externalDuration,
  onDurationChange,
}: DoodlesToolPanelProps) {
  // Controlled by the editor when it passes a value, otherwise kept here.
  const [localDrawing, setLocalDrawing] = useState(false);
  // Brush colours come from the admin panel; the brush starts on the first one.
  const palette = useEditorConfig().draw.colors;
  const [localColor, setLocalColor] = useState<string>(palette[0] ?? EDITOR_ACCENT);
  const [localSize, setLocalSize] = useState(5);
  const [localDuration, setLocalDuration] = useState(3);
  const drawing = externalDrawing ?? localDrawing;
  const color = externalColor ?? localColor;
  const size = externalSize ?? localSize;
  const duration = externalDuration ?? localDuration;
  // The strokes live in the editor store, so Undo / Clear act on exactly what is drawn.
  const doodles = initialDoodles;

  const setDrawing = (on: boolean) => {
    setLocalDrawing(on);
    onDrawingModeChange?.(on);
  };
  const pickColor = (c: string) => {
    setLocalColor(c);
    onBrushColorChange?.(c);
  };
  const pickSize = (v: number) => {
    setLocalSize(v);
    onBrushSizeChange?.(v);
  };
  const pickDuration = (d: number) => {
    setLocalDuration(d);
    onDurationChange?.(d);
  };

  const undo = () => doodles.length > 0 && onDoodlesChange(doodles.slice(0, -1));
  const clearAll = () =>
    Alert.alert("Clear all drawings?", "This removes every drawing from the video.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: () => onDoodlesChange([]) },
    ]);

  const colors = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.colors} style={styles.noGrow}>
      {(palette.length > 0 ? palette : [color]).map((c) => {
        const on = c === color;
        return (
          <TouchableOpacity
            key={c}
            style={[styles.swatch, { backgroundColor: c }, on && styles.swatchOn]}
            onPress={() => pickColor(c)}
            accessibilityRole="button"
            accessibilityLabel={`Colour ${c}`}
            accessibilityState={{ selected: on }}
          >
            {on && <Ionicons name="checkmark" size={16} color={isLight(c) ? "#000" : "#fff"} />}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );

  const sizes = (
    <View style={styles.sizes}>
      {BRUSH_SIZES.map((b) => {
        const on = b.value === size;
        return (
          <TouchableOpacity
            key={b.value}
            style={[styles.size, on && panel.chipOn]}
            onPress={() => pickSize(b.value)}
            accessibilityRole="button"
            accessibilityLabel={`${b.label} brush`}
            accessibilityState={{ selected: on }}
          >
            <View style={[styles.dot, { width: Math.max(4, b.value), height: Math.max(4, b.value), backgroundColor: on ? color : "#BBAA96" }]} />
          </TouchableOpacity>
        );
      })}
      <View style={styles.flex} />
      <TouchableOpacity
        style={[styles.iconButton, doodles.length === 0 && panel.disabled]}
        onPress={undo}
        disabled={doodles.length === 0}
        accessibilityRole="button"
        accessibilityLabel="Undo last drawing"
      >
        <Ionicons name="arrow-undo" size={18} color="#fff" />
      </TouchableOpacity>
    </View>
  );

  // While drawing, the sheet shrinks so the video above has room for your finger.
  if (drawing) {
    return (
      <PanelSheet
        title="Drawing"
        subtitle="Draw on the video above."
        onClose={() => {
          setDrawing(false);
          onClose();
        }}
        height="27%"
        headerAction={{ label: "Done", onPress: () => setDrawing(false) }}
      >
        {colors}
        <View style={styles.gap} />
        {sizes}
      </PanelSheet>
    );
  }

  return (
    <PanelSheet title="Draw" subtitle={`Draw on your video from ${formatSeconds(currentTime)}.`} onClose={onClose} height="52%">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
        <Text style={panel.sectionLabel}>Colour</Text>
        {colors}

        <Text style={[panel.sectionLabel, styles.section]}>Brush</Text>
        {sizes}

        <Text style={[panel.sectionLabel, styles.section]}>Each drawing shows for</Text>
        <View style={styles.wrap}>
          {DURATIONS.map((d) => {
            const on = d === duration;
            return (
              <TouchableOpacity
                key={d}
                style={[panel.chip, on && panel.chipOn]}
                onPress={() => pickDuration(d)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[panel.chipText, on && panel.chipTextOn]}>{d === 0 ? "Until end" : `${d}s`}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {doodles.length > 0 && (
          <TouchableOpacity style={[panel.secondaryButton, styles.clear]} onPress={clearAll} accessibilityRole="button">
            <Ionicons name="trash-outline" size={18} color="#FF6B6B" />
            <Text style={[panel.secondaryButtonText, styles.clearText]}>Clear ({doodles.length})</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={[panel.primaryButton, styles.flex]} onPress={() => setDrawing(true)} accessibilityRole="button">
          <MaterialCommunityIcons name="gesture" size={20} color="#000" />
          <Text style={panel.primaryButtonText}>Start drawing</Text>
        </TouchableOpacity>
      </View>
    </PanelSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingBottom: 8 },
  section: { marginTop: 14 },
  noGrow: { flexGrow: 0 },
  colors: { gap: 10, paddingVertical: 2 },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#3D2E1F",
  },
  swatchOn: { borderColor: "#fff", transform: [{ scale: 1.08 }] },
  sizes: { flexDirection: "row", alignItems: "center", gap: 8 },
  size: {
    width: 44,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2F2318",
    borderWidth: 1,
    borderColor: "#3D2E1F",
  },
  dot: { borderRadius: 10 },
  iconButton: { width: 40, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "#2F2318" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gap: { height: 12 },
  flex: { flex: 1 },
  footer: { flexDirection: "row", gap: 10, paddingTop: 8 },
  clear: { paddingHorizontal: 16 },
  clearText: { color: "#FF6B6B" },
});
