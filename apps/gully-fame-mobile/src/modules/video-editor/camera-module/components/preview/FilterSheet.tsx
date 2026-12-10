import React, { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import Slider from "@react-native-community/slider";
import * as FileSystem from "expo-file-system/legacy";

import type { EditorFilter } from "@/types/editor.types";
import { runFFmpeg, toFFmpegPath } from "../../utils/ffmpeg";
import { DEFAULT_FILTER_INTENSITY, FILTERS } from "./filterPresets";
import { FilteredMedia, type PreviewMediaType } from "./PreviewMedia";
import PanelSheet from "@/components/VideoEditor/PanelSheet";
import { EDITOR_ACCENT } from "@/components/VideoEditor/editorTheme";

interface FilterSheetProps {
  mediaType: PreviewMediaType;
  /** First clip (video) or the photo, used for the preset thumbnails. */
  sourceUri: string;
  filter: EditorFilter | null;
  /** Unused: the sheet handles the safe area itself. Kept so callers needn't change. */
  bottomInset?: number;
  onChange: (filter: EditorFilter | null) => void;
  onDone: () => void;
}

const ACCENT = EDITOR_ACCENT;

/** One small frame of a video for the preset thumbnails. */
async function videoThumbnail(uri: string): Promise<string> {
  const out = toFFmpegPath(`${FileSystem.cacheDirectory}filter_thumb_${Date.now()}.jpg`);
  await runFFmpeg(["-i", toFFmpegPath(uri), "-frames:v", "1", "-update", "1", "-vf", "scale=-2:240", "-q:v", "4", "-y", out], "filter thumbnail");
  return `file://${out}`;
}

/** Bottom sheet: preset strip with live thumbnails and an intensity slider. Changes apply instantly. */
const FilterSheet: React.FC<FilterSheetProps> = ({ mediaType, sourceUri, filter, onChange, onDone }) => {
  const [thumb, setThumb] = useState<string | null>(mediaType === "photo" ? sourceUri : null);
  const selectedId = filter?.id ?? "normal";
  const active = !!filter && filter.id !== "normal";

  useEffect(() => {
    if (mediaType === "photo") return;
    let cancelled = false;
    videoThumbnail(sourceUri)
      .then((uri) => !cancelled && setThumb(uri))
      .catch(() => {}); // runFFmpeg already logged it; the strip still works without pictures.
    return () => {
      cancelled = true;
    };
  }, [mediaType, sourceUri]);

  const choose = (id: string) => {
    if (id === "normal") onChange(null);
    else onChange({ id, intensity: id === filter?.id ? filter.intensity : DEFAULT_FILTER_INTENSITY });
  };

  return (
    <PanelSheet
      title="Filters"
      subtitle={active ? "Drag to make the look stronger or softer." : "Pick a look. It applies straight away."}
      onClose={onDone}
      height="auto"
      padded={false}
      headerAction={{ label: "Done", onPress: onDone }}
    >
      <View style={[styles.sliderRow, !active && styles.disabled]} pointerEvents={active ? "auto" : "none"}>
        <Text style={styles.sliderLabel}>Intensity</Text>
        <Slider
          style={styles.slider}
          minimumValue={0}
          maximumValue={1}
          value={filter?.intensity ?? DEFAULT_FILTER_INTENSITY}
          onValueChange={(intensity) => filter && onChange({ id: filter.id, intensity })}
          minimumTrackTintColor={ACCENT}
          maximumTrackTintColor="#3A3A3A"
          thumbTintColor={ACCENT}
          accessibilityLabel="Filter intensity"
        />
        <Text style={styles.sliderValue}>{Math.round((filter?.intensity ?? DEFAULT_FILTER_INTENSITY) * 100)}</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {FILTERS.map((preset) => {
          const selected = preset.id === selectedId;
          return (
            <TouchableOpacity key={preset.id} style={styles.item} onPress={() => choose(preset.id)} accessibilityLabel={`Filter ${preset.label}`}>
              <View style={[styles.thumb, selected && styles.thumbSelected]}>
                {thumb ? (
                  <FilteredMedia filter={{ id: preset.id, intensity: DEFAULT_FILTER_INTENSITY }}>
                    <Image source={{ uri: thumb }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  </FilteredMedia>
                ) : (
                  <ActivityIndicator color="#fff" />
                )}
              </View>
              <Text style={[styles.label, selected && styles.labelSelected]}>{preset.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </PanelSheet>
  );
};

const styles = StyleSheet.create({
  sliderRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16 },
  disabled: { opacity: 0.35 },
  sliderLabel: { color: "#CAD7D8", fontSize: 13, fontFamily: "Inter_600SemiBold", width: 64 },
  slider: { flex: 1, height: 36 },
  sliderValue: { color: "#fff", fontSize: 13, fontFamily: "Inter_600SemiBold", width: 32, textAlign: "right", fontVariant: ["tabular-nums"] },
  strip: { paddingHorizontal: 16, gap: 10, paddingTop: 8 },
  item: { alignItems: "center", width: 64 },
  thumb: {
    width: 62,
    height: 84,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#222",
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  thumbSelected: { borderColor: ACCENT },
  label: { color: "#CAD7D8", fontSize: 12, fontFamily: "Inter_500Medium", marginTop: 6 },
  labelSelected: { color: ACCENT, fontFamily: "Inter_700Bold" },
});

export default FilterSheet;
