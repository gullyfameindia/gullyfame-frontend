import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, StatusBar, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { parseFilterRecipe } from "@/api/services/filterLibraryService";
import { parseLensRect } from "@/api/services/lensService";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { safeBack } from "@/utils/safeBack";

import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { showToast } from "@/store/slices/postingSlice";
import {
  addAudioTrack,
  addSticker,
  effectiveOriginalVolume,
  isMusicTrack,
  resetEditor,
  setAdjust,
  setFilter,
  setFrameAspect,
  setMusic,
  startSession,
  updateClip,
} from "@/store/slices/editorSlice";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import MusicLibraryModal from "@/components/MusicLibraryModal";
import StickersToolPanel from "@/components/VideoEditor/StickersToolPanel";
import VoiceToolPanel from "@/components/VideoEditor/VoiceToolPanel";
import AdjustToolPanel from "@/components/VideoEditor/AdjustToolPanel";
import { NO_ADJUST, type Clip } from "@/types/editor.types";
import PreviewMedia, { type PreviewMediaType } from "../components/preview/PreviewMedia";
import PreviewToolRail, { type PreviewRailTool } from "../components/preview/PreviewToolRail";
import PreviewBottomBar, { type PreviewBarTool } from "../components/preview/PreviewBottomBar";
import EditLayers from "../components/preview/EditLayers";
import TrashZone from "../components/preview/TrashZone";
import TextEditorOverlay from "../components/preview/TextEditorOverlay";
import { useTextEditing } from "../components/preview/useTextEditing";
import FilterSheet from "../components/preview/FilterSheet";
import { DEFAULT_FILTER_INTENSITY } from "../components/preview/filterPresets";
import type { FrameSize } from "../utils/bakeOverlays";
import { bakeEdits, type BakeEditsInput } from "../utils/bakeEdits";
import { FALLBACK_MAX_HEIGHT, exportMaxHeight } from "../utils/videoQuality";
import { PHOTO_DEFAULT_DURATION, readVideoDuration } from "../utils/clipImport";


/**
 * Post-capture preview (Moj style). Opened from the camera's Next for both
 * video and photo, distinguished by the `mediaType` route param.
 * Edit state lives in the Redux editorSlice, shared with the full editor.
 */
const PostCapturePreviewScreen: React.FC = () => {
  const params = useLocalSearchParams<{
    clips?: string;
    mediaType?: string;
    competitionId?: string;
    competitionName?: string;
    entryFee?: string;
    /** JSON of the music picked on the camera: { trackId, title, artist, url, duration, startOffset }. */
    music?: string;
  }>();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const dispatch = useAppDispatch();

  const sessionKey = useAppSelector((state) => state.editor.sessionKey);
  const storeClips = useAppSelector((state) => state.editor.clips);
  const texts = useAppSelector((state) => state.editor.texts);
  const adjust = useAppSelector((state) => state.editor.adjust);
  const filter = useAppSelector((state) => state.editor.filter);
  const stickers = useAppSelector((state) => state.editor.stickers);
  const captions = useAppSelector((state) => state.editor.captions);
  const doodles = useAppSelector((state) => state.editor.doodles);
  const audioTracks = useAppSelector((state) => state.editor.audioTracks);
  const chosenOriginalVolume = useAppSelector((state) => state.editor.originalVolume);
  const musicTrack = audioTracks.find(isMusicTrack) ?? null;
  const hasVoiceover = audioTracks.some((t) => !isMusicTrack(t));
  const adjustActive = !!adjust && Object.values(adjust).some((v) => Number(v) !== 0);
  const [processing, setProcessing] = useState<{ label: string; progress?: number } | null>(null);
  /** Which rail/bar sheet is open over the preview. */
  const [sheet, setSheet] = useState<"filters" | "stickers" | "adjust" | "voiceover" | null>(null);
  const [musicPickerOpen, setMusicPickerOpen] = useState(false);
  const { height: windowHeight } = useWindowDimensions();
  const [frameSize, setFrameSize] = useState<FrameSize>({ width: 0, height: 0 });
  // Every screen lays items out in the preview's frame shape; the editor reads this.
  useEffect(() => {
    if (frameSize.width > 0 && frameSize.height > 0) dispatch(setFrameAspect(frameSize.width / frameSize.height));
  }, [frameSize, dispatch]);
  const { editor: textEditor, openNew: openNewText, openEdit: editText, finish: finishText, cancel: cancelText, setDraft: setTextDraft } = useTextEditing(0);
  const [drag, setDrag] = useState({ dragging: false, overTrash: false });
  // Releasing an item below this screen Y deletes it.
  const trashTop = windowHeight - insets.bottom - 130;
  const editingUi = !!textEditor || drag.dragging || !!sheet;

  const paramClips = useMemo<Clip[]>(() => {
    try {
      const parsed = JSON.parse(params.clips ?? "[]");
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((c: any) => typeof c?.uri === "string")
        .map((c: any, i: number) => {
          const type = c.type === "photo" ? "photo" : "video";
          return {
            id: String(c.id ?? `clip-${i}`),
            uri: c.uri,
            // Camera durations are timer estimates; the real length is read from the file below.
            duration: type === "photo" ? PHOTO_DEFAULT_DURATION : Number(c.duration) || 0,
            type,
            source: c.source === "gallery" ? "gallery" : "camera",
            ...(typeof c.resolution === "string" && { resolution: c.resolution }),
            ...(Number(c.frameRate) > 0 && { frameRate: Number(c.frameRate) }),
          } as Clip;
        });
    } catch {
      return [];
    }
  }, [params.clips]);

  // A single photo is a photo post; photos mixed with videos become 5 s segments of a video.
  const mediaType: PreviewMediaType =
    paramClips.length === 1 && (params.mediaType === "photo" || paramClips[0]?.type === "photo") ? "photo" : "video";

  // A new capture starts a new session; returning from the editor keeps the existing one.
  // Only the focused preview may start one, once per capture, so a stale instance
  // further down the stack can never fight over the shared store.
  const sessionReady = !!params.clips && sessionKey === params.clips;
  const startedKeyRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (!isFocused || !params.clips || startedKeyRef.current === params.clips) return;
    startedKeyRef.current = params.clips;
    if (sessionKey !== params.clips) {
      dispatch(startSession({ key: params.clips, mediaType, clips: paramClips }));
      // A filter picked on the camera carries over as the starting filter.
      try {
        const first = JSON.parse(params.clips)?.[0];
        // A lens recorded over a video becomes an image layer, so it is shown, movable and in the export.
        // (A photo already has the lens drawn in when it was taken.)
        const lens = first?.lens;
        const rect = parseLensRect(lens?.overlayRect);
        if (mediaType === "video" && typeof lens?.overlayUrl === "string" && /^https?:\/\//.test(lens.overlayUrl)) {
          const r = rect ?? { x: 0, y: 0, width: 1, height: 1 };
          dispatch(
            addSticker({
              id: `lens-${lens.id ?? Date.now()}`,
              type: "sticker",
              name: lens.name || "Lens",
              imageUrl: lens.overlayUrl,
              category: "lens",
              x: r.x + r.width / 2,
              y: r.y + r.height / 2,
              size: r.width,
              boxHeight: r.height,
              fill: !rect,
              scale: 1,
              rotation: 0,
              startTime: 0,
              endTime: null,
            })
          );
        }
        const picked = first?.filter;
        const recipe = parseFilterRecipe(picked?.recipe);
        if (picked?.id && recipe) {
          dispatch(setFilter({ id: String(picked.id), name: picked.name, recipe, intensity: DEFAULT_FILTER_INTENSITY }));
        }
      } catch {
        // Clips were already validated above; no filter to carry over.
      }
      // Music picked on the camera carries over too, so the post screen shows and publishes it.
      try {
        const music = params.music ? JSON.parse(params.music) : null;
        if (music?.url) {
          dispatch(
            setMusic({
              // "audio-camera-": the song also played aloud while recording (see originalVolume in handleNext).
              id: `audio-camera-${Date.now()}`,
              trackId: String(music.trackId ?? ""),
              title: String(music.title ?? "Music"),
              artist: String(music.artist ?? ""),
              url: String(music.url),
              startTime: 0,
              duration: Number(music.duration) || 0,
              volume: 0.8,
              trimStart: Number(music.startOffset) || 0,
              trimEnd: 0,
              originalDuration: Number(music.duration) || 0,
            })
          );
        }
      } catch {
        // Bad music param: continue without music.
      }
    }
  }, [isFocused, params.clips, params.music, sessionKey, mediaType, paramClips, dispatch]);

  const clips = sessionReady ? storeClips : paramClips;

  // Replace the camera's timer estimate with each video's true length, once per session.
  const probedKeyRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (!sessionReady || probedKeyRef.current === sessionKey) return;
    probedKeyRef.current = sessionKey;
    storeClips
      .filter((clip) => clip.type === "video")
      .forEach(async (clip) => {
        const duration = await readVideoDuration(clip.uri, clip.duration);
        if (Math.abs(duration - clip.duration) > 0.01) dispatch(updateClip({ id: clip.id, updates: { duration } }));
      });
  }, [sessionReady, sessionKey, storeClips, dispatch]);

  const passThroughParams = useMemo(
    () => ({
      ...(params.competitionId && { competitionId: params.competitionId }),
      ...(params.competitionName && { competitionName: params.competitionName }),
      ...(params.entryFee && { entryFee: params.entryFee }),
    }),
    [params.competitionId, params.competitionName, params.entryFee]
  );

  const handleBack = useCallback(() => {
    if (clips.length === 0) {
      safeBack("/(main)/home");
      return;
    }
    Alert.alert("Discard clips?", "Go back to the camera. You can keep your clips to record more.", [
      { text: "Cancel", style: "cancel" },
      { text: "Keep clips", onPress: () => safeBack("/(main)/home") },
      {
        text: "Discard",
        style: "destructive",
        onPress: () => {
          dispatch(resetEditor());
          // Pops back to the existing camera (navigate would push a second one) and tells it to clear its clips.
          router.dismissTo({ pathname: "/(main)/camera", params: { reset: String(Date.now()) } });
        },
      },
    ]);
  }, [clips.length, dispatch]);

  const openEditor = useCallback(() => {
    // The editor reads and writes the same editorSlice session; its Done returns here.
    router.push({ pathname: "/(main)/upload/edit", params: { mediaType, ...passThroughParams } });
  }, [mediaType, passThroughParams]);

  const handleRailTool = useCallback((tool: PreviewRailTool) => {
    setSheet(tool === "voiceover" ? "voiceover" : tool);
  }, []);
  const handleBarTool = useCallback(
    (tool: PreviewBarTool) => {
      if (tool === "editClips" || tool === "editPhoto") openEditor();
      if (tool === "text") openNewText();
      if (tool === "music") setMusicPickerOpen(true);
    },
    [openEditor, openNewText]
  );

  const chooseMusic = useCallback(
    (track: any) => {
      const url = track?.url ?? track?.audioUrl ?? track?.uri;
      if (!url) return;
      dispatch(
        setMusic({
          id: `audio-${Date.now()}`,
          trackId: String(track._id ?? track.id ?? ""),
          title: track.title || track.name || "Music",
          artist: track.artist ?? "",
          url,
          startTime: 0,
          duration: Number(track.duration) || 0,
          volume: 0.8,
          trimStart: Number(track.startTime) || 0,
          trimEnd: 0,
          originalDuration: Number(track.duration) || 0,
        })
      );
      setMusicPickerOpen(false);
    },
    [dispatch]
  );

  const totalDuration = clips.reduce(
    (sum, clip) => sum + Math.max(0, (clip.trimEnd ?? clip.duration) - (clip.trimStart ?? 0)),
    0
  );

  // Music plays over the preview (from its start offset, looping) while the preview is playing.
  const musicPlayerRef = React.useRef<AudioPlayer | null>(null);
  const previewPlaying = isFocused && !processing && !sheet && !musicPickerOpen;
  useEffect(() => {
    const url = musicTrack?.url;
    if (!url || !previewPlaying) return;
    let player: AudioPlayer | null = null;
    try {
      player = createAudioPlayer({ uri: url });
      player.loop = true;
      player.volume = musicTrack.volume ?? 0.8;
      musicPlayerRef.current = player;
      player.seekTo(musicTrack.trimStart || 0).catch(() => undefined);
      player.play();
    } catch {
      player = null;
    }
    return () => {
      try {
        player?.pause();
        player?.release();
      } catch { /* already released */
      }
      if (musicPlayerRef.current === player) musicPlayerRef.current = null;
    };
  }, [musicTrack?.url, musicTrack?.trimStart, musicTrack?.volume, previewPlaying]);

  /** Bakes the edits in one FFmpeg pass and goes straight to the caption screen. Never opens the editor. */
  const handleNext = useCallback(async () => {
    if (processing || clips.length === 0) return;
    try {
      setProcessing({ label: "Processing..." });
      // The camera quality (720p by default, up to 4K).
      const maxHeight = exportMaxHeight(clips);
      const input: BakeEditsInput = {
        mediaType,
        clips,
        texts,
        filter,
        adjust,
        stickers,
        captions,
        doodles,
        audioTracks,
        originalVolume: effectiveOriginalVolume(chosenOriginalVolume, audioTracks),
        frame: frameSize,
        maxHeight,
        onProgress: (progress) => setProcessing({ label: "Processing...", progress }),
      };
      let result;
      try {
        result = await bakeEdits(input);
      } catch (error) {
        // Some phones can't encode 2K/4K: make a 1080p video instead of failing.
        if (maxHeight <= FALLBACK_MAX_HEIGHT) throw error;
        setProcessing({ label: "Processing in 1080p..." });
        result = await bakeEdits({
          ...input,
          maxHeight: FALLBACK_MAX_HEIGHT,
          onProgress: (progress) => setProcessing({ label: "Processing in 1080p...", progress }),
        });
        dispatch(showToast({ message: "Your phone couldn't make a 4K/2K video, so it was made in 1080p." }));
      }
      const duration = mediaType === "photo" ? PHOTO_DEFAULT_DURATION : result.duration;

      router.push({
        pathname: "/(main)/upload/post",
        params: {
          clips: JSON.stringify([{ id: `final-${Date.now()}`, uri: result.uri, duration, type: mediaType }]),
          mediaType,
          editMetadata: JSON.stringify({ mediaType, sourceClipCount: clips.length, baked: result.baked }),
          ...passThroughParams,
        },
      });
    } catch (error: any) {
      dispatch(showToast({ message: `Couldn't process your ${mediaType}. ${error?.message ?? "Please try again."}`, kind: "error" }));
    } finally {
      setProcessing(null);
    }
  }, [processing, clips, mediaType, passThroughParams, texts, filter, adjust, stickers, captions, doodles, audioTracks, chosenOriginalVolume, frameSize, dispatch]);

  if (clips.length === 0) {
    return (
      <View style={[styles.container, styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.emptyText}>Nothing to preview. Record a video first.</Text>
        <TouchableOpacity style={styles.emptyBtn} onPress={() => safeBack("/(main)/home")}>
          <Text style={styles.emptyBtnText}>Back to camera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />

      <View style={styles.mediaArea}>
        <PreviewMedia
          // Remount the player when the editor changes the clip list.
          key={clips.map((clip) => clip.id).join("|")}
          mediaType={mediaType}
          clips={clips}
          active={isFocused && !processing}
          showMuteToggle={!editingUi}
          topInset={12}
          onFrameLayout={setFrameSize}
          filter={filter}
          adjust={adjust}
          overlay={(time: number | undefined) => (
              <EditLayers
                frameWidth={frameSize.width}
                frameHeight={frameSize.height}
                trashTop={trashTop}
                time={time}
                liveText={textEditor}
                onEditText={editText}
                onDragChange={(dragging, overTrash) => setDrag({ dragging, overTrash })}
              />
          )}
        />

        {!editingUi && (
          <>
            <TouchableOpacity style={styles.backBtn} onPress={handleBack} hitSlop={10} accessibilityLabel="Back">
              <Ionicons name="chevron-back" size={24} color="#fff" />
            </TouchableOpacity>
            {musicTrack ? (
              <View style={styles.musicChip}>
                <Ionicons name="musical-notes" size={14} color="#EC9A15" />
                <TouchableOpacity onPress={() => setMusicPickerOpen(true)} accessibilityLabel="Change music" style={{ flexShrink: 1 }}>
                  <Text style={styles.musicChipText} numberOfLines={1}>
                    {musicTrack.title}
                    {musicTrack.artist ? ` · ${musicTrack.artist}` : ""}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => dispatch(setMusic(null))} hitSlop={10} accessibilityLabel="Remove music">
                  <Ionicons name="close" size={16} color="#fff" />
                </TouchableOpacity>
              </View>
            ) : null}
            <PreviewToolRail
              mediaType={mediaType}
              active={{
                stickers: stickers.length > 0,
                filters: !!filter,
                adjust: adjustActive,
                voiceover: hasVoiceover,
              }}
              onPress={handleRailTool}
            />
          </>
        )}
      </View>

      <View style={editingUi && styles.hidden} pointerEvents={editingUi ? "none" : "auto"}>
        <PreviewBottomBar
          mediaType={mediaType}
          bottomInset={insets.bottom}
          busy={!!processing}
          active={{ music: !!musicTrack, text: texts.length > 0 }}
          onPress={handleBarTool}
          onNext={handleNext}
        />
      </View>

      {drag.dragging && <TrashZone bottomInset={insets.bottom} active={drag.overTrash} />}

      {sheet === "filters" && (
        <FilterSheet
          mediaType={mediaType}
          sourceUri={clips[0].uri}
          filter={filter}
          bottomInset={insets.bottom}
          onChange={(next) => dispatch(setFilter(next))}
          onDone={() => setSheet(null)}
        />
      )}

      {sheet === "stickers" && (
        <StickersToolPanel
          currentTime={0}
          videoDuration={totalDuration}
          onClose={() => setSheet(null)}
          onAddSticker={(sticker) => {
            dispatch(
              addSticker({
                id: `sticker-${Date.now()}`,
                type: "sticker",
                name: sticker.name,
                imageUrl: sticker.imageUrl,
                category: sticker.category,
                x: 0.5,
                y: 0.45,
                scale: 1,
                rotation: 0,
                size: 0.3,
                startTime: 0,
                endTime: null,
              })
            );
            setSheet(null);
          }}
        />
      )}

      {sheet === "adjust" && (
        <AdjustToolPanel
          onClose={() => setSheet(null)}
          onAdjustmentsChange={(next) => dispatch(setAdjust(next))}
          initialAdjustments={adjust ?? NO_ADJUST}
        />
      )}

      {sheet === "voiceover" && (
        <VoiceToolPanel
          currentTime={0}
          onClose={() => setSheet(null)}
          onAddVoice={(voice) => {
            dispatch(
              addAudioTrack({
                id: `voice-${Date.now()}`,
                title: voice.title,
                artist: "Voice Recording",
                url: voice.uri,
                startTime: 0,
                duration: voice.duration,
                volume: 1.0,
                trimStart: 0,
                trimEnd: 0,
                originalDuration: voice.duration,
              })
            );
            setSheet(null);
          }}
        />
      )}

      <MusicLibraryModal
        visible={musicPickerOpen}
        onCancel={() => setMusicPickerOpen(false)}
        onSelect={chooseMusic}
        selectedMusic={musicTrack ? { id: musicTrack.trackId, title: musicTrack.title } : undefined}
      />

      {textEditor && (
        <TextEditorOverlay
          draft={textEditor.draft}
          onChange={setTextDraft}
          onDone={finishText}
          onCancel={cancelText}
        />
      )}

      {processing && (
        <View style={styles.processing}>
          <ActivityIndicator color="#EC9A15" size="large" />
          <Text style={styles.processingText}>
            {processing.label}
            {processing.progress !== undefined ? ` ${Math.round(processing.progress * 100)}%` : ""}
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  center: { alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  mediaArea: { flex: 1 },
  backBtn: {
    position: "absolute",
    top: 16,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  musicChip: {
    position: "absolute",
    top: 20,
    alignSelf: "center",
    maxWidth: "60%",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  musicChipText: { color: "#fff", fontSize: 13, fontFamily: "Inter_600SemiBold" },
  emptyText: { color: "#fff", fontSize: 16, textAlign: "center" },
  emptyBtn: { marginTop: 20, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, backgroundColor: "#EC9A15" },
  emptyBtnText: { color: "#fff", fontWeight: "700" },
  hidden: { opacity: 0 },
  processing: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  processingText: { color: "#fff", fontSize: 15, fontWeight: "600", marginTop: 14 },
});

export default PostCapturePreviewScreen;
