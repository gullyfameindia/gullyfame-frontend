import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";

import { listSoundFX, type SoundEffect } from "@/api/services/soundFXService";
import { SkeletonList } from "@/components/Skeleton/Skeleton";
import { EDITOR_ACCENT } from "./editorTheme";
import PanelSheet from "./PanelSheet";
import { ALL, capitalize, filterSounds, formatSeconds, soundCategories } from "./soundFXFilter";

interface SoundFXToolPanelProps {
  onClose: () => void;
  onAddSoundFX: (soundFX: { id: string; name: string; url: string; duration: number }) => void;
  /** Where the sound will start on the timeline, in seconds. */
  currentTime: number;
}

/**
 * Sound FX library: loads the list once, filters by category and search on the phone,
 * previews a sound by tapping its row and adds it at the playhead.
 */
export default function SoundFXToolPanel({ onClose, onAddSoundFX, currentTime }: SoundFXToolPanelProps) {
  const [sounds, setSounds] = useState<SoundEffect[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(ALL);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [bufferingId, setBufferingId] = useState<string | null>(null);

  // One preview player at a time (expo-audio); released when the panel closes.
  const playerRef = useRef<AudioPlayer | null>(null);
  const stopPreview = useCallback(() => {
    try {
      playerRef.current?.pause();
      playerRef.current?.release();
    } catch {
      // Already released.
    }
    playerRef.current = null;
    setPreviewingId(null);
    setBufferingId(null);
  }, []);
  useEffect(
    () => () => {
      try {
        playerRef.current?.release();
      } catch {
        // Already released.
      }
    },
    []
  );

  // Loads the whole list once; category and search filter it on the phone.
  const applyResult = useCallback((result: Awaited<ReturnType<typeof listSoundFX>>) => {
    if (result.success && result.data) {
      setSounds(result.data.filter((s) => s.isActive && !!s.audioUrl));
      setError(null);
    } else {
      setError(result.message || "Couldn't load sound effects.");
    }
    setLoading(false);
  }, []);
  useEffect(() => {
    let alive = true;
    listSoundFX().then((result) => {
      if (alive) applyResult(result);
    });
    return () => {
      alive = false;
    };
  }, [applyResult]);
  const retry = () => {
    setLoading(true);
    setError(null);
    listSoundFX().then(applyResult);
  };

  const categories = useMemo(() => soundCategories(sounds), [sounds]);
  const visible = useMemo(() => filterSounds(sounds, category, query), [sounds, category, query]);

  const togglePreview = (sfx: SoundEffect) => {
    const wasPlaying = previewingId === sfx._id;
    stopPreview();
    if (wasPlaying) return;
    try {
      const player = createAudioPlayer({ uri: sfx.audioUrl });
      player.volume = 0.8;
      player.addListener("playbackStatusUpdate", (status) => {
        if (playerRef.current !== player) return;
        if (status.isLoaded) setBufferingId(null);
        if (status.didJustFinish) stopPreview();
      });
      playerRef.current = player;
      setPreviewingId(sfx._id);
      setBufferingId(sfx._id);
      player.play();
    } catch {
      stopPreview();
      setError("Couldn't play this sound. Check your internet connection.");
    }
  };

  const add = (sfx: SoundEffect) => {
    stopPreview();
    onAddSoundFX({ id: sfx._id, name: sfx.name, url: sfx.audioUrl, duration: sfx.duration });
  };

  const renderSound = ({ item }: { item: SoundEffect }) => {
    const playing = previewingId === item._id;
    const buffering = bufferingId === item._id;
    return (
      <TouchableOpacity
        style={[styles.row, playing && styles.rowPlaying]}
        onPress={() => togglePreview(item)}
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${formatSeconds(item.duration)}. ${playing ? "Stop preview" : "Play preview"}`}
      >
        <View style={[styles.playIcon, playing && styles.playIconOn]}>
          {buffering ? (
            <ActivityIndicator size="small" color={EDITOR_ACCENT} />
          ) : (
            <Ionicons name={playing ? "pause" : "play"} size={18} color={playing ? "#000" : EDITOR_ACCENT} />
          )}
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {capitalize(item.category)} · {formatSeconds(item.duration)}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => add(item)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Add ${item.name}`}
        >
          <Ionicons name="add" size={18} color="#000" />
          <Text style={styles.addText}>Add</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  return (
    <PanelSheet
      title="Sound FX"
      subtitle={`Tap a sound to hear it. Adds at ${formatSeconds(currentTime)}.`}
      onClose={onClose}
      padded={false}
    >
      <View style={styles.search}>
        <Ionicons name="search" size={18} color="#95836F" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search sounds"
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
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => setCategory(c)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{c}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {loading ? (
        <SkeletonList rows={6} avatarSize={40} avatarRadius={20} trailing style={{ paddingHorizontal: 16 }} />
      ) : error && sounds.length === 0 ? (
        <View style={styles.center}>
          <MaterialCommunityIcons name="wifi-off" size={40} color="#95836F" />
          <Text style={styles.centerText}>{error}</Text>
          <TouchableOpacity style={styles.retry} onPress={retry} accessibilityRole="button">
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(s) => s._id}
          renderItem={renderSound}
          style={styles.list}
          contentContainerStyle={visible.length === 0 ? styles.center : styles.listContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={error ? <Text style={styles.inlineError}>{error}</Text> : null}
          ListEmptyComponent={
            <>
              <MaterialCommunityIcons name="volume-off" size={40} color="#95836F" />
              <Text style={styles.centerText}>{query ? `No sounds match “${query.trim()}”` : "No sound effects yet"}</Text>
            </>
          }
        />
      )}

      <Text style={styles.hint}>After adding, tap it on the timeline to change its volume, fades or voice effect.</Text>
    </PanelSheet>
  );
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
  chip: { paddingHorizontal: 14, height: 32, borderRadius: 16, justifyContent: "center", backgroundColor: "#2F2318", borderWidth: 1, borderColor: "#3D2E1F" },
  chipOn: { borderColor: EDITOR_ACCENT, backgroundColor: "rgba(236,154,21,0.15)" },
  chipText: { color: "#E3D7C8", fontSize: 13, fontFamily: "Inter_500Medium" },
  chipTextOn: { color: EDITOR_ACCENT, fontFamily: "Inter_600SemiBold" },
  list: { flex: 1, marginTop: 10 },
  listContent: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 12,
    backgroundColor: "#241A11",
    borderWidth: 1,
    borderColor: "#2F2318",
  },
  rowPlaying: { borderColor: EDITOR_ACCENT, backgroundColor: "rgba(236,154,21,0.08)" },
  playIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(236,154,21,0.15)",
  },
  playIconOn: { backgroundColor: EDITOR_ACCENT },
  info: { flex: 1 },
  name: { color: "#fff", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  meta: { color: "#BBAA96", fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    backgroundColor: EDITOR_ACCENT,
  },
  addText: { color: "#000", fontSize: 13, fontFamily: "Inter_700Bold" },
  center: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, gap: 10 },
  centerText: { color: "#BBAA96", fontSize: 14, fontFamily: "Inter_500Medium", textAlign: "center" },
  retry: { paddingHorizontal: 20, height: 40, borderRadius: 12, justifyContent: "center", backgroundColor: EDITOR_ACCENT },
  retryText: { color: "#000", fontSize: 14, fontFamily: "Inter_700Bold" },
  inlineError: { color: "#F87171", fontSize: 13, fontFamily: "Inter_500Medium", marginBottom: 4 },
  hint: { color: "#95836F", fontSize: 12, fontFamily: "Inter_400Regular", paddingHorizontal: 16, paddingTop: 8 },
});
