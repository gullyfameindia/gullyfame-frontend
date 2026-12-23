import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import Slider from "@react-native-community/slider";
import * as FileSystem from "expo-file-system/legacy";

import type { EditorFilter } from "@/types/editor.types";
import { runFFmpeg, toFFmpegPath } from "../../utils/ffmpeg";
import { DEFAULT_FILTER_INTENSITY } from "./filterPresets";
import { FILTERS_CACHE_KEY, fetchFilters, type LibraryFilter } from "@/api/services/filterLibraryService";
import { useCachedList } from "@/hooks/useCachedList";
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

const ALL = "all";
const title = (c: string) => c.charAt(0).toUpperCase() + c.slice(1);

/**
 * Bottom sheet: the admin's filters (App Content > Filters) as live thumbnails of the user's own
 * frame, with category chips and an intensity slider. Changes apply instantly.
 */
const FilterSheet: React.FC<FilterSheetProps> = ({ mediaType, sourceUri, filter, onChange, onDone }) => {
  const [thumb, setThumb] = useState<string | null>(mediaType === "photo" ? sourceUri : null);
  const { items: filters, loading, error, reload } = useCachedList<LibraryFilter>(FILTERS_CACHE_KEY, fetchFilters);
  const [category, setCategory] = useState(ALL);
  const active = !!filter?.recipe;

  const categories = useMemo(() => [...new Set(filters.map((f) => f.category).filter(Boolean))], [filters]);
  const shown = category === ALL ? filters : filters.filter((f) => f.category === category);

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

  const choose = (f: LibraryFilter | null) => {
    if (!f) onChange(null);
    else onChange({ id: f.id, name: f.name, recipe: f.recipe, intensity: f.id === filter?.id ? filter.intensity : DEFAULT_FILTER_INTENSITY });
  };

  const tile = (key: string, label: string, selected: boolean, onPress: () => void, preview: EditorFilter | null) => (
    <TouchableOpacity key={key} style={styles.item} onPress={onPress} accessibilityLabel={`Filter ${label}`}>
      <View style={[styles.thumb, selected && styles.thumbSelected]}>
        {thumb ? (
          <FilteredMedia filter={preview}>
            <Image source={{ uri: thumb }} style={StyleSheet.absoluteFill} contentFit="cover" />
          </FilteredMedia>
        ) : (
          <ActivityIndicator color="#fff" />
        )}
      </View>
      <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );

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
          onValueChange={(intensity) => filter && onChange({ ...filter, intensity })}
          minimumTrackTintColor={ACCENT}
          maximumTrackTintColor="#3D2E1F"
          thumbTintColor={ACCENT}
          accessibilityLabel="Filter intensity"
        />
        <Text style={styles.sliderValue}>{Math.round((filter?.intensity ?? DEFAULT_FILTER_INTENSITY) * 100)}</Text>
      </View>

      {categories.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {[ALL, ...categories].map((c) => (
            <TouchableOpacity key={c} style={[styles.chip, category === c && styles.chipOn]} onPress={() => setCategory(c)}>
              <Text style={[styles.chipText, category === c && styles.chipTextOn]}>{c === ALL ? "All" : title(c)}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {loading && filters.length === 0 ? (
        <View style={styles.state}>
          <ActivityIndicator color="#fff" />
        </View>
      ) : error && filters.length === 0 ? (
        <TouchableOpacity style={styles.state} onPress={() => void reload()}>
          <Text style={styles.stateText}>{error}</Text>
          <Text style={styles.retry}>Tap to retry</Text>
        </TouchableOpacity>
      ) : filters.length === 0 ? (
        <View style={styles.state}>
          <Text style={styles.stateText}>No filters yet.</Text>
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {tile("none", "None", !filter, () => choose(null), null)}
          {shown.map((f) =>
            tile(f.id, f.name, f.id === filter?.id, () => choose(f), { id: f.id, recipe: f.recipe, intensity: DEFAULT_FILTER_INTENSITY })
          )}
        </ScrollView>
      )}
    </PanelSheet>
  );
};

const styles = StyleSheet.create({
  sliderRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16 },
  disabled: { opacity: 0.35 },
  sliderLabel: { color: "#E3D7C8", fontSize: 13, fontFamily: "Inter_600SemiBold", width: 64 },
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
  label: { color: "#E3D7C8", fontSize: 12, fontFamily: "Inter_500Medium", marginTop: 6 },
  labelSelected: { color: ACCENT, fontFamily: "Inter_700Bold" },
  chips: { paddingHorizontal: 16, gap: 8, paddingTop: 4 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: "#222" },
  chipOn: { backgroundColor: ACCENT },
  chipText: { color: "#E3D7C8", fontSize: 12, fontFamily: "Inter_600SemiBold" },
  chipTextOn: { color: "#000" },
  state: { height: 110, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  stateText: { color: "#E3D7C8", fontSize: 13, fontFamily: "Inter_500Medium", textAlign: "center" },
  retry: { color: ACCENT, fontSize: 13, fontFamily: "Inter_600SemiBold", marginTop: 6 },
});

export default FilterSheet;
