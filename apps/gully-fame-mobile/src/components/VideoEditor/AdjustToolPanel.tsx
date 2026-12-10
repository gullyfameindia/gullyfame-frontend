import { useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Slider from "@react-native-community/slider";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { panel } from "./PanelSheet";
import { EDITOR_ACCENT } from "./editorTheme";

export interface VideoAdjustments {
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  saturation: number; // -100 to 100
  exposure: number; // -100 to 100
  temperature: number; // -100 to 100 (cool to warm)
  vignette: number; // 0 to 100
  sharpen: number; // 0 to 100
}

interface AdjustToolPanelProps {
  onClose: () => void;
  onAdjustmentsChange: (adjustments: VideoAdjustments) => void;
  initialAdjustments?: VideoAdjustments;
}

const DEFAULT_ADJUSTMENTS: VideoAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  temperature: 0,
  vignette: 0,
  sharpen: 0,
};

const ADJUSTMENT_CONFIGS = [
  {
    key: "brightness" as keyof VideoAdjustments,
    label: "Brightness",
    icon: "sunny",
    min: -100,
    max: 100,
    step: 1,
  },
  {
    key: "contrast" as keyof VideoAdjustments,
    label: "Contrast",
    icon: "contrast",
    min: -100,
    max: 100,
    step: 1,
  },
  {
    key: "saturation" as keyof VideoAdjustments,
    label: "Saturation",
    icon: "color-palette",
    min: -100,
    max: 100,
    step: 1,
  },
  {
    key: "exposure" as keyof VideoAdjustments,
    label: "Exposure",
    icon: "bulb",
    min: -100,
    max: 100,
    step: 1,
  },
  {
    key: "temperature" as keyof VideoAdjustments,
    label: "Temperature",
    icon: "thermometer",
    min: -100,
    max: 100,
    step: 1,
  },
  {
    key: "vignette" as keyof VideoAdjustments,
    label: "Vignette",
    icon: "ellipse",
    min: 0,
    max: 100,
    step: 1,
  },
  {
    key: "sharpen" as keyof VideoAdjustments,
    label: "Sharpen",
    icon: "radio-button-on",
    min: 0,
    max: 100,
    step: 1,
  },
];

type AdjustKey = keyof VideoAdjustments;

/**
 * A short strip, so the video above stays visible while you drag: pick a setting from the
 * icon row, then drag its one slider. Changes show on the preview straight away.
 */
export default function AdjustToolPanel({
  onClose,
  onAdjustmentsChange,
  initialAdjustments = DEFAULT_ADJUSTMENTS,
}: AdjustToolPanelProps) {
  const insets = useSafeAreaInsets();
  const [adjustments, setAdjustments] = useState<VideoAdjustments>(initialAdjustments);
  const [activeKey, setActiveKey] = useState<AdjustKey>("brightness");

  const apply = (next: VideoAdjustments) => {
    setAdjustments(next);
    onAdjustmentsChange(next);
  };
  const config = ADJUSTMENT_CONFIGS.find((c) => c.key === activeKey) ?? ADJUSTMENT_CONFIGS[0];
  const value = adjustments[config.key];
  const changed = (key: AdjustKey) => adjustments[key] !== DEFAULT_ADJUSTMENTS[key];
  const anyChanged = ADJUSTMENT_CONFIGS.some((c) => changed(c.key));
  const signed = (v: number, min: number) => `${v > 0 && min < 0 ? "+" : ""}${v}`;

  return (
    <View style={[panel.container, styles.sheet, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {/* Selected setting, its value, reset, and Done */}
      <View style={styles.topRow}>
        <Text style={styles.name}>{config.label}</Text>
        <Text style={[styles.value, changed(config.key) && styles.valueChanged]}>{signed(value, config.min)}</Text>
        {changed(config.key) && (
          <TouchableOpacity
            onPress={() => apply({ ...adjustments, [config.key]: DEFAULT_ADJUSTMENTS[config.key] })}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Reset ${config.label}`}
          >
            <Ionicons name="refresh" size={16} color={EDITOR_ACCENT} />
          </TouchableOpacity>
        )}
        <View style={styles.flex} />
        {anyChanged && (
          <TouchableOpacity onPress={() => apply(DEFAULT_ADJUSTMENTS)} hitSlop={8} accessibilityRole="button" style={styles.resetAll}>
            <Text style={styles.resetAllText}>Reset all</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={panel.headerAction} onPress={onClose} accessibilityRole="button">
          <Text style={panel.headerActionText}>Done</Text>
        </TouchableOpacity>
      </View>

      <Slider
        key={config.key}
        style={styles.slider}
        minimumValue={config.min}
        maximumValue={config.max}
        step={config.step}
        value={value}
        onValueChange={(v) => apply({ ...adjustments, [config.key]: Math.round(v) })}
        minimumTrackTintColor={EDITOR_ACCENT}
        maximumTrackTintColor="#3A3A3A"
        thumbTintColor={EDITOR_ACCENT}
        accessibilityLabel={config.label}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tools} style={styles.toolsScroll}>
        {ADJUSTMENT_CONFIGS.map((c) => {
          const on = c.key === activeKey;
          const has = changed(c.key);
          return (
            <TouchableOpacity
              key={c.key}
              style={styles.tool}
              onPress={() => setActiveKey(c.key)}
              accessibilityRole="button"
              accessibilityLabel={`${c.label}${has ? `, ${signed(adjustments[c.key], c.min)}` : ""}`}
              accessibilityState={{ selected: on }}
            >
              <View style={[styles.toolIcon, on && styles.toolIconOn]}>
                <Ionicons name={c.icon as any} size={18} color={on ? "#000" : has ? EDITOR_ACCENT : "#fff"} />
              </View>
              <Text style={[styles.toolLabel, on && styles.toolLabelOn]} numberOfLines={1}>
                {c.label}
              </Text>
              <View style={[styles.dot, !has && styles.dotHidden]} />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingTop: 12 },
  topRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 },
  name: { color: "#fff", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  value: { color: "#8A8F90", fontSize: 15, fontFamily: "Inter_600SemiBold", fontVariant: ["tabular-nums"], minWidth: 36 },
  valueChanged: { color: EDITOR_ACCENT },
  flex: { flex: 1 },
  resetAll: { paddingHorizontal: 6 },
  resetAllText: { color: "#CAD7D8", fontSize: 13, fontFamily: "Inter_500Medium" },
  slider: { marginHorizontal: 8, height: 36 },
  toolsScroll: { flexGrow: 0 },
  tools: { paddingHorizontal: 10, gap: 2 },
  tool: { width: 66, alignItems: "center" },
  toolIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#252525",
  },
  toolIconOn: { backgroundColor: EDITOR_ACCENT },
  toolLabel: { color: "#B8C0C1", fontSize: 11, fontFamily: "Inter_500Medium", marginTop: 4 },
  toolLabelOn: { color: EDITOR_ACCENT, fontFamily: "Inter_600SemiBold" },
  dot: { width: 4, height: 4, borderRadius: 2, marginTop: 3, backgroundColor: EDITOR_ACCENT },
  dotHidden: { backgroundColor: "transparent" },
});
