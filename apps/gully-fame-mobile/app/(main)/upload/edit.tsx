import { useState, useEffect, useCallback } from "react";
import { validatePickedAsset } from "@/utils/fileValidation";
import { View, Text, TouchableOpacity, StyleSheet, StatusBar, Alert, ActivityIndicator, useWindowDimensions } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { safeBack } from "@/utils/safeBack";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  addClip,
  removeClip,
  addOverlay,
  removeOverlay,
  addAudioTrack,
  setMusic,
  removeAudioTrack,
  removeText,
  addSticker,
  removeSticker,
  removeDoodle,
  addDoodle,
  setDoodles,
  addLink,
  removeLink,
  setCaptions,
  setAdjust,
  setFilter,
  setCurrentTime,
  setIsPlaying,
  setSelectedItemId,
  undo,
  redo,
} from "@/store/slices/editorSlice";
import TimelineContainer from "@/components/VideoEditor/TimelineContainer";
import BottomToolbar, {
  ToolId,
} from "@/components/VideoEditor/BottomToolbar";
import MusicLibraryModal from "@/components/MusicLibraryModal";
import VoiceToolPanel from "@/components/VideoEditor/VoiceToolPanel";
import CaptionsToolPanel, {
  Caption,
} from "@/components/VideoEditor/CaptionsToolPanel";
import AdjustToolPanel from "@/components/VideoEditor/AdjustToolPanel";
import DoodlesToolPanel from "@/components/VideoEditor/DoodlesToolPanel";
import SoundFXToolPanel from "@/components/VideoEditor/SoundFXToolPanel";
import StickersToolPanel, {
  StickerItem as PanelSticker,
} from "@/components/VideoEditor/StickersToolPanel";
import OverlayToolPanel, {
  OverlayItem,
} from "@/components/VideoEditor/OverlayToolPanel";
import CutoutToolPanel, {
  CutoutSettings,
} from "@/components/VideoEditor/CutoutToolPanel";
import VideoPreviewWithOverlays from "@/components/VideoEditor/VideoPreviewWithOverlays";
import DoodleCanvas from "@/components/VideoEditor/DoodleCanvas";
import LinksToolPanel from "@/components/VideoEditor/LinksToolPanel";
import SelectionPanel from "@/components/VideoEditor/SelectionPanel";
import * as Clipboard from "expo-clipboard";
import * as FileSystem from "expo-file-system/legacy";
import { effectiveOriginalVolume, isMusicTrack } from "@/store/slices/editorSlice";
import { useClipSequence } from "@/components/VideoEditor/useClipSequence";
import { EDITOR_ACCENT, PREVIEW_RADIUS } from "@/components/VideoEditor/editorTheme";
import TrashZone from "@modules/video-editor/camera-module/components/preview/TrashZone";
import TextEditorOverlay from "@modules/video-editor/camera-module/components/preview/TextEditorOverlay";
import FilterSheet from "@modules/video-editor/camera-module/components/preview/FilterSheet";
import { useTextEditing } from "@modules/video-editor/camera-module/components/preview/useTextEditing";
import type { LayerKind } from "@/components/VideoEditor/TimelineContainer";
import * as ImagePicker from "expo-image-picker";
import { importGalleryAsset } from "@modules/video-editor/camera-module/utils/clipImport";


/** 0:07, 1:24 */
const formatLength = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export default function EditScreen() {
  const params = useLocalSearchParams();
  const dispatch = useAppDispatch();

  // Redux state
  const clips = useAppSelector((state: any) => state.editor.clips);
  const overlays = useAppSelector((state: any) => state.editor.overlays);
  const audioTracks = useAppSelector((state: any) => state.editor.audioTracks);
  const texts = useAppSelector((state: any) => state.editor.texts);
  const stickers = useAppSelector((state: any) => state.editor.stickers);
  const doodles = useAppSelector((state: any) => state.editor.doodles);
  const captions = useAppSelector((state: any) => state.editor.captions);
  const adjust = useAppSelector((state: any) => state.editor.adjust);
  const filter = useAppSelector((state: any) => state.editor.filter);
  const links = useAppSelector((state: any) => state.editor.links);
  const frameAspect = useAppSelector((state: any) => state.editor.frameAspect) ?? 9 / 16;
  const selectedItemId = useAppSelector((state: any) => state.editor.selectedItemId);
  const undoStack = useAppSelector((state: any) => state.editor.undoStack);
  const redoStack = useAppSelector((state: any) => state.editor.redoStack);
  const chosenOriginalVolume = useAppSelector((state: any) => state.editor.originalVolume);

  // Local state
  const [selectedTool, setSelectedTool] = useState<ToolId | null>(null);

  // Cutout is not built yet (no segmentation model); its settings stay local.
  const [cutoutSettings, setCutoutSettings] = useState<CutoutSettings>({
    enabled: false,
    feathering: 50,
    threshold: 50,
    backgroundColor: "transparent",
  });
  const [isDrawingMode, setIsDrawingMode] = useState(false);
  const [doodleBrushColor, setDoodleBrushColor] = useState("#EC9A15");
  const [doodleBrushSize, setDoodleBrushSize] = useState(5);
  const [doodleDuration, setDoodleDuration] = useState(3);
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const trashTop = windowHeight - insets.bottom - 130;
  const [drag, setDrag] = useState({ dragging: false, overTrash: false });

  // All clips play back to back on one player; photo clips are drawn over it.
  // Their own sound plays at the volume the export will use ("Video sound" in the clip panel).
  const sequence = useClipSequence(clips, effectiveOriginalVolume(chosenOriginalVolume, audioTracks));
  const currentTime = sequence.time;
  const isPlaying = sequence.isPlaying;
  const currentVideoUri = clips.find((c: any) => c.type !== "photo")?.uri ?? "";
  const { editor: textEditor, openNew: openNewText, openEdit: editText, finish: finishText, cancel: cancelText, setDraft: setTextDraft } = useTextEditing(currentTime);

  // Keep the shared store in step (tool panels read currentTime/isPlaying from it).
  useEffect(() => {
    dispatch(setCurrentTime(currentTime));
  }, [currentTime, dispatch]);
  useEffect(() => {
    dispatch(setIsPlaying(isPlaying));
  }, [isPlaying, dispatch]);

  // Stop playback when another screen covers the editor.
  const isFocused = useIsFocused();
  const { pause: pauseSequence } = sequence;
  useEffect(() => {
    if (!isFocused) pauseSequence();
  }, [isFocused, pauseSequence]);

  // Initialize editor state from params
  // Opened from the preview, the session's clips are already in the store.
  // Legacy entry points still pass clips as a param.
  const [hasSessionClips] = useState(() => clips.length > 0);
  useEffect(() => {
    if (params.clips && !hasSessionClips) {
      try {
        const parsedClips = JSON.parse(params.clips as string);
        parsedClips.forEach((clip: any) => {
          dispatch(
            addClip({
              id: clip.id || `clip-${Date.now()}`,
              uri: clip.uri,
              duration: clip.duration || 0,
              type: clip.type || "video",
              source: clip.source || "gallery",
            })
          );
        });
      } catch { /* intentionally ignored */
      }
    }

    return () => {
      // Cleanup on unmount
    };
  }, [params.clips, dispatch, hasSessionClips]);

  // The editorSlice is not reset on close: the preview owns the session and keeps the edits.

  // Format time display (mm:ss)

  const togglePlayPause = sequence.toggle;

  // Handle tool selection
  const handleToolSelect = useCallback(
    (tool: ToolId) => {
      // Text uses the same full-screen editor as the preview screen.
      if (tool === "text") {
        setSelectedTool(null);
        openNewText();
        return;
      }
      if (tool === "paste") {
        setSelectedTool(null);
        handlePaste();
        return;
      }
      if (tool !== "doodles") setIsDrawingMode(false);
      setSelectedTool(tool === selectedTool ? null : tool);
    },
    // handlePaste is declared below and only reads stable values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedTool, openNewText]
  );

  /** Paste: an image on the clipboard becomes an overlay; text opens the text editor pre-filled. */
  const handlePaste = async () => {
    try {
      if (await Clipboard.hasImageAsync()) {
        const image = await Clipboard.getImageAsync({ format: "png" });
        const base64 = image?.data?.replace(/^data:image\/\w+;base64,/, "");
        if (base64) {
          const path = `${FileSystem.cacheDirectory}paste_${Date.now()}.png`;
          await FileSystem.writeAsStringAsync(path, base64, { encoding: FileSystem.EncodingType.Base64 });
          addImageLayer(path, "Pasted image", null);
          return;
        }
      }
      const text = (await Clipboard.getStringAsync()).trim();
      if (text) {
        openNewText(text.slice(0, 500));
        return;
      }
      Alert.alert("Nothing to paste", "Copy some text or an image first, then tap Paste.");
    } catch {
      Alert.alert("Couldn't paste", "Please try again.");
    }
  };

  // Add a video from the gallery (true duration in seconds, rotation normalised). Photos are not allowed.
  const [importingClip, setImportingClip] = useState(false);
  const handleAddClip = useCallback(async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["videos"],
        allowsEditing: false,
        quality: 1,
      });
      const asset = result.canceled ? undefined : result.assets?.[0];
      if (!asset) return;

      const invalid = validatePickedAsset(asset, ["video"]);
      if (invalid) {
        Alert.alert("Couldn't add this clip", invalid);
        return;
      }

      setImportingClip(true);
      const media = await importGalleryAsset(asset);
      dispatch(
        addClip({
          id: `clip-${Date.now()}`,
          uri: media.uri,
          duration: media.duration,
          type: media.type,
          source: "gallery",
        })
      );
    } catch (error: any) {
      Alert.alert("Couldn't add this clip", error?.message ?? "Please try another one.");
    } finally {
      setImportingClip(false);
    }
  }, [dispatch]);

  // Handle adding audio
  const handleAddAudio = useCallback(
    (audioTrack: any) => {
      dispatch(
        setMusic({
          id: `audio-${Date.now()}`,
          trackId: audioTrack._id,
          title: audioTrack.title,
          artist: audioTrack.artist,
          url: audioTrack.url ?? audioTrack.audioUrl,
          startTime: currentTime,
          duration: audioTrack.duration,
          volume: 0.8,
          trimStart: 0,
          trimEnd: 0,
          originalDuration: audioTrack.duration,
        })
      );
    },
    [currentTime, dispatch]
  );

  // Handle adding voice recording
  const handleAddVoice = useCallback(
    (voiceRecording: { uri: string; duration: number; title: string }) => {
      const id = `voice-${Date.now()}`;
      dispatch(
        addAudioTrack({
          id,
          title: voiceRecording.title,
          artist: "Voice Recording",
          url: voiceRecording.uri,
          startTime: currentTime,
          duration: voiceRecording.duration,
          volume: 1.0,
          trimStart: 0,
          trimEnd: 0,
          originalDuration: voiceRecording.duration,
        })
      );
      // Close the panel and select the new track so its volume/effect settings open.
      setSelectedTool(null);
      dispatch(setSelectedItemId(id));
    },
    [currentTime, dispatch]
  );

  const handleCaptionsGenerated = useCallback(
    (generated: Caption[]) => {
      // Keep where the captions were dragged and how they were resized, unless a new slot was chosen.
      const prev = captions[0];
      const keep =
        prev && generated[0]?.position === prev.position
          ? { x: prev.x, y: prev.y, scale: prev.scale, rotation: prev.rotation }
          : { scale: prev?.scale, rotation: prev?.rotation };
      dispatch(setCaptions(generated.map((c) => ({ ...c, ...keep, type: "caption" as const }))));
    },
    [dispatch, captions]
  );

  // Undo / Clear in the Doodles panel: the store keeps exactly the strokes the panel lists.
  const handleDoodlesChange = useCallback(
    (paths: unknown[]) => {
      dispatch(setDoodles(paths as any));
    },
    [dispatch]
  );
  // A finished stroke on the DoodleCanvas: visible from now for the panel's duration.
  const handleDoodleStroke = useCallback(
    (stroke: { points: { x: number; y: number }[]; color: string; width: number }) => {
      dispatch(
        addDoodle({
          id: `doodle-${Date.now()}`,
          type: "doodle",
          points: stroke.points,
          color: stroke.color,
          width: stroke.width,
          startTime: currentTime,
          endTime: doodleDuration > 0 ? currentTime + doodleDuration : null, // 0 = until the end
        })
      );
    },
    [currentTime, doodleDuration, dispatch]
  );

  // Adds a sound effect at the playhead, closes the library and opens its settings
  // (volume, fades, voice effect) so the user sees where it went.
  const handleAddSoundFX = useCallback(
    (soundFX: { id: string; name: string; url: string; duration: number }) => {
      const id = `soundfx-${Date.now()}`;
      dispatch(
        addAudioTrack({
          id,
          trackId: soundFX.id,
          title: soundFX.name,
          artist: "Sound FX",
          url: soundFX.url,
          startTime: currentTime,
          duration: soundFX.duration,
          volume: 1.0,
          trimStart: 0,
          trimEnd: 0,
          originalDuration: soundFX.duration,
        })
      );
      setSelectedTool(null);
      dispatch(setSelectedItemId(id));
    },
    [currentTime, dispatch]
  );

  // Handle adding sticker
  const handleAddSticker = useCallback(
    (sticker: Omit<PanelSticker, "id">) => {
      const id = `sticker-${Date.now()}`;
      dispatch(
        addSticker({
          id,
          type: "sticker",
          name: sticker.name,
          imageUrl: sticker.imageUrl,
          category: sticker.category,
          x: 0.5,
          y: 0.45,
          scale: 1,
          rotation: 0,
          size: 0.3,
          startTime: currentTime,
          endTime: null,
        })
      );
      // Close the panel so the sticker is visible; it stays selected for timing/delete.
      setSelectedTool(null);
      dispatch(setSelectedItemId(id));
    },
    [currentTime, dispatch]
  );

  /** Layers shown as blocks on the timeline's overlay row. */
  const totalLength = clips.reduce(
    (sum: number, clip: any) => sum + ((clip.trimEnd ?? clip.duration) - (clip.trimStart ?? 0)),
    0
  );
  const layers = [
    ...texts.map((t: any) => ({ id: t.id, kind: "text" as LayerKind, label: t.text, startTime: t.startTime, endTime: t.endTime ?? totalLength })),
    ...stickers.map((t: any) => ({ id: t.id, kind: "sticker" as LayerKind, label: t.name, startTime: t.startTime, endTime: t.endTime ?? totalLength })),
    ...doodles.map((t: any) => ({ id: t.id, kind: "doodle" as LayerKind, label: "Doodle", startTime: t.startTime, endTime: t.endTime ?? totalLength })),
    ...captions.map((t: any) => ({ id: t.id, kind: "caption" as LayerKind, label: t.text, startTime: t.startTime, endTime: t.endTime })),
  ];
  const deleteLayer = useCallback(
    (id: string, kind: LayerKind) => {
      if (kind === "text") dispatch(removeText(id));
      else if (kind === "sticker") dispatch(removeSticker(id));
      else if (kind === "doodle") dispatch(removeDoodle(id));
      else dispatch(setCaptions(captions.filter((c: any) => c.id !== id)));
    },
    [dispatch, captions]
  );

  /**
   * An image placed on the video (Overlay tool and Paste). Stored as an image layer in the
   * stickers list, so it can be moved / pinched / rotated (EditLayers) and is baked on export.
   */
  const addImageLayer = useCallback(
    (uri: string, name: string, endTime: number | null, startTime = currentTime) => {
      dispatch(
        addSticker({
          id: `overlay-${Date.now()}`,
          type: "sticker",
          name,
          imageUrl: uri,
          category: "overlay",
          x: 0.5,
          y: 0.5,
          scale: 1,
          rotation: 0,
          size: 0.5,
          startTime,
          endTime,
        })
      );
    },
    [currentTime, dispatch]
  );

  const handleAddOverlay = useCallback(
    (overlay: Omit<OverlayItem, "id">) => {
      if (!overlay.uri) return;
      addImageLayer(overlay.uri, "Image overlay", overlay.endTime ?? null, overlay.startTime ?? currentTime);
      setSelectedTool(null);
    },
    [addImageLayer, currentTime]
  );

  // Handle cutout settings
  const handleApplyCutout = useCallback((settings: CutoutSettings) => {
    setCutoutSettings(settings);
  }, []);

  // Handle undo
  const performUndo = useCallback(() => {
    dispatch(undo());
  }, [dispatch]);

  // Handle redo
  const performRedo = useCallback(() => {
    dispatch(redo());
  }, [dispatch]);

  // Done: the edits already live in the shared editorSlice, so just return to the preview.
  // Export happens on the preview's Next, never here.
  const handleDone = () => {
    safeBack("/(main)/home");
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />

      {/* Top Bar */}
      <SafeAreaView style={styles.topBar} edges={["top"]}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" hitSlop={10}
          style={styles.closeButton}
          onPress={() => safeBack("/(main)/home")}
        >
          <Ionicons name="close" size={26} color="#fff" />
        </TouchableOpacity>

        <View style={styles.titleContainer} pointerEvents="none">
          <Text style={styles.titleText}>Edit</Text>
          {clips.length > 0 && (
            <Text style={styles.titleMeta}>
              {clips.length} {clips.length === 1 ? "clip" : "clips"} · {formatLength(totalLength)}
            </Text>
          )}
        </View>

        <View style={styles.topBarRight}>
          <TouchableOpacity
            style={styles.nextButton}
            onPress={handleDone}
            disabled={clips.length === 0}
          >
            <Text style={styles.nextButtonText}>Done</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* Video Preview */}
      <View style={styles.videoContainer}>
        <View style={[styles.videoWrapper, { aspectRatio: frameAspect }]}>
          {sequence.clip ? (
            <VideoPreviewWithOverlays
              player={sequence.player}
              photoUri={sequence.clip.type === "photo" ? sequence.clip.uri : undefined}
              currentTime={currentTime}
              overlays={overlays}
              cutoutSettings={cutoutSettings}
              trashTop={trashTop}
              liveText={textEditor}
              onEditText={editText}
              onDragChange={(dragging, overTrash) => setDrag({ dragging, overTrash })}
            />
          ) : (
            <View style={styles.videoPlaceholder}>
              <MaterialIcons name="videocam" size={48} color="#95836F" />
              <Text style={styles.videoPlaceholderText}>No video</Text>
            </View>
          )}
          {selectedTool === "doodles" && isDrawingMode && (
            <DoodleCanvas color={doodleBrushColor} brushSize={doodleBrushSize} onStroke={handleDoodleStroke} />
          )}
        </View>
      </View>

      {/* Fixed-height timeline, then the toolbar pinned to the bottom (photos too). */}
      <>
          <TimelineContainer
            clips={clips}
            overlays={overlays}
            audioTracks={audioTracks}
            layers={layers}
            currentTime={currentTime}
            isPlaying={isPlaying}
            selectedItemId={selectedItemId}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            onAddClip={handleAddClip}
            onSelectClip={(clipId: string) => dispatch(setSelectedItemId(clipId))}
            onDeleteClip={(clipId: string) => dispatch(removeClip(clipId))}
            onSelectOverlay={(overlayId: string) => dispatch(setSelectedItemId(overlayId))}
            onDeleteOverlay={(overlayId: string) => dispatch(removeOverlay(overlayId))}
            onSelectAudio={(trackId: string) => dispatch(setSelectedItemId(trackId))}
            onDeleteAudio={(trackId: string) => dispatch(removeAudioTrack(trackId))}
            onSelectLayer={(id: string) => dispatch(setSelectedItemId(id))}
            onDeleteLayer={deleteLayer}
            onPlayPress={togglePlayPause}
            onUndoPress={performUndo}
            onRedoPress={performRedo}
            onTimeChange={sequence.seek}
            onScrubStart={sequence.pause}
            onAddText={() => handleToolSelect("text")}
            onAddAudio={() => handleToolSelect("audio")}
          />

          <BottomToolbar
            selectedTool={selectedTool}
            onSelectTool={handleToolSelect}
            active={{
              audio: audioTracks.some((t: any) => isMusicTrack(t)),
              voice: audioTracks.some((t: any) => String(t.id).startsWith("voice-")),
              soundfx: audioTracks.some((t: any) => String(t.id).startsWith("soundfx-")),
              text: texts.length > 0,
              captions: captions.length > 0,
              stickers: stickers.some((t: any) => t.category !== "overlay"),
              overlay: stickers.some((t: any) => t.category === "overlay"),
              doodles: doodles.length > 0,
              links: links.length > 0,
              filters: !!filter,
              adjust: !!adjust && Object.values(adjust).some((v) => Number(v) !== 0),
            }}
          />
      </>

      {/* Tool-specific panels */}
      {selectedTool === "audio" && (
        <MusicLibraryModal
          visible
          onCancel={() => setSelectedTool(null)}
          onSelect={(track) => {
            handleAddAudio(track);
            setSelectedTool(null);
          }}
        />
      )}

      {selectedTool === "voice" && (
        <VoiceToolPanel
          onClose={() => setSelectedTool(null)}
          onAddVoice={handleAddVoice}
          currentTime={currentTime}
        />
      )}

      {selectedTool === "captions" && (
        <CaptionsToolPanel
          onClose={() => setSelectedTool(null)}
          onCaptionsGenerated={handleCaptionsGenerated}
          videoUri={currentVideoUri}
          videoDuration={totalLength}
          initialCaptions={captions}
        />
      )}

      {selectedTool === "adjust" && (
        <AdjustToolPanel
          onClose={() => setSelectedTool(null)}
          onAdjustmentsChange={(next) => dispatch(setAdjust(next))}
          initialAdjustments={adjust}
        />
      )}

      {selectedTool === "filters" && clips[0] && (
        <FilterSheet
          mediaType={clips[0].type === "photo" ? "photo" : "video"}
          sourceUri={clips[0].uri}
          filter={filter}
          bottomInset={insets.bottom}
          onChange={(next) => dispatch(setFilter(next))}
          onDone={() => setSelectedTool(null)}
        />
      )}

      {selectedTool === "doodles" && (
        <DoodlesToolPanel
          onClose={() => {
            setSelectedTool(null);
            setIsDrawingMode(false);
          }}
          onDoodlesChange={handleDoodlesChange}
          currentTime={currentTime}
          videoDuration={clips.reduce(
            (sum: number, clip: any) => sum + ((clip.trimEnd || clip.duration) - (clip.trimStart || 0)),
            0
          )}
          initialDoodles={doodles}
          duration={doodleDuration}
          onDurationChange={setDoodleDuration}
          isDrawingMode={isDrawingMode}
          onDrawingModeChange={setIsDrawingMode}
          brushColor={doodleBrushColor}
          onBrushColorChange={setDoodleBrushColor}
          brushSize={doodleBrushSize}
          onBrushSizeChange={setDoodleBrushSize}
        />
      )}

      {selectedTool === "soundfx" && (
        <SoundFXToolPanel
          onClose={() => setSelectedTool(null)}
          onAddSoundFX={handleAddSoundFX}
          currentTime={currentTime}
        />
      )}

      {selectedTool === "stickers" && (
        <StickersToolPanel
          onClose={() => setSelectedTool(null)}
          onAddSticker={handleAddSticker}
          currentTime={currentTime}
          videoDuration={clips.reduce(
            (sum: number, clip: any) => sum + ((clip.trimEnd || clip.duration) - (clip.trimStart || 0)),
            0
          )}
        />
      )}

      {selectedTool === "overlay" && (
        <OverlayToolPanel
          onClose={() => setSelectedTool(null)}
          onAddOverlay={handleAddOverlay}
          currentTime={currentTime}
          videoDuration={clips.reduce(
            (sum: number, clip: any) => sum + ((clip.trimEnd || clip.duration) - (clip.trimStart || 0)),
            0
          )}
          existingOverlays={overlays}
        />
      )}

      {selectedTool === "links" && (
        <LinksToolPanel
          current={links[0] ? { url: links[0].url, label: links[0].label } : null}
          onClose={() => setSelectedTool(null)}
          onRemove={() => {
            links.forEach((l: any) => dispatch(removeLink(l.id)));
            setSelectedTool(null);
          }}
          onSave={(link) => {
            // One link per post: replace any earlier one.
            links.forEach((l: any) => dispatch(removeLink(l.id)));
            dispatch(
              addLink({
                id: `link-${Date.now()}`,
                type: "link",
                url: link.url,
                label: link.label,
                startTime: 0,
                endTime: null,
                x: 0.5,
                y: 0.85,
                scale: 1,
                rotation: 0,
              })
            );
            setSelectedTool(null);
          }}
        />
      )}

      {/* Cutout is hidden from the toolbar until background removal exists (BACKEND_CHANGES.md, part C). */}
      {selectedTool === "cutout" && (
        <CutoutToolPanel
          onClose={() => setSelectedTool(null)}
          onApplyCutout={handleApplyCutout}
          currentSettings={cutoutSettings}
        />
      )}

      {/* Settings for the clip, audio track or layer tapped on the timeline. */}
      {!selectedTool && !textEditor && <SelectionPanel totalLength={totalLength} />}

      {drag.dragging && <TrashZone bottomInset={insets.bottom} active={drag.overTrash} />}

      {textEditor && (
        <TextEditorOverlay
          draft={textEditor.draft}
          onChange={setTextDraft}
          onDone={finishText}
          onCancel={cancelText}
        />
      )}

      {importingClip && (
        <View style={styles.exportModal}>
          <ActivityIndicator color="#fff" size="large" />
          <Text style={styles.exportModalMessage}>Preparing clip...</Text>
        </View>
      )}

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },

  // Top Bar
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: "#000",
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  titleContainer: {
    flex: 1,
    alignItems: "center",
    marginHorizontal: 12,
  },
  titleText: {
    color: "#F7F1E8",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  titleMeta: {
    color: "#95836F",
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 1,
    fontVariant: ["tabular-nums"],
  },
  topBarRight: {
    flexDirection: "row",
    alignItems: "center",
  },
  nextButton: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: EDITOR_ACCENT,
    height: 36,
    paddingHorizontal: 18,
    borderRadius: 999,
    minWidth: 72,
  },
  nextButtonText: {
    color: "#17100A",
    fontSize: 14,
    fontFamily: "Inter_700Bold",
  },

  // Video Preview
  // Takes the space left between the top bar and the timeline; the 9:16 preview fits inside.
  videoContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
  },
  videoWrapper: {
    height: "100%",
    aspectRatio: 9 / 16,
    borderRadius: PREVIEW_RADIUS,
    overflow: "hidden",
    backgroundColor: "#241A11",
  },
  video: {
    width: "100%",
    height: "100%",
  },
  videoPlaceholder: {
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  videoPlaceholderText: {
    color: "#BBAA96",
    fontSize: 14, fontFamily: "Inter_400Regular",
    marginTop: 8,
  },

  // Export Progress
  exportModal: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1000,
  },
  exportModalContent: {
    backgroundColor: "#241A11",
    borderRadius: 20,
    padding: 24,
    width: "80%",
    alignItems: "center",
  },
  exportModalTitle: {
    color: "#F7F1E8",
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 12,
  },
  exportModalMessage: {
    color: "#BBAA96",
    fontSize: 14, fontFamily: "Inter_400Regular",
    marginBottom: 16,
  },
  progressBarContainer: {
    width: "100%",
    height: 8,
    backgroundColor: "#3A2B1D",
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 12,
  },
  progressBar: {
    height: "100%",
    backgroundColor: "#EC9A15",
  },
  progressText: {
    color: "#EC9A15",
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
});
