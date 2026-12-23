import { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Slider from "@react-native-community/slider";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  effectiveOriginalVolume,
  isMusicTrack,
  moveClip,
  removeAudioTrack,
  removeClip,
  removeDoodle,
  removeSticker,
  removeText,
  saveUndoPoint,
  setOriginalVolume,
  setSelectedItemId,
  updateAudioTrack,
  updateClip,
  updateDoodle,
  updateSticker,
  updateText,
} from "@/store/slices/editorSlice";
import type { AudioTrack, Clip } from "@/types/editor.types";
import { AUDIO_EFFECTS, MAX_FADE } from "@modules/video-editor/camera-module/utils/audioEffects";
import { EDITOR_ACCENT } from "./editorTheme";
import { useEditorConfig } from "@/hooks/useEditorConfig";

/** Shortest piece a trim or a layer's timing can leave, in seconds. */
export const MIN_PIECE = 0.5;
/** A photo clip can be held on screen for this long, in seconds. */
const PHOTO_MIN = 1;
const PHOTO_MAX = 15;

type LayerKind = "text" | "sticker" | "doodle";

const seconds = (s: number) => `${s.toFixed(1)}s`;
const percent = (v: number) => `${Math.round(v * 100)}%`;

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  /** Called once when the finger lifts, so one drag is one change (and one undo step). */
  onCommit: (v: number) => void;
}

/** Labelled slider that shows its value while dragging and commits when released. */
function SliderRow({ label, value, min, max, step, format, onCommit }: SliderRowProps) {
  const [dragValue, setDragValue] = useState<number | null>(null);
  const disabled = max - min < step;
  const shown = Math.min(max, Math.max(min, dragValue ?? value));
  return (
    <View style={styles.sliderRow}>
      <View style={styles.sliderHeader}>
        <Text style={styles.sliderLabel}>{label}</Text>
        <Text style={styles.sliderValue}>{format(shown)}</Text>
      </View>
      <Slider
        style={styles.slider}
        minimumValue={min}
        maximumValue={disabled ? min + step : max}
        step={step}
        value={shown}
        disabled={disabled}
        onValueChange={setDragValue}
        onSlidingComplete={(v) => {
          setDragValue(null);
          onCommit(Math.min(max, Math.max(min, v)));
        }}
        minimumTrackTintColor={EDITOR_ACCENT}
        maximumTrackTintColor="#2F2318"
        thumbTintColor={EDITOR_ACCENT}
        accessibilityLabel={label}
      />
    </View>
  );
}

function ActionButton({ icon, label, onPress, danger, disabled }: { icon: string; label: string; onPress: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <TouchableOpacity
      style={[styles.action, disabled && styles.actionDisabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <MaterialCommunityIcons name={icon as any} size={22} color={danger ? "#F87171" : "#fff"} />
      <Text style={[styles.actionText, danger && styles.actionTextDanger]}>{label}</Text>
    </TouchableOpacity>
  );
}

interface SelectionPanelProps {
  /** Length of the whole project in seconds (sum of the trimmed clips). */
  totalLength: number;
}

/**
 * Settings for the item selected on the timeline (from the old standalone editor):
 * a clip (trim, order, video sound), an audio track (volume, fades, voice effect) or a
 * text / sticker / drawing (when it appears and disappears). Renders nothing when no
 * such item is selected.
 */
export default function SelectionPanel({ totalLength }: SelectionPanelProps) {
  const dispatch = useAppDispatch();
  const selectedId = useAppSelector((s) => s.editor.selectedItemId);
  const clips = useAppSelector((s) => s.editor.clips);
  const audioTracks = useAppSelector((s) => s.editor.audioTracks);
  const texts = useAppSelector((s) => s.editor.texts);
  const stickers = useAppSelector((s) => s.editor.stickers);
  const doodles = useAppSelector((s) => s.editor.doodles);
  const chosenOriginalVolume = useAppSelector((s) => s.editor.originalVolume);
  const isPhotoPost = useAppSelector((s) => s.editor.mediaType) === "photo";

  if (!selectedId) return null;
  const close = () => dispatch(setSelectedItemId(null));
  /** One undo step, then the change. */
  const change = (apply: () => void) => {
    dispatch(saveUndoPoint());
    apply();
  };

  const clipIndex = clips.findIndex((c) => c.id === selectedId);
  if (clipIndex >= 0) {
    return (
      <ClipSettings
        clip={clips[clipIndex]}
        index={clipIndex}
        count={clips.length}
        isPhotoPost={isPhotoPost}
        originalVolume={effectiveOriginalVolume(chosenOriginalVolume, audioTracks)}
        hasOtherAudio={audioTracks.length > 0}
        onClose={close}
        onTrim={(updates) => change(() => dispatch(updateClip({ id: selectedId, updates })))}
        onMove={(direction) => dispatch(moveClip({ id: selectedId, direction }))}
        onOriginalVolume={(v) => change(() => dispatch(setOriginalVolume(v)))}
        onDelete={() => {
          dispatch(removeClip(selectedId));
          close();
        }}
      />
    );
  }

  const track = audioTracks.find((t) => t.id === selectedId);
  if (track) {
    return (
      <AudioSettings
        track={track}
        onClose={close}
        onChange={(updates) => change(() => dispatch(updateAudioTrack({ id: track.id, updates })))}
        onDelete={() => {
          dispatch(removeAudioTrack(track.id));
          close();
        }}
      />
    );
  }

  const layer: { kind: LayerKind; label: string; startTime: number; endTime: number | null } | null = (() => {
    const text = texts.find((t) => t.id === selectedId);
    if (text) return { kind: "text", label: `Text: “${text.text.slice(0, 24)}”`, startTime: text.startTime, endTime: text.endTime };
    const sticker = stickers.find((t) => t.id === selectedId);
    if (sticker) {
      return { kind: "sticker", label: sticker.category === "overlay" ? "Image" : "Sticker", startTime: sticker.startTime, endTime: sticker.endTime };
    }
    const doodle = doodles.find((t) => t.id === selectedId);
    if (doodle) return { kind: "doodle", label: "Drawing", startTime: doodle.startTime, endTime: doodle.endTime };
    return null;
  })();
  if (layer) {
    const update = (updates: { startTime?: number; endTime?: number | null }) =>
      change(() => {
        if (layer.kind === "text") dispatch(updateText({ id: selectedId, updates }));
        else if (layer.kind === "sticker") dispatch(updateSticker({ id: selectedId, updates }));
        else dispatch(updateDoodle({ id: selectedId, updates }));
      });
    const remove = () => {
      if (layer.kind === "text") dispatch(removeText(selectedId));
      else if (layer.kind === "sticker") dispatch(removeSticker(selectedId));
      else dispatch(removeDoodle(selectedId));
      close();
    };
    return (
      <LayerTiming
        key={selectedId}
        label={layer.label}
        startTime={layer.startTime}
        endTime={layer.endTime}
        totalLength={totalLength}
        onClose={close}
        onChange={update}
        onDelete={remove}
      />
    );
  }

  return null;
}

function PanelHeader({ title, subtitle, onClose }: { title: string; subtitle?: string; onClose: () => void }) {
  return (
    <>
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Done">
          <Text style={styles.done}>Done</Text>
        </TouchableOpacity>
      </View>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </>
  );
}

interface ClipSettingsProps {
  clip: Clip;
  index: number;
  count: number;
  /** A single-photo post: there is no timeline length to set. */
  isPhotoPost: boolean;
  originalVolume: number;
  hasOtherAudio: boolean;
  onClose: () => void;
  onTrim: (updates: Partial<Clip>) => void;
  onMove: (direction: -1 | 1) => void;
  onOriginalVolume: (volume: number) => void;
  onDelete: () => void;
}

function ClipSettings({ clip, index, count, isPhotoPost, originalVolume, hasOtherAudio, onClose, onTrim, onMove, onOriginalVolume, onDelete }: ClipSettingsProps) {
  const isPhoto = clip.type === "photo";
  const start = clip.trimStart ?? 0;
  const end = clip.trimEnd ?? clip.duration;
  return (
    <View style={styles.container}>
      <PanelHeader
        title={`${isPhoto ? "Photo" : "Clip"} ${index + 1} of ${count}`}
        subtitle={isPhotoPost ? undefined : isPhoto ? "Choose how long the photo stays on screen." : `Uses ${seconds(Math.max(0, end - start))} of ${seconds(clip.duration)}.`}
        onClose={onClose}
      />
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {isPhotoPost ? null : isPhoto ? (
          <SliderRow
            label="Length"
            value={clip.duration}
            min={PHOTO_MIN}
            max={PHOTO_MAX}
            step={0.5}
            format={seconds}
            onCommit={(v) => onTrim({ duration: v, trimStart: 0, trimEnd: undefined })}
          />
        ) : (
          <>
            <SliderRow
              label="Trim start"
              value={start}
              min={0}
              max={Math.max(0, end - MIN_PIECE)}
              step={0.1}
              format={seconds}
              onCommit={(v) => onTrim({ trimStart: v })}
            />
            <SliderRow
              label="Trim end"
              value={end}
              min={Math.min(clip.duration, start + MIN_PIECE)}
              max={clip.duration}
              step={0.1}
              format={seconds}
              onCommit={(v) => onTrim({ trimEnd: v >= clip.duration - 0.05 ? undefined : v })}
            />
            <SliderRow
              label={count > 1 ? "Video sound (all clips)" : "Video sound"}
              value={originalVolume}
              min={0}
              max={1}
              step={0.05}
              format={(v) => (v === 0 ? "Muted" : percent(v))}
              onCommit={onOriginalVolume}
            />
            {hasOtherAudio ? <Text style={styles.hint}>Lower it to hear your music or voiceover more clearly.</Text> : null}
          </>
        )}
        <View style={styles.actions}>
          <ActionButton icon="arrow-left" label="Move earlier" onPress={() => onMove(-1)} disabled={index === 0} />
          <ActionButton icon="arrow-right" label="Move later" onPress={() => onMove(1)} disabled={index === count - 1} />
          <ActionButton icon="delete-outline" label="Delete" onPress={onDelete} danger />
        </View>
      </ScrollView>
    </View>
  );
}

interface AudioSettingsProps {
  track: AudioTrack;
  onClose: () => void;
  onChange: (updates: Partial<AudioTrack>) => void;
  onDelete: () => void;
}

function AudioSettings({ track, onClose, onChange, onDelete }: AudioSettingsProps) {
  const kind = isMusicTrack(track) ? "Music" : track.id.startsWith("voice-") ? "Voiceover" : "Sound effect";
  const effect = track.effect ?? "none";
  // The admin panel picks which voice effects are offered ("none" is always there, and an
  // effect already on this track stays visible so it can be switched off).
  const allowed = useEditorConfig().voiceEffects;
  const effects = AUDIO_EFFECTS.filter((e) => !allowed || e.id === "none" || e.id === effect || allowed.includes(e.id));
  return (
    <View style={styles.container}>
      <PanelHeader title={`${kind}: ${track.title}`} subtitle="Volume, fades and effects are applied when you tap Next." onClose={onClose} />
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <SliderRow label="Volume" value={track.volume ?? 1} min={0} max={1} step={0.05} format={percent} onCommit={(v) => onChange({ volume: v })} />
        <SliderRow label="Fade in" value={track.fadeIn ?? 0} min={0} max={MAX_FADE} step={0.1} format={(v) => (v === 0 ? "Off" : seconds(v))} onCommit={(v) => onChange({ fadeIn: v })} />
        <SliderRow label="Fade out" value={track.fadeOut ?? 0} min={0} max={MAX_FADE} step={0.1} format={(v) => (v === 0 ? "Off" : seconds(v))} onCommit={(v) => onChange({ fadeOut: v })} />

        <Text style={styles.sliderLabel}>Voice effect</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {effects.map((e) => {
            const on = effect === e.id;
            return (
              <TouchableOpacity
                key={e.id}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => onChange({ effect: e.id })}
                accessibilityRole="button"
                accessibilityLabel={`${e.label} effect`}
                accessibilityState={{ selected: on }}
              >
                <MaterialCommunityIcons name={e.icon as any} size={16} color={on ? EDITOR_ACCENT : "#fff"} />
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{e.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.actions}>
          <ActionButton icon="delete-outline" label="Delete" onPress={onDelete} danger />
        </View>
      </ScrollView>
    </View>
  );
}

interface LayerTimingProps {
  label: string;
  startTime: number;
  endTime: number | null;
  totalLength: number;
  onClose: () => void;
  onChange: (updates: { startTime?: number; endTime?: number | null }) => void;
  onDelete: () => void;
}

function LayerTiming({ label, startTime, endTime, totalLength, onClose, onChange, onDelete }: LayerTimingProps) {
  const total = Math.max(totalLength, MIN_PIECE);
  const start = Math.min(startTime, Math.max(0, total - MIN_PIECE));
  const end = endTime === null ? total : Math.min(Math.max(endTime, start + MIN_PIECE), total);
  return (
    <View style={styles.container}>
      <PanelHeader title={label} subtitle="Choose when it appears and disappears." onClose={onClose} />
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <SliderRow
          label="Appears at"
          value={start}
          min={0}
          max={Math.max(0, total - MIN_PIECE)}
          step={0.1}
          format={seconds}
          onCommit={(v) => onChange(endTime !== null && endTime < v + MIN_PIECE ? { startTime: v, endTime: Math.min(total, v + MIN_PIECE) } : { startTime: v })}
        />
        <SliderRow
          label="Disappears at"
          value={end}
          min={Math.min(total, start + MIN_PIECE)}
          max={total}
          step={0.1}
          format={(v) => (v >= total - 0.05 ? "At the end" : seconds(v))}
          onCommit={(v) => onChange({ endTime: v >= total - 0.05 ? null : v })}
        />
        <View style={styles.actions}>
          <ActionButton icon="delete-outline" label="Delete" onPress={onDelete} danger />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    maxHeight: "55%",
    backgroundColor: "#241A11",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: "rgba(255, 228, 190, 0.08)",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 28,
  },
  scroll: { flexGrow: 0 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  title: { color: "#fff", fontSize: 17, fontFamily: "Inter_700Bold", flexShrink: 1 },
  done: { color: EDITOR_ACCENT, fontSize: 15, fontFamily: "Inter_700Bold" },
  subtitle: { color: "#BBAA96", fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 4, marginBottom: 6 },
  hint: { color: "#BBAA96", fontSize: 12, fontFamily: "Inter_400Regular", marginTop: -2, marginBottom: 4 },
  sliderRow: { marginTop: 10 },
  sliderHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sliderLabel: { color: "#E3D7C8", fontSize: 13, fontFamily: "Inter_600SemiBold", marginTop: 4 },
  sliderValue: { color: "#fff", fontSize: 13, fontFamily: "Inter_600SemiBold" },
  slider: { width: "100%", height: 36 },
  chips: { gap: 8, paddingVertical: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#2F2318",
    borderWidth: 1,
    borderColor: "#3D2E1F",
  },
  chipOn: { borderColor: EDITOR_ACCENT, backgroundColor: "rgba(236,154,21,0.15)" },
  chipText: { color: "#fff", fontSize: 13, fontFamily: "Inter_500Medium" },
  chipTextOn: { color: EDITOR_ACCENT, fontFamily: "Inter_600SemiBold" },
  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  action: {
    flex: 1,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#3D2E1F",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  actionDisabled: { opacity: 0.35 },
  actionText: { color: "#fff", fontSize: 12, fontFamily: "Inter_600SemiBold" },
  actionTextDanger: { color: "#F87171" },
});
