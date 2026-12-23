import { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Image, FlatList, useWindowDimensions } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { listStickers, type Sticker } from "@/api/services/stickerEmojiService";
import { SkeletonGrid } from "@/components/Skeleton/Skeleton";
import PanelSheet, { panel } from "./PanelSheet";
import { ALL, filterSounds as filterByCategoryAndName, formatSeconds, soundCategories as categoriesOf } from "./soundFXFilter";

export interface StickerItem {
  id: string;
  name: string;
  imageUrl: string;
  category: string;
  x: number; // Position (0-1 relative)
  y: number;
  scale: number;
  rotation: number;
  startTime: number;
  endTime: number;
}

interface StickersToolPanelProps {
  onClose: () => void;
  onAddSticker: (sticker: Omit<StickerItem, "id">) => void;
  currentTime: number;
  videoDuration: number;
}

const COLUMNS = 4;
const GAP = 10;

type LoadResult = { stickers: Sticker[]; error: string | null };

export default function StickersToolPanel({ onClose, onAddSticker, currentTime, videoDuration }: StickersToolPanelProps) {
  const { width } = useWindowDimensions();
  const cell = Math.floor((width - 32 - GAP * (COLUMNS - 1)) / COLUMNS);

  const [stickers, setStickers] = useState<Sticker[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(ALL);

  // The backend returns every sticker in one call; category and search filter on the device.
  const applyResult = useCallback((r: LoadResult) => {
    setStickers(r.stickers);
    setError(r.error);
    setLoading(false);
  }, []);
  useEffect(() => {
    let alive = true;
    loadStickers().then((r) => alive && applyResult(r));
    return () => {
      alive = false;
    };
  }, [applyResult]);
  const retry = () => {
    setLoading(true);
    setError(null);
    loadStickers().then(applyResult);
  };

  const categories = useMemo(() => categoriesOf(stickers), [stickers]);
  const visible = useMemo(() => filterByCategoryAndName(stickers, category, query), [stickers, category, query]);

  const add = (sticker: Sticker) =>
    onAddSticker({
      name: sticker.name,
      imageUrl: sticker.url,
      category: sticker.category,
      x: 0.5,
      y: 0.5,
      scale: 1.0,
      rotation: 0,
      startTime: currentTime,
      endTime: Math.min(currentTime + 3, videoDuration),
    });

  return (
    <PanelSheet
      title="Stickers"
      subtitle={`Tap one to add it at ${formatSeconds(currentTime)}. Drag, pinch or rotate it on the video.`}
      onClose={onClose}
      padded={false}
    >
      <View style={styles.search}>
        <Ionicons name="search" size={18} color="#95836F" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search stickers"
          placeholderTextColor="#95836F"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => setQuery("")} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={18} color="#95836F" />
          </TouchableOpacity>
        )}
      </View>

      {categories.length > 2 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} contentContainerStyle={styles.chips}>
          {categories.map((c) => {
            const on = c === category;
            return (
              <TouchableOpacity
                key={c}
                style={[panel.chip, on && panel.chipOn]}
                onPress={() => setCategory(c)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[panel.chipText, on && panel.chipTextOn]}>{c}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {loading ? (
        <SkeletonGrid count={8} columns={COLUMNS} aspectRatio={1} gap={GAP} style={{ padding: 16 }} />
      ) : error && stickers.length === 0 ? (
        <View style={styles.center}>
          <MaterialCommunityIcons name="wifi-off" size={40} color="#95836F" />
          <Text style={styles.centerText}>{error}</Text>
          <TouchableOpacity style={[panel.secondaryButton, styles.retry]} onPress={retry} accessibilityRole="button">
            <Text style={panel.secondaryButtonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          key={COLUMNS}
          data={visible}
          numColumns={COLUMNS}
          keyExtractor={(s) => s.id}
          style={styles.grid}
          contentContainerStyle={visible.length === 0 ? styles.center : styles.gridContent}
          columnWrapperStyle={visible.length > 0 ? styles.gridRow : undefined}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.cell, { width: cell, height: cell }]}
              onPress={() => add(item)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Add ${item.name} sticker`}
            >
              <Image source={{ uri: item.url }} style={styles.image} resizeMode="contain" />
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <>
              <Ionicons name="happy-outline" size={40} color="#95836F" />
              <Text style={styles.centerText}>{query ? `No stickers match “${query.trim()}”` : "No stickers yet"}</Text>
            </>
          }
        />
      )}
    </PanelSheet>
  );
}

async function loadStickers(): Promise<LoadResult> {
  try {
    const result = await listStickers();
    if (result.success && result.data) return { stickers: result.data.filter((s) => s.isActive && s.url), error: null };
    return { stickers: [], error: "Couldn't load stickers. Check your internet connection." };
  } catch {
    return { stickers: [], error: "Couldn't load stickers. Check your internet connection." };
  }
}

const styles = StyleSheet.create({
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#2F2318",
    borderWidth: 1,
    borderColor: "#3D2E1F",
  },
  searchInput: { flex: 1, color: "#fff", fontSize: 14, fontFamily: "Inter_400Regular", paddingVertical: 0 },
  chipsScroll: { flexGrow: 0, marginTop: 10 },
  chips: { paddingHorizontal: 16, gap: 8 },
  grid: { flex: 1, marginTop: 12 },
  gridContent: { paddingHorizontal: 16, paddingBottom: 8, gap: GAP },
  gridRow: { gap: GAP },
  cell: { borderRadius: 12, padding: 8, backgroundColor: "#241A11", borderWidth: 1, borderColor: "#2F2318" },
  image: { width: "100%", height: "100%" },
  center: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 24 },
  centerText: { color: "#BBAA96", fontSize: 14, fontFamily: "Inter_500Medium", textAlign: "center" },
  retry: { height: 40, paddingHorizontal: 20 },
});
