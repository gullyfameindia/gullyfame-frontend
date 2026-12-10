import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";

import ControlsRow from "./ControlsRow";
import ClipItem from "./ClipItem";
import { clipLength } from "./useClipSequence";
import { TIMELINE_HEIGHT } from "./editorTheme";
import type { AudioTrack, Clip, Overlay } from "@/types/editor.types";

export type LayerKind = "text" | "sticker" | "doodle" | "caption";

/** A text, sticker, doodle or caption shown as a block on the overlay row. */
export interface TimelineLayer {
  id: string;
  kind: LayerKind;
  label: string;
  startTime: number;
  endTime: number;
}

const LAYER_ICON: Record<LayerKind, string> = {
  text: "format-text",
  sticker: "sticker-emoji",
  doodle: "draw",
  caption: "closed-caption-outline",
};

/** Timeline scale: one second of media is this many dp wide (one thumbnail tile). */
export const PX_PER_SECOND = 48;
const RULER_ROW = 18;
const OVERLAY_ROW = 32;
const VIDEO_ROW = 60;
const AUDIO_ROW = 32;
const ROW_GAP = 6;

/** Block colours: a tinted fill, a stronger edge and a light label colour per kind. */
const tone = (rgb: string, fg: string) => ({ fill: `rgba(${rgb},0.22)`, edge: `rgba(${rgb},0.6)`, fg });
const LAYER_TONE: Record<LayerKind, ReturnType<typeof tone>> = {
  text: tone("236,154,21", "#F5C26B"),
  sticker: tone("191,90,242", "#DDA8FA"),
  doodle: tone("0,199,190", "#7FE3DC"),
  caption: tone("94,92,230", "#B4B3FF"),
};
const AUDIO_TONE = {
  music: tone("48,209,88", "#8BE7A4"),
  voice: tone("100,210,255", "#A6E4FF"),
  sfx: tone("255,55,95", "#FF9AB0"),
};

interface TimelineContainerProps {
  clips: Clip[];
  overlays: Overlay[];
  audioTracks: AudioTrack[];
  layers: TimelineLayer[];
  currentTime: number;
  isPlaying: boolean;
  selectedItemId: string | null;
  canUndo: boolean;
  canRedo: boolean;
  onAddClip: () => void;
  onSelectClip: (clipId: string) => void;
  onDeleteClip: (clipId: string) => void;
  onSelectOverlay: (overlayId: string) => void;
  onDeleteOverlay: (overlayId: string) => void;
  onSelectAudio: (trackId: string) => void;
  onDeleteAudio: (trackId: string) => void;
  onSelectLayer: (id: string) => void;
  onDeleteLayer: (id: string, kind: LayerKind) => void;
  onPlayPress: () => void;
  onUndoPress: () => void;
  onRedoPress: () => void;
  /** The user dragged the timeline to this time (seconds). */
  onTimeChange: (time: number) => void;
  /** The user started dragging the timeline (playback should pause). */
  onScrubStart?: () => void;
  /** Shortcuts shown in an empty text / audio row. */
  onAddText?: () => void;
  onAddAudio?: () => void;
}

const audioKind = (track: AudioTrack): keyof typeof AUDIO_TONE =>
  track.id.startsWith("voice-") ? "voice" : track.id.startsWith("soundfx-") ? "sfx" : "music";

const audioLength = (track: AudioTrack) => {
  const end = track.trimEnd || track.originalDuration || track.duration;
  return Math.max(0, end - (track.trimStart || 0));
};

/**
 * Timeline: ONE horizontal scroll view holds every track, so all blocks share
 * the same time axis. Time 0 sits under the centre playhead; scrolling the content by x
 * means time x / PX_PER_SECOND.
 */
const TimelineContainer: React.FC<TimelineContainerProps> = ({
  clips,
  overlays,
  audioTracks,
  layers,
  currentTime,
  isPlaying,
  selectedItemId,
  canUndo,
  canRedo,
  onAddClip,
  onSelectClip,
  onDeleteClip,
  onSelectOverlay,
  onDeleteOverlay,
  onSelectAudio,
  onDeleteAudio,
  onSelectLayer,
  onDeleteLayer,
  onPlayPress,
  onUndoPress,
  onRedoPress,
  onTimeChange,
  onScrubStart,
  onAddText,
  onAddAudio,
}) => {
  const { width: screenWidth } = useWindowDimensions();
  const half = screenWidth / 2;
  const scrollRef = useRef<ScrollView>(null);
  const userScrolling = useRef(false);

  const clipLayout = useMemo(() => {
    let x = 0;
    return clips.map((clip) => {
      const width = clipLength(clip) * PX_PER_SECOND;
      const block = { clip, left: x, width };
      x += width;
      return block;
    });
  }, [clips]);
  const totalDuration = clips.reduce((sum, clip) => sum + clipLength(clip), 0);
  const tracksWidth = totalDuration * PX_PER_SECOND;
  // A label every second (every 2 s / 5 s on longer videos so they don't crowd).
  const rulerStep = totalDuration > 60 ? 5 : totalDuration > 20 ? 2 : 1;
  const rulerMarks = Array.from({ length: Math.floor(totalDuration / rulerStep) + 1 }, (_, i) => i * rulerStep);
  const placeholderWidth = Math.max(110, Math.min(tracksWidth, 150));

  // Follow playback (and seeks from elsewhere) unless the user is dragging.
  useEffect(() => {
    if (userScrolling.current) return;
    scrollRef.current?.scrollTo({ x: currentTime * PX_PER_SECOND, animated: false });
  }, [currentTime]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!userScrolling.current) return;
      const t = e.nativeEvent.contentOffset.x / PX_PER_SECOND;
      onTimeChange(Math.min(totalDuration, Math.max(0, t)));
    },
    [onTimeChange, totalDuration]
  );
  const startScrub = useCallback(() => {
    userScrolling.current = true;
    onScrubStart?.();
  }, [onScrubStart]);
  const endScrub = useCallback(() => {
    userScrolling.current = false;
  }, []);

  return (
    <View>
      <ControlsRow
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={totalDuration}
        canUndo={canUndo}
        canRedo={canRedo}
        onPlayPress={onPlayPress}
        onUndoPress={onUndoPress}
        onRedoPress={onRedoPress}
      />

      <View style={styles.timelineArea}>
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={handleScroll}
          onScrollBeginDrag={startScrub}
          onScrollEndDrag={(e) => {
            // No fling: the drag is over now. With a fling, wait for the momentum to end.
            if (!e.nativeEvent.velocity || Math.abs(e.nativeEvent.velocity.x) < 0.05) endScrub();
          }}
          onMomentumScrollEnd={endScrub}
        >
          <View style={{ width: tracksWidth + screenWidth + 64, paddingLeft: half }}>
            {/* Time ruler */}
            <View style={{ height: RULER_ROW }}>
              {rulerMarks.map((t) => (
                <View key={t} style={[styles.mark, { left: t * PX_PER_SECOND }]}>
                  <View style={styles.tick} />
                  <Text style={styles.markText}>{t < 60 ? `${t}s` : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`}</Text>
                </View>
              ))}
            </View>

            {/* Overlay track: overlays, stickers and text blocks */}
            <View style={[styles.row, { height: OVERLAY_ROW }]}>
              {overlays.length === 0 && layers.length === 0 && onAddText && (
                <TouchableOpacity style={[styles.placeholder, { width: placeholderWidth }]} onPress={onAddText} accessibilityRole="button">
                  <Ionicons name="add" size={14} color="#8A8F90" />
                  <Text style={styles.placeholderText}>Add text</Text>
                </TouchableOpacity>
              )}
              {overlays.map((o) => (
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Overlay. Long press to delete"
                  key={o.id}
                  style={[
                    styles.overlayBlock,
                    { left: o.startTime * PX_PER_SECOND, width: Math.max(24, o.duration * PX_PER_SECOND) },
                    selectedItemId === o.id && styles.blockSelected,
                  ]}
                  onPress={() => onSelectOverlay(o.id)}
                  onLongPress={() => onDeleteOverlay(o.id)}
                >
                  {o.uri ? <Image source={{ uri: o.uri }} style={styles.overlayThumb} contentFit="cover" /> : null}
                  <MaterialCommunityIcons name="layers-outline" size={14} color="#fff" />
                </TouchableOpacity>
              ))}
              {layers.map((layer) => {
                const t = LAYER_TONE[layer.kind];
                return (
                  <TouchableOpacity
                    key={layer.id}
                    style={[
                      styles.block,
                      {
                        left: layer.startTime * PX_PER_SECOND,
                        width: Math.max(24, (layer.endTime - layer.startTime) * PX_PER_SECOND),
                        backgroundColor: t.fill,
                        borderColor: t.edge,
                      },
                      selectedItemId === layer.id && styles.blockSelected,
                    ]}
                    onPress={() => onSelectLayer(layer.id)}
                    onLongPress={() => onDeleteLayer(layer.id, layer.kind)}
                    accessibilityRole="button"
                    accessibilityLabel={`${layer.kind} ${layer.label}. Long press to delete`}
                  >
                    <MaterialCommunityIcons name={LAYER_ICON[layer.kind] as any} size={13} color={t.fg} />
                    <Text style={[styles.blockLabel, { color: t.fg }]} numberOfLines={1}>
                      {layer.label?.trim() || layer.kind}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Main video track */}
            <View style={[styles.row, { height: VIDEO_ROW }]}>
              {clipLayout.map(({ clip, left, width }, i) => (
                <View key={clip.id} style={{ position: "absolute", left, width, height: VIDEO_ROW }}>
                  <ClipItem
                    clip={clip}
                    width={width}
                    height={VIDEO_ROW}
                    tileWidth={PX_PER_SECOND}
                    isSelected={selectedItemId === clip.id}
                    onPress={onSelectClip}
                    onDelete={onDeleteClip}
                  />
                  {i < clipLayout.length - 1 && <View style={styles.clipJoin} pointerEvents="none" />}
                </View>
              ))}
              <TouchableOpacity style={[styles.addButton, { left: tracksWidth + 8 }]} onPress={onAddClip} accessibilityLabel="Add clip">
                <Ionicons name="add" size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            {/* Audio track: music, voiceover and sound FX */}
            <View style={[styles.row, { height: AUDIO_ROW }]}>
              {audioTracks.length === 0 && onAddAudio && (
                <TouchableOpacity style={[styles.placeholder, { width: placeholderWidth }]} onPress={onAddAudio} accessibilityRole="button">
                  <Ionicons name="add" size={14} color="#8A8F90" />
                  <Text style={styles.placeholderText}>Add music</Text>
                </TouchableOpacity>
              )}
              {audioTracks.map((track) => {
                const kind = audioKind(track);
                const t = AUDIO_TONE[kind];
                return (
                  <TouchableOpacity
                    key={track.id}
                    style={[
                      styles.block,
                      {
                        left: track.startTime * PX_PER_SECOND,
                        width: Math.max(24, audioLength(track) * PX_PER_SECOND),
                        backgroundColor: t.fill,
                        borderColor: t.edge,
                      },
                      selectedItemId === track.id && styles.blockSelected,
                    ]}
                    onPress={() => onSelectAudio(track.id)}
                    onLongPress={() => onDeleteAudio(track.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`${track.title}. Long press to delete`}
                  >
                    <MaterialCommunityIcons
                      name={kind === "voice" ? "microphone" : kind === "sfx" ? "volume-high" : "music-note"}
                      size={13}
                      color={t.fg}
                    />
                    <Text style={[styles.blockLabel, { color: t.fg }]} numberOfLines={1}>
                      {track.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </ScrollView>

        <View style={styles.playhead} pointerEvents="none" />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  // Fixed height (never flex): the toolbar below must always stay on screen.
  timelineArea: {
    height: TIMELINE_HEIGHT,
    backgroundColor: "#0A0A0A",
    paddingTop: 4,
  },
  row: { marginBottom: ROW_GAP },
  mark: { position: "absolute", top: 0, flexDirection: "row", alignItems: "flex-start" },
  tick: { width: 1, height: 6, backgroundColor: "#3A3A3A" },
  markText: { color: "#5E6466", fontSize: 10, fontFamily: "Inter_500Medium", marginLeft: 3, marginTop: -1, fontVariant: ["tabular-nums"] },
  block: {
    position: "absolute",
    top: 2,
    bottom: 2,
    borderRadius: 6,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    gap: 4,
    overflow: "hidden",
  },
  blockLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", flexShrink: 1 },
  overlayBlock: {
    position: "absolute",
    top: 2,
    bottom: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#4A4A4A",
    backgroundColor: "#2A2A2A",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    gap: 4,
    overflow: "hidden",
  },
  overlayThumb: { ...StyleSheet.absoluteFill, opacity: 0.6 },
  blockSelected: { borderWidth: 2, borderColor: "#fff" },
  placeholder: {
    position: "absolute",
    left: 0,
    top: 2,
    bottom: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#3A3A3A",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    gap: 4,
  },
  placeholderText: { color: "#8A8F90", fontSize: 11, fontFamily: "Inter_500Medium" },
  // A thin dark line where one clip ends and the next starts.
  clipJoin: {
    position: "absolute",
    right: -1,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: "#0A0A0A",
    zIndex: 2,
  },
  addButton: {
    position: "absolute",
    top: 8,
    width: 44,
    height: VIDEO_ROW - 16,
    borderRadius: 8,
    backgroundColor: "#1F1F1F",
    borderWidth: 1,
    borderColor: "#3A3A3A",
    alignItems: "center",
    justifyContent: "center",
  },
  playhead: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: "50%",
    width: 2,
    marginLeft: -1,
    borderRadius: 1,
    // Drawn after the scroll view, so it needs no zIndex (a zIndex here drew it over tool panels).
    backgroundColor: "#fff",
  },
});

export default TimelineContainer;
