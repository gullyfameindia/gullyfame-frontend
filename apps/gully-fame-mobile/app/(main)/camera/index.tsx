import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Ionicons } from "@expo/vector-icons";
import { toastError } from "@/components/ui/Toast";
import { validatePickedAsset } from "@/utils/fileValidation";
import { AppState, View, Text, TouchableOpacity, StyleSheet, StatusBar, Platform, Animated, Modal, ScrollView, Alert, Linking, PanResponder,  InteractionManager } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { applyClipSpeed } from "@modules/video-editor/camera-module/utils/clipSpeed";
import { 
  Camera, 
  useCameraDevice, 
  useVideoOutput,
  type CameraRef,
} from "react-native-vision-camera";
import { useCameraPermission, useMicrophonePermission } from "react-native-vision-camera/lib/hooks/usePermission";
import { router, useLocalSearchParams, useFocusEffect } from "expo-router";
import { safeBack } from "@/utils/safeBack";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import TopBar from "@modules/video-editor/camera-module/components/capture/TopBar";
import ToolRail from "@modules/video-editor/camera-module/components/capture/ToolRail";
import CaptureControls from "@modules/video-editor/camera-module/components/capture/CaptureControls";
import BottomTabs, { type CaptureTab } from "@modules/video-editor/camera-module/components/capture/BottomTabs";
import LensCarousel, { LENS_REMOVE_ROW } from "@modules/video-editor/camera-module/components/capture/LensCarousel";
import LensOverlay from "@modules/video-editor/camera-module/components/capture/LensOverlay";
import LensBar from "@modules/video-editor/camera-module/components/capture/LensBar";
import { useLenses, type Lens } from "@modules/video-editor/camera-module/components/capture/lenses";
import { LENSES_ENABLED } from "@/config/features";
import { clearCameraSession, loadCameraSession, saveCameraSession } from "@/utils/cameraSession";
import * as Haptics from "expo-haptics";
import { importGalleryAsset } from "@modules/video-editor/camera-module/utils/clipImport";
import {
  DEFAULT_QUALITY,
  FRAME_RATES,
  QUALITY_OPTIONS,
  deviceSupportsQuality,
  qualityById,
  type FrameRate,
  type QualityId,
} from "@modules/video-editor/camera-module/utils/videoQuality";

import MusicLibraryModal from "@/components/MusicLibraryModal";
import { listFilters } from "@api/services/filterLibraryService";
import { getLatestDraft, type PublishedReel } from "@api/services/videoUploadService";
import { matchPresetByName } from "@modules/video-editor/camera-module/components/preview/filterPresets";
import { CloseIcon } from "@/icons";
import { Skeleton, SkeletonGrid, SkeletonList } from "@/components/Skeleton/Skeleton";

/** Remembers the last quality the user picked. */
const QUALITY_STORAGE_KEY = "camera.videoQuality";

// ============================================================================
// CAMERA IMPLEMENTATION CHOICE: Set CAMERA_USE_EXPO_CAMERA to true to use expo-camera,
// or false to use react-native-vision-camera (v5.2.3, TextureView/compatible mode on Android)
// ============================================================================
const CAMERA_USE_EXPO_CAMERA = false;

/** Playable address of a music-library track (the library sends `url`, older code used `uri`). */
const musicUrlOf = (track: any): string => (track ? String(track.url || track.uri || track.audioUrl || "") : "");

type RecordingMode = "video" | "photo";
type CameraFacing = "front" | "back";
type FlashMode = "off" | "on" | "auto";
type SpeedOption = 0.5 | 1 | 1.5 | 2 | 3 | 5;
/** Speed button order: each tap moves to the next one. */
const SPEED_STEPS: SpeedOption[] = [0.5, 1, 1.5, 2, 3, 5];
/** Zoom buttons; only the levels the current lens supports are shown. */
const ZOOM_STEPS = [1, 2, 3, 4];
type TimerOption = 15 | 30 | 60 | 0;

interface VideoClip {
  id: string;
  uri: string;
  duration: number;
  /** Gallery photos are "photo"; recordings default to video. */
  type?: "video" | "photo";
  thumbnail?: string;
  speed?: SpeedOption;
  musicTrack?: {
    id?: string;
    uri?: string;
    title?: string;
    artist?: string;
    duration?: number;
    startTime?: number; // in milliseconds
  } | null;
  filter?: any;
  /** Lens applied while recording; not burned into video yet, the editor/export must apply it. */
  lens?: Pick<Lens, "id" | "name" | "overlayUrl" | "overlayRect"> | null;
  resolution?: string;
  frameRate?: number;
}

interface CameraFormat {
  resolution: QualityId;
  frameRate: FrameRate;
}

export default function TikTokCameraScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<CaptureTab>("camera");
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isFocused, setIsFocused] = useState(false);
  const [appState, setAppState] = useState(AppState.currentState);
  const [transitionComplete, setTransitionComplete] = useState(false);
  const [, setMountError] = useState<string | null>(null);
  const transitionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      setMountError(null);
      
      // Wait for screen transition to complete before mounting camera surface
      if (transitionTimeoutRef.current) {
        clearTimeout(transitionTimeoutRef.current);
      }
      
      transitionTimeoutRef.current = setTimeout(() => {
        const task = InteractionManager.runAfterInteractions(() => {
          setTransitionComplete(true);
        });
        return () => task.cancel();
      }, 300);

      return () => {
        setIsFocused(false);
        setTransitionComplete(false);
        if (transitionTimeoutRef.current) {
          clearTimeout(transitionTimeoutRef.current);
        }
      };
    }, [])
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setAppState(state);
      if (state !== "active") {
        setTransitionComplete(false);
      } else if (isFocused) {
        // When returning to active, remount camera
        setTimeout(() => {
          setTransitionComplete(true);
        }, 300);
      }
    });
    return () => subscription.remove();
  }, [isFocused]);

  const params = useLocalSearchParams();
  const competitionId = params.competitionId ? String(params.competitionId) : null;
  const competitionName = params.competitionName ? String(params.competitionName) : null;

  // The preview screen's "Discard" navigates back here with a fresh `reset` param.
  useEffect(() => {
    if (params.reset) setRecordedClips([]);
  }, [params.reset]);
  const entryFee = params.entryFee ? String(params.entryFee) : null;



  // Declare facing state BEFORE using it in useCameraDevice
  const [facing, setFacing] = useState<CameraFacing>("back");
  const [flashEnabled, setFlashEnabled] = useState<FlashMode>("off");

  // Vision-camera permission and device hooks (v5)
  const cameraPermission = useCameraPermission();
  const micPermission = useMicrophonePermission();
  
  // Device hook - now facing is defined
  const device = useCameraDevice(facing);
  // 1x-4x like the old editor, limited to what this lens can do.
  const zoomLevels = ZOOM_STEPS.filter((level) => level <= (device?.maxZoom ?? 1) && level >= (device?.minZoom ?? 1));
  
  // What the user picked; the camera uses the closest quality this lens supports (cameraFormat below).
  const [selectedCameraFormat, setSelectedCameraFormat] = useState<CameraFormat>(DEFAULT_QUALITY);
  useEffect(() => {
    AsyncStorage.getItem(QUALITY_STORAGE_KEY)
      .then((raw) => {
        const saved = raw ? JSON.parse(raw) : null;
        if (saved && QUALITY_OPTIONS.some((q) => q.id === saved.resolution) && FRAME_RATES.includes(saved.frameRate)) {
          setSelectedCameraFormat({ resolution: saved.resolution, frameRate: saved.frameRate });
        }
      })
      .catch(() => undefined);
  }, []);
  const chooseCameraFormat = (next: CameraFormat) => {
    setSelectedCameraFormat(next);
    AsyncStorage.setItem(QUALITY_STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
  };
  // Qualities and frame rates this lens can record.
  const { supportedQualities, supportedFrameRates } = useMemo(() => {
    if (!device) return { supportedQualities: [QUALITY_OPTIONS[0]], supportedFrameRates: [30] as FrameRate[] };
    let sizes: { width: number; height: number }[] = [];
    try {
      sizes = device.getSupportedResolutions("video");
    } catch {
      sizes = [];
    }
    const qualities = QUALITY_OPTIONS.filter((q, i) => i === 0 || deviceSupportsQuality(sizes, q));
    const rates = FRAME_RATES.filter((fps) => {
      try {
        return device.supportsFPS(fps);
      } catch {
        return fps === 30;
      }
    });
    return { supportedQualities: qualities, supportedFrameRates: rates.length ? rates : ([30] as FrameRate[]) };
  }, [device]);
  // The user's pick, lowered to what this lens can do (e.g. 4K back camera, 1080p front camera).
  const cameraFormat = useMemo<CameraFormat>(() => {
    const wanted = QUALITY_OPTIONS.findIndex((q) => q.id === selectedCameraFormat.resolution);
    const quality = [...supportedQualities].reverse().find((q) => QUALITY_OPTIONS.indexOf(q) <= wanted) ?? supportedQualities[0];
    const frameRate = supportedFrameRates.includes(selectedCameraFormat.frameRate)
      ? selectedCameraFormat.frameRate
      : supportedFrameRates.filter((f) => f <= selectedCameraFormat.frameRate).pop() ?? supportedFrameRates[0];
    return { resolution: quality.id, frameRate };
  }, [selectedCameraFormat, supportedQualities, supportedFrameRates]);

  // Video output for vision-camera recording (v5 API), at the chosen resolution.
  const videoOutput = useVideoOutput({
    enableAudio: true,
    targetResolution: qualityById(cameraFormat.resolution).record,
  });
  // Resolution first, then frame rate: when a lens can't do both, it keeps the resolution.
  const cameraConstraints = useMemo(
    () => [{ resolutionBias: videoOutput }, { fps: cameraFormat.frameRate }],
    [videoOutput, cameraFormat.frameRate]
  );

  // Video only: photo capture is not allowed, so the mode never changes.
  const [recordingMode] = useState<RecordingMode>("video");
  // Read by the shutter handler so it never acts on a stale mode.
  const modeRef = useRef<RecordingMode>("video");
  useEffect(() => {
    modeRef.current = recordingMode;
  }, [recordingMode]);
  // Photo capture was removed, so nothing is ever "capturing"; kept for the shutter's disabled state.
  const [isCapturing] = useState(false);
  const [shutterFlash] = useState(() => new Animated.Value(0));
  const { lenses, loading: lensesLoading, toggleSaved: toggleLensSaved } = useLenses();
  const [lensCarouselOpen, setLensCarouselOpen] = useState(false);
  const [selectedLensId, setSelectedLensId] = useState<string | null>(null);
  const selectedLens = lenses.find((lens) => lens.id === selectedLensId) ?? null;
  const [isRecording, setIsRecording] = useState(false);

  // "Continue your draft": the latest draft saved on the server (GET /reels/draft).
  const [latestDraft, setLatestDraft] = useState<PublishedReel | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getLatestDraft()
        .then((draft) => {
          if (active) setLatestDraft(draft && draft.video_url ? draft : null);
        })
        .catch(() => {
          if (active) setLatestDraft(null);
        });
      return () => {
        active = false;
      };
    }, [])
  );
  const openLatestDraft = () => {
    if (!latestDraft) return;
    router.push({
      pathname: "/(main)/upload/post",
      params: {
        clips: JSON.stringify([{ id: `draft-${latestDraft._id}`, uri: latestDraft.video_url, duration: 0, type: "video" }]),
        mediaType: "video",
        caption: latestDraft.caption || "",
        draftReelId: latestDraft._id,
        draftThumb: latestDraft.thumbnail_url || "",
        ...(latestDraft.competition ? { competitionId: String(latestDraft.competition) } : {}),
      },
    } as any);
  };
  const [, setRecordingTime] = useState("00:00");
  const [cameraReady, setCameraReady] = useState(false);
  const [recordedClips, setRecordedClips] = useState<VideoClip[]>([]);
  // Read when recording starts, so the music continues from the end of the clips so far.
  const recordedClipsRef = useRef<VideoClip[]>([]);
  useEffect(() => {
    recordedClipsRef.current = recordedClips;
  }, [recordedClips]);

  // Keep the clip list on disk so recordings survive Android closing the app before posting.
  // Saving starts only after the restore check, so the empty initial list can't wipe a saved session.
  const clipSessionReady = useRef(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await loadCameraSession<VideoClip>(competitionId);
      if (cancelled) return;
      if (saved.length === 0) {
        clipSessionReady.current = true;
        return;
      }
      Alert.alert(
        "Continue your recording?",
        `You have ${saved.length} unposted clip${saved.length === 1 ? "" : "s"} from last time.`,
        [
          {
            text: "Discard",
            style: "destructive",
            onPress: () => {
              clipSessionReady.current = true;
              clearCameraSession();
            },
          },
          {
            text: "Continue",
            onPress: () => {
              clipSessionReady.current = true;
              setRecordedClips((current) => (current.length > 0 ? [...saved, ...current] : saved));
            },
          },
        ],
        { cancelable: false }
      );
    })();
    return () => {
      cancelled = true;
    };
    // Checked once, when the camera opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!clipSessionReady.current) return;
    saveCameraSession(recordedClips, competitionId);
  }, [recordedClips, competitionId]);
  const [, setCurrentRecordingSegments] = useState<string[]>([]); // Track segments during camera flip
  const [selectedClipIndex, setSelectedClipIndex] = useState<number | null>(null);
  const [selectedMusicTrack, setSelectedMusicTrack] = useState<any | null>(null);
  const [filterList, setFilterList] = useState<any[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<any | null>(null);
  const [loadingFilters, setLoadingFilters] = useState(false);
  const [showFilterPopup, setShowFilterPopup] = useState(false);

  const [currentZoom, setCurrentZoom] = useState<number>(1);
  const [showHDPopup, setShowHDPopup] = useState(false);

  const [selectedSpeed, setSelectedSpeed] = useState<SpeedOption>(1);
  const [maxRecordingDuration, setMaxRecordingDuration] = useState<TimerOption>(30);
  const [showSpeedPopup, setShowSpeedPopup] = useState(false);
  const [showTimerPopup, setShowTimerPopup] = useState(false);
  const [showMusicPickerModal, setShowMusicPickerModal] = useState(false);
  const [speedPopupPos] = useState({ x: 0, y: 0 });
  const [timerPopupPos] = useState({ x: 0, y: 0 });
  const [filterPopupPos] = useState({ x: 0, y: 0 });
  const [showFilterLabel, setShowFilterLabel] = useState(false);
  const [filterLabelOpacity] = useState(new Animated.Value(0));
  const [showFilterGrid, setShowFilterGrid] = useState(false);

  // Audio playback state
  // Background music: plays while recording (at 1/speed, so it sounds right after the speed
  // change) and continues across clips. It is also attached to the post on Next.
  const musicPlayerRef = useRef<AudioPlayer | null>(null);

  const cameraRef = useRef<CameraRef | null>(null);
  const recordingRef = useRef<any>(null);
  const isCameraFlipping = useRef<boolean>(false); // Track if we're flipping camera during recording
  const autoStopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null); // Track auto-stop timer
  const [progressAnim] = useState(() => new Animated.Value(0));
  const [toolbarOpacity] = useState(() => new Animated.Value(1));
  const [clipBarTranslateY] = useState(() => new Animated.Value(0));
  const [zoomMenuScale] = useState(() => new Animated.Value(0));
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingStartTime = useRef<number>(0);
  // Start of the current segment. A camera flip mid-recording ends one file and starts the next.
  const segmentStartTime = useRef<number>(0);
  const filterLabelTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCameraReady = () => {
    setCameraReady(true);
    
    // If we were recording before camera flip, automatically resume recording
    // This creates a seamless experience where recording continues after flip
    if (isRecording && !recordingRef.current && isCameraFlipping.current) {
      // Small delay to ensure camera is fully ready
      setTimeout(() => {
        if (isRecording && !recordingRef.current) {
          isCameraFlipping.current = false; // Clear flag before starting new segment
          startRecording();
        }
      }, 200);
    }
  };

  const resetRecordingUI = () => {
    try {
      musicPlayerRef.current?.pause();
    } catch { /* player already released */
    }
    Animated.timing(toolbarOpacity, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start();
    Animated.spring(clipBarTranslateY, {
      toValue: 0,
      useNativeDriver: true,
      tension: 50,
      friction: 8,
    }).start();
    Animated.spring(zoomMenuScale, {
      toValue: 0,
      useNativeDriver: true,
      tension: 50,
      friction: 8,
    }).start();
    progressAnim.setValue(0);
  };

  const startRecording = async () => {

    if (isRecording && recordingRef.current) {
      return;
    }

    if (!micPermission.hasPermission) {
      try {
        const granted = await micPermission.requestPermission();
        if (!granted) {
          Alert.alert(
            "Microphone Permission Required",
            "We need access to your microphone to record videos with audio.",
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Open Settings",
                onPress: () => Linking.openSettings(),
              },
            ]
          );
          return;
        }
      } catch {
        return;
      }
    }

    if (!cameraRef.current) {
      Alert.alert("Error", "Camera not ready. Please wait a moment and try again.");
      return;
    }

    if (!cameraReady) {
      Alert.alert("Error", "Camera is warming up. Please try again.");
      return;
    }

    const isResuming = isRecording; // True if resuming after camera flip

    if (!isResuming) {
      // Fresh start - set initial state
      setIsRecording(true);
      recordingStartTime.current = Date.now();
    } else { /* intentionally ignored */
    }

    // Only animate UI on fresh start, not when resuming
    if (!isResuming) {
      Animated.timing(toolbarOpacity, {
        toValue: 0.3,
        duration: 200,
        useNativeDriver: true,
      }).start();

      Animated.spring(clipBarTranslateY, {
        toValue: -80,
        useNativeDriver: true,
        tension: 50,
        friction: 8,
      }).start();

      Animated.spring(zoomMenuScale, {
        toValue: 1,
        useNativeDriver: true,
        tension: 50,
        friction: 8,
      }).start();

      const maxDuration = maxRecordingDuration > 0 ? maxRecordingDuration : 60;
      progressAnim.setValue(0);
      Animated.timing(progressAnim, {
        toValue: 1,
        duration: maxDuration * 1000,
        useNativeDriver: false,
      }).start();
    }

    try {
      
      // Start the music on a fresh start (a camera flip keeps it playing). It picks up where the
      // clips recorded so far end, in final-video time, so the song continues across clips.
      if (!isResuming && musicPlayerRef.current && selectedMusicTrack) {
        try {
          const player = musicPlayerRef.current;
          const doneSeconds = recordedClipsRef.current.reduce(
            (sum, clip) => sum + (clip.duration || 0) / (clip.speed || 1),
            0
          );
          player.setPlaybackRate(1 / selectedSpeed, "high");
          await player.seekTo((Number(selectedMusicTrack.startTime) || 0) + doneSeconds);
          player.play();
        } catch {
          // Record without music if playback fails.
        }
      }

      // Vision-camera v5 recording via videoOutput.createRecorder()
      if (!videoOutput) {
        throw new Error("Video output not available");
      }

      const recorder = await videoOutput.createRecorder({});
      segmentStartTime.current = Date.now();

      await recorder.startRecording(
        (filePath: string, reason: string) => {
          const segmentDuration = (Date.now() - segmentStartTime.current) / 1000;

          // Every recorded file becomes its own clip, so a camera flip mid-recording keeps all
          // footage (the editor plays and exports clips in sequence).
          const buildClip = (uri: string, duration: number): VideoClip => ({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              uri,
              duration,
              speed: selectedSpeed,
              musicTrack: selectedMusicTrack ? {
                id: selectedMusicTrack.id || selectedMusicTrack._id,
                uri: musicUrlOf(selectedMusicTrack),
                title: selectedMusicTrack.title || selectedMusicTrack.name,
                artist: selectedMusicTrack.artist || selectedMusicTrack.singer,
                duration: selectedMusicTrack.duration,
                startTime: selectedMusicTrack.startTime || 0,
              } : null,
              filter: selectedFilter,
              lens: selectedLens
                ? {
                    id: selectedLens.id,
                    name: selectedLens.name,
                    overlayUrl: selectedLens.overlayUrl,
                    overlayRect: selectedLens.overlayRect,
                  }
                : null,
              resolution: cameraFormat.resolution,
              frameRate: cameraFormat.frameRate,
          });

          if (isCameraFlipping.current) {
            // Mid-recording segment from a camera flip: keep it, recording resumes on the other camera.
            setRecordedClips((prev) => [...prev, buildClip(`file://${filePath}`, segmentDuration)]);
            recordingRef.current = null;
            return;
          }

          // Final stop.
          setRecordedClips((prev) => [...prev, buildClip(`file://${filePath}`, segmentDuration)]);
          setCurrentRecordingSegments([]);

          setIsRecording(false);
          recordingRef.current = null;
          resetRecordingUI();
        },
        (error: Error) => {
          Alert.alert("Recording Error", error?.message || "Failed during recording");
          setIsRecording(false);
          setCurrentRecordingSegments([]); // Clear segments on error
          isCameraFlipping.current = false;
          recordingRef.current = null;
          resetRecordingUI();
        }
      );

      recordingRef.current = recorder;

      // Set auto-stop timer only on fresh start, not when resuming after camera flip
      if (!isResuming) {
        const maxDuration = maxRecordingDuration > 0 ? maxRecordingDuration : 60;
        
        // Clear any existing auto-stop timer
        if (autoStopTimeoutRef.current) {
          clearTimeout(autoStopTimeoutRef.current);
        }
        
        autoStopTimeoutRef.current = setTimeout(() => {
          if (recordingRef.current) {
            isCameraFlipping.current = false; // Ensure final stop
            recordingRef.current.stopRecording();
          }
        }, maxDuration * 1000);
        
      } else {
        // When resuming, calculate remaining time and set new timer
        const elapsed = (Date.now() - recordingStartTime.current) / 1000;
        const maxDuration = maxRecordingDuration > 0 ? maxRecordingDuration : 60;
        const remaining = maxDuration - elapsed;
        
        if (remaining > 0) {
          
          // Clear any existing auto-stop timer
          if (autoStopTimeoutRef.current) {
            clearTimeout(autoStopTimeoutRef.current);
          }
          
          autoStopTimeoutRef.current = setTimeout(() => {
            if (recordingRef.current) {
              isCameraFlipping.current = false; // Ensure final stop
              recordingRef.current.stopRecording();
            }
          }, remaining * 1000);
        } else {
          // Time already expired, stop immediately
          if (recordingRef.current) {
            isCameraFlipping.current = false;
            recordingRef.current.stopRecording();
          }
        }
      }
    } catch (error: any) {
      setIsRecording(false);
      setCurrentRecordingSegments([]);
      recordingRef.current = null;
      isCameraFlipping.current = false;
      resetRecordingUI();
      Alert.alert("Recording Error", error?.message || "Failed to start recording.");
    }
  };

  const stopRecording = async () => {
    if (!isRecording) return;


    // CRITICAL: Ensure this is treated as a FINAL stop, not a camera flip
    isCameraFlipping.current = false;

    // Clear auto-stop timer
    if (autoStopTimeoutRef.current) {
      clearTimeout(autoStopTimeoutRef.current);
      autoStopTimeoutRef.current = null;
    }

    try {
      // Stop music playback
      try {
        musicPlayerRef.current?.pause();
      } catch { /* player already released */
      }

      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }

      if (recordingRef.current) {
        await recordingRef.current.stopRecording();
      } else {
        setIsRecording(false);
        setCurrentRecordingSegments([]);
        resetRecordingUI();
      }
    } catch {
      setIsRecording(false);
      setCurrentRecordingSegments([]);
      recordingRef.current = null;
      resetRecordingUI();
    }
  };

  // Countdown timer (3 s / 10 s) before recording starts; tapping the shutter again cancels it.
  const [countdownSetting, setCountdownSetting] = useState<0 | 3 | 10>(0);
  const [countdownLeft, setCountdownLeft] = useState<number | null>(null);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelCountdown = () => {
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    countdownIntervalRef.current = null;
    setCountdownLeft(null);
  };
  useEffect(() => () => {
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
  }, []);

  /** Single entry point for the shutter (normal button and lens carousel centre icon). Video only. */
  const handleShutterPress = () => {
    if (countdownLeft !== null) {
      cancelCountdown();
      return;
    }
    if (!isRecording && countdownSetting > 0) {
      let left: number = countdownSetting;
      setCountdownLeft(left);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      countdownIntervalRef.current = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          cancelCountdown();
          handleRecordPressRef.current();
        } else {
          setCountdownLeft(left);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        }
      }, 1000);
      return;
    }
    handleRecordPress();
  };

  const openLenses = () => {
    setLensCarouselOpen(true);
    if (!selectedLensId && lenses[0]) setSelectedLensId(lenses[0].id);
  };

  const closeLenses = () => {
    setLensCarouselOpen(false);
    setSelectedLensId(null);
  };

  const handleRecordPress = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };
  // The countdown fires after a delay, so it calls the latest handler through this ref.
  const handleRecordPressRef = useRef(handleRecordPress);
  useEffect(() => {
    handleRecordPressRef.current = handleRecordPress;
  });

  const deleteClip = (clipId: string) => {
    Alert.alert("Discard this clip?", "Are you sure you want to delete this clip?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: () => {
          setRecordedClips((prev) => prev.filter((clip) => clip.id !== clipId));
          if (selectedClipIndex !== null) {
            setSelectedClipIndex(null);
          }
        },
      },
    ]);
  };

  const toggleCamera = async () => {
    const wasRecording = isRecording;
    
    // CRITICAL: Turn off flash before flipping camera
    // Front camera doesn't have flash, so this prevents crash
    if (flashEnabled !== "off") {
      setFlashEnabled("off");
      // Wait a moment for flash to turn off
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    
    // If currently recording, stop the current segment (but keep isRecording true)
    if (wasRecording && recordingRef.current) {
      isCameraFlipping.current = true; // Mark that we're flipping during recording
      try {
        // Stop current recording segment
        await recordingRef.current.stopRecording();
        // isRecording stays true, will auto-resume after camera switch
      } catch {
        isCameraFlipping.current = false;
      }
    }
    
    // Flip the camera - recording will auto-resume in handleCameraReady
    setCameraReady(false);
    // The other lens has its own zoom range: start it at 1x.
    setCurrentZoom(1);
    setFacing((prev) => (prev === "back" ? "front" : "back"));
  };

  const handleClose = () => {
    if (recordedClips.length > 0) {
      Alert.alert(
        "Discard Recording?",
        "You have recorded clips. Are you sure you want to go back?",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Discard",
            style: "destructive",
            onPress: () => {
              setRecordedClips([]);
              safeBack("/(main)/home");
            },
          },
        ]
      );
    } else {
      router.replace("/(main)");
    }
  };

  const toggleFlash = () => {
    setFlashEnabled((prev) => {
      if (prev === "off") return "on";
      if (prev === "on") return "auto";
      return "off";
    });
  };

  const pickFromGallery = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        // Video only: photo posts are not allowed.
        mediaTypes: ImagePicker.MediaTypeOptions.Videos,
        allowsEditing: false,
        quality: 1,
      });

      if (result.canceled) return;

      const asset = result.assets?.[0];
      if (!asset) return;

      const invalid = validatePickedAsset(asset, ["video"]);
      if (invalid) {
        toastError(invalid);
        return;
      }

      // True duration in seconds (the picker reports ms) and rotation baked into the pixels.
      const media = await importGalleryAsset(asset);
      const clip: VideoClip = {
        id: `gallery-${Date.now()}`,
        uri: media.uri,
        duration: media.duration,
        type: media.type,
        thumbnail: media.type === "video" ? media.uri : undefined,
        // Speed is for clips recorded here; a gallery video keeps its own speed.
        speed: 1,
        musicTrack: selectedMusicTrack,
        filter: selectedFilter,
        resolution: cameraFormat.resolution,
        frameRate: cameraFormat.frameRate,
      };

      setRecordedClips((prev) => [...prev, clip]);
    } catch { /* intentionally ignored */
    }
  };

  const [preparingClips, setPreparingClips] = useState(false);
  const handleNext = async () => {
    if (preparingClips) return;
    if (recordedClips.length === 0) {
      Alert.alert("No Clips", "Please record at least one clip before proceeding.");
      return;
    }

    // Each clip keeps the speed it was recorded at; apply it to the file now (0.5x to 5x).
    setPreparingClips(true);
    let clipsWithMetadata: VideoClip[];
    try {
      clipsWithMetadata = [];
      for (const clip of recordedClips) {
        const speed = clip.speed || 1;
        const uri = clip.type !== "photo" && speed !== 1 ? await applyClipSpeed(clip.uri, speed) : clip.uri;
        clipsWithMetadata.push({
          ...clip,
          uri,
          duration: speed !== 1 ? clip.duration / speed : clip.duration,
          speed: 1,
          musicTrack: selectedMusicTrack,
          filter: selectedFilter,
          // The quality each clip was recorded at (it may have changed between clips).
          resolution: clip.resolution ?? cameraFormat.resolution,
          frameRate: clip.frameRate ?? cameraFormat.frameRate,
        });
      }
    } catch {
      setPreparingClips(false);
      Alert.alert("Couldn't prepare your video", "Applying the speed failed. Please try again.");
      return;
    }
    setPreparingClips(false);

    // The chosen music goes to the editor, so the post screen shows it and publishes it.
    const musicUrl = musicUrlOf(selectedMusicTrack);
    const music = selectedMusicTrack && musicUrl
      ? JSON.stringify({
          trackId: selectedMusicTrack._id ?? selectedMusicTrack.id ?? "",
          title: selectedMusicTrack.title || selectedMusicTrack.name || "Music",
          artist: selectedMusicTrack.artist || selectedMusicTrack.singer || "",
          url: musicUrl,
          duration: Number(selectedMusicTrack.duration) || 0,
          startOffset: Number(selectedMusicTrack.startTime) || 0,
        })
      : undefined;

    router.push({
      pathname: "/(main)/upload/preview",
      params: {
        clips: JSON.stringify(clipsWithMetadata),
        mediaType: "video",
        ...(music && { music }),
        ...(competitionId && { competitionId }),
        ...(competitionName && { competitionName }),
        ...(entryFee && { entryFee }),
      },
    });
  };

  const showFilterLabelBriefly = () => {
    if (filterLabelTimeoutRef.current) {
      clearTimeout(filterLabelTimeoutRef.current);
    }

    setShowFilterLabel(true);
    Animated.sequence([
      Animated.timing(filterLabelOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.delay(800),
      Animated.timing(filterLabelOpacity, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();

    filterLabelTimeoutRef.current = setTimeout(() => {
      setShowFilterLabel(false);
    }, 1300);
  };

  const handleFilterSwipe = (direction: "left" | "right") => {
    if (filterList.length === 0) return;

    const currentIndex = filterList.findIndex((f) => f.id === selectedFilter?.id);
    let nextIndex;

    if (direction === "left") {
      nextIndex = (currentIndex + 1) % filterList.length;
    } else {
      nextIndex = (currentIndex - 1 + filterList.length) % filterList.length;
    }

    const nextFilter = filterList[nextIndex];
    setSelectedFilter(nextFilter);
    showFilterLabelBriefly();
  };

  // The responder below is created once, so it reads live state through this ref.
  const filterSwipeBlockedRef = useRef(false);
  filterSwipeBlockedRef.current = isRecording || lensCarouselOpen || countdownLeft !== null;

  const cameraSwipeResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !filterSwipeBlockedRef.current,
      onMoveShouldSetPanResponder: (evt, gestureState) =>
        !filterSwipeBlockedRef.current && Math.abs(gestureState.dx) > 10,
      onPanResponderRelease: (evt, gestureState) => {
        if (filterSwipeBlockedRef.current || filterList.length === 0) return;

        const SWIPE_THRESHOLD = 50;
        if (gestureState.dx > SWIPE_THRESHOLD) {
          handleFilterSwipe("right");
        } else if (gestureState.dx < -SWIPE_THRESHOLD) {
          handleFilterSwipe("left");
        }
      },
    })
  ).current;

  // Recording timer (mm:ss) - pehle ye kabhi update nahi hota tha
  useEffect(() => {
    if (!isRecording) {
      setRecordingTime("00:00");
      setRecordingSeconds(0);
      return;
    }
    const id = setInterval(() => {
      const elapsed = (Date.now() - recordingStartTime.current) / 1000;
      setRecordingSeconds(elapsed);
      const total = Math.floor(elapsed);
      const mm = String(Math.floor(total / 60)).padStart(2, "0");
      const ss = String(total % 60).padStart(2, "0");
      setRecordingTime(`${mm}:${ss}`);
    }, 500);
    return () => clearInterval(id);
  }, [isRecording]);

  // The camera and editor are open to every signed-in user (Fan or Participant).
  // Only competition entries are for Participants: a Fan who reaches the camera from a
  // competition is told so and continues with a normal post (no competitionId).
  useEffect(() => {
    if (!competitionId) return;
    const verifyRole = async () => {
      const role = await AsyncStorage.getItem("userRole");
      const isParticipant = role === "participant" || role === "participants";
      if (!isParticipant) {
        Alert.alert(
          "Participants only",
          "Only Participant accounts can enter competitions. You can still record and post a normal video.",
          [{ text: "OK", onPress: () => router.replace("/(main)/camera" as any) }]
        );
      }
    };
    verifyRole();
  }, [competitionId]);

  useEffect(() => {
    const loadFilterLibrary = async () => {
      setLoadingFilters(true);
      const response = await listFilters(undefined, 1, 50);
      if (response.success && response.data?.filters) {
        // Only list filters this device can draw (a backend filter needs a matching on-device preset),
        // so users never pick one that shows "Not supported yet". The preset is stored on each item so
        // swiping between filters applies it too.
        setFilterList(
          response.data.filters
            .map((filter: any) => ({ ...filter, presetId: matchPresetByName(filter.name) }))
            .filter((filter: any) => !!filter.presetId)
        );
      } else {
        setFilterList([]);
      }
      setLoadingFilters(false);
    };
    loadFilterLibrary();
  }, []);

  // One audio player per chosen track, used while recording.
  useEffect(() => {
    const url = musicUrlOf(selectedMusicTrack);
    if (!url) return;
    let player: AudioPlayer | null = null;
    try {
      player = createAudioPlayer({ uri: url });
      player.loop = true;
      musicPlayerRef.current = player;
    } catch {
      musicPlayerRef.current = null;
    }
    return () => {
      try {
        player?.pause();
        player?.release();
      } catch { /* already released */
      }
      if (musicPlayerRef.current === player) musicPlayerRef.current = null;
    };
  }, [selectedMusicTrack]);

  useEffect(() => {
    (async () => {
      if (!cameraPermission.hasPermission) {
        await cameraPermission.requestPermission();
      }
      if (!micPermission.hasPermission) {
        await micPermission.requestPermission();
      }
      
      // Set audio mode for camera + music playback compatibility
      try {
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
      } catch { /* intentionally ignored */
      }
    })();

    // Cleanup audio on unmount
    return () => {
      // The music player is released by its own effect.
    };
    // Mount-only on purpose: request permissions once when the screen opens. Re-running
    // when the permission objects change would re-prompt after the user denies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-disable flash when switching to front camera (front camera has no flash unit)
  useEffect(() => {
    if (facing === "front" && flashEnabled !== "off") {
      setFlashEnabled("off");
    }
  }, [facing, flashEnabled]);

  // Physical Android Device Guard: BOTH camera and microphone permissions chahiye mount se pehle
  const hasAllPermissions = cameraPermission.hasPermission && micPermission.hasPermission;

  if (!hasAllPermissions) {
    return (
      <View style={styles.container}>
        <View style={styles.permissionContainer}>
          <Text style={styles.permissionTitle}>Permissions Required</Text>
          <Text style={styles.permissionText}>
            Camera and microphone permissions are required to record videos.
          </Text>
          <TouchableOpacity
            onPress={async () => {
              await cameraPermission.requestPermission();
              await micPermission.requestPermission();
            }}
            style={styles.permissionButton}
          >
            <Text style={styles.permissionButtonText}>Grant Permissions</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container} {...cameraSwipeResponder.panHandlers}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      {/* Shimmer stands in for the camera preview until the camera is ready. */}
      {!(device && isFocused && transitionComplete && appState === "active") && (
        <Skeleton radius={0} style={StyleSheet.absoluteFill} />
      )}

      {/* CRITICAL FIX: Camera ALWAYS rendered at bottom, no conditional mount to avoid Surface abandonment */}
      {CAMERA_USE_EXPO_CAMERA ? (
        // Stub for expo-camera (would need CameraView import)
        <View style={StyleSheet.absoluteFill} />
      ) : (
        // react-native-vision-camera v5 (TextureView mode on Android for compatibility)
        device && isFocused && transitionComplete && appState === "active" && cameraPermission.hasPermission && micPermission.hasPermission && (
          <Camera
            key={`camera-${facing}`}
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            device={device}
            isActive={true}
            outputs={[videoOutput]}
            constraints={cameraConstraints}
            torchMode={facing === "back" && flashEnabled === "on" ? "on" : "off"}
            zoom={Math.min(Math.max(currentZoom, device.minZoom ?? 1), device.maxZoom ?? 1)}
            implementationMode="compatible"
            onStarted={handleCameraReady}
            onError={(error: Error) => {
              setMountError(error.message);
            }}
          />
        )
      )}

      {/* Build markers removed for production */}

      {selectedLens && <LensOverlay lens={selectedLens} isRecording={isRecording} />}

      <Animated.View pointerEvents="none" style={[styles.shutterFlash, { opacity: shutterFlash }]} />

      <TopBar
        topInset={insets.top}
        showProgress={recordingMode === "video"}
        segments={recordedClips.map((clip) => clip.duration)}
        liveSeconds={isRecording ? recordingSeconds : 0}
        maxDuration={maxRecordingDuration}
        onClose={handleClose}
        onFlip={toggleCamera}
      />

      {activeTab === "camera" && (
        <ToolRail
          top={insets.top + 96}
          maxDuration={maxRecordingDuration}
          countdown={countdownSetting}
          speed={selectedSpeed}
          flash={flashEnabled}
          hasSound={!!selectedMusicTrack}
          hasEffect={!!selectedFilter}
          quality={cameraFormat.resolution}
          frameRate={cameraFormat.frameRate}
          onQuality={() => setShowHDPopup(true)}
          showFlash={facing === "back"}
          disabled={isRecording || countdownLeft !== null || preparingClips}
          onSound={() => setShowMusicPickerModal(true)}
          onDuration={() => setMaxRecordingDuration((prev) => (prev === 15 ? 30 : prev === 30 ? 60 : 15))}
          onTimer={() => setCountdownSetting((prev) => (prev === 0 ? 3 : prev === 3 ? 10 : 0))}
          onEffects={() => setShowFilterGrid(true)}
          onSpeed={() =>
            setSelectedSpeed((prev) => SPEED_STEPS[(SPEED_STEPS.indexOf(prev) + 1) % SPEED_STEPS.length])
          }
          onFlash={toggleFlash}
        />
      )}

      {/* Countdown before recording starts. */}
      {countdownLeft !== null && (
        <View style={styles.countdownOverlay} pointerEvents="none">
          <Text style={styles.countdownNumber}>{countdownLeft}</Text>
          <Text style={styles.liveComingSoonText}>Tap the button to cancel</Text>
        </View>
      )}

      {preparingClips && (
        <View style={styles.liveComingSoon} pointerEvents="none">
          <Text style={styles.liveComingSoonText}>Preparing your video…</Text>
        </View>
      )}

      <View style={styles.captureBottom} pointerEvents="box-none">
        {activeTab === "camera" && !lensCarouselOpen && zoomLevels.length > 1 && (
          <View style={[styles.curvedZoomDial, styles.zoomDialRow]}>
            {zoomLevels.map((level) => {
              const active = currentZoom === level;
              return (
                <TouchableOpacity
                  key={level}
                  style={[styles.zoomPill, active && styles.zoomPillActive]}
                  onPress={() => setCurrentZoom(level)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Zoom ${level}x`}
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.zoomPillText, active && styles.zoomPillTextActive]}>{level}x</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        {activeTab === "camera" && (
          <CaptureControls
            mode={recordingMode}
            isRecording={isRecording}
            progress={recordingSeconds / (maxRecordingDuration > 0 ? maxRecordingDuration : 60)}
            clipCount={recordedClips.length}
            disabled={isCapturing}
            onRecordPress={handleShutterPress}
            onLenses={LENSES_ENABLED ? openLenses : undefined}
            onDeleteLast={() => {
              const last = recordedClips[recordedClips.length - 1];
              if (last) deleteClip(last.id);
            }}
            onNext={handleNext}
            lensCarousel={
              lensCarouselOpen && !isRecording ? (
                <LensCarousel
                  lenses={lenses}
                  loading={lensesLoading}
                  selectedId={selectedLensId}
                  mode={recordingMode}
                  disabled={isCapturing}
                  onSelect={(lens) => setSelectedLensId(lens.id)}
                  onShutter={handleShutterPress}
                  onRemove={closeLenses}
                />
              ) : undefined
            }
          />
        )}
        {/* Same height as the tab row, so the shutter stays put while recording. */}
        {isRecording && <View style={{ height: insets.bottom + 82 + (lensCarouselOpen ? LENS_REMOVE_ROW : 0) }} />}
        {!isRecording &&
          (lensCarouselOpen && activeTab === "camera" ? (
            <LensBar
              bottomInset={insets.bottom}
              lenses={lenses}
              selected={selectedLens}
              onSelect={(lens) => setSelectedLensId(lens.id)}
              onToggleSaved={toggleLensSaved}
            />
          ) : (
            <BottomTabs
              bottomInset={insets.bottom}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              onGallery={pickFromGallery}
            />
          ))}
      </View>

      {/* MODALS */}
      <View style={styles.overlay} pointerEvents="box-none">
        {latestDraft && !isRecording ? (
          <TouchableOpacity
            onPress={openLatestDraft}
            accessibilityLabel="Continue your draft"
            style={{
              position: "absolute",
              top: insets.top + 64,
              alignSelf: "center",
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 16,
              paddingVertical: 8,
              borderRadius: 20,
              backgroundColor: "rgba(0,0,0,0.65)",
              borderWidth: 1,
              borderColor: "#EC9A15",
            }}
          >
            <Text style={{ color: "#fff", fontSize: 13, fontWeight: "600" }}>Continue your draft</Text>
          </TouchableOpacity>
        ) : null}
        {/* Video quality: a bottom sheet like the Music and Effects sheets. */}
        <Modal
          visible={showHDPopup}
          transparent
          animationType="slide"
          onRequestClose={() => setShowHDPopup(false)}
        >
          <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={() => setShowHDPopup(false)}>
            <View
              style={[styles.qualitySheet, { paddingBottom: Math.max(insets.bottom, 16) }]}
              onStartShouldSetResponder={() => true}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sheetTitle}>Video quality</Text>
                  <Text style={styles.sheetSubtitle}>Used for the clips you record next.</Text>
                </View>
                <TouchableOpacity
                  style={styles.sheetClose}
                  onPress={() => setShowHDPopup(false)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                >
                  <Ionicons name="close" size={20} color="#fff" />
                </TouchableOpacity>
              </View>

              <Text style={styles.sheetLabel}>Resolution</Text>
              <View style={styles.qualityList}>
                {QUALITY_OPTIONS.map((quality) => {
                  const supported = supportedQualities.includes(quality);
                  const active = cameraFormat.resolution === quality.id;
                  const mbPerMinute = Math.round((quality.bitRate * 60) / 8 / 1_000_000);
                  return (
                    <TouchableOpacity
                      key={quality.id}
                      style={[styles.qualityRow, active && styles.qualityRowOn, !supported && styles.qualityRowOff]}
                      disabled={!supported}
                      onPress={() => chooseCameraFormat({ ...selectedCameraFormat, resolution: quality.id })}
                      accessibilityRole="button"
                      accessibilityLabel={`${quality.label}${supported ? "" : ", not available on this camera"}`}
                      accessibilityState={{ selected: active, disabled: !supported }}
                    >
                      <View style={[styles.qualityBadge, active && styles.qualityBadgeOn]}>
                        <Text style={[styles.qualityBadgeText, active && styles.qualityBadgeTextOn]}>{quality.id}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.qualityName}>{quality.label}</Text>
                        <Text style={styles.qualityMeta}>
                          {supported ? `About ${mbPerMinute} MB per minute` : "This camera can’t record it"}
                        </Text>
                      </View>
                      <Ionicons
                        name={active ? "radio-button-on" : "radio-button-off"}
                        size={22}
                        color={active ? "#EC9A15" : "#4A4A4A"}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.sheetLabel}>Frame rate</Text>
              <View style={styles.fpsRow}>
                {FRAME_RATES.map((fps) => {
                  const supported = supportedFrameRates.includes(fps);
                  const active = cameraFormat.frameRate === fps;
                  return (
                    <TouchableOpacity
                      key={fps}
                      style={[styles.fpsChip, active && styles.fpsChipOn, !supported && styles.qualityRowOff]}
                      disabled={!supported}
                      onPress={() => chooseCameraFormat({ ...selectedCameraFormat, frameRate: fps })}
                      accessibilityRole="button"
                      accessibilityLabel={`${fps} frames per second${supported ? "" : ", not available on this camera"}`}
                      accessibilityState={{ selected: active, disabled: !supported }}
                    >
                      <Text style={[styles.fpsText, active && styles.fpsTextOn]}>{fps} fps</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={styles.sheetHint}>
                {cameraFormat.frameRate === 60 ? "60 fps is smoothest for sport and dance." : "30 fps suits most videos."}
                {cameraFormat.resolution === "4K" || cameraFormat.resolution === "2K" ? " 2K and 4K files take longer to upload." : ""}
              </Text>
            </View>
          </TouchableOpacity>
        </Modal>

        {showSpeedPopup && (
          <Modal
            visible={showSpeedPopup}
            transparent
            animationType="fade"
            onRequestClose={() => setShowSpeedPopup(false)}
          >
            <TouchableOpacity
              style={styles.popupOverlay}
              activeOpacity={1}
              onPress={() => setShowSpeedPopup(false)}
            >
              <View
                style={[
                  styles.smallPopup,
                  {
                    left: speedPopupPos.x,
                    top: speedPopupPos.y,
                  },
                ]}
                onStartShouldSetResponder={() => true}
              >
                <View style={styles.popupArrow} />
                <View style={styles.smallPopupContent}>
                  {([0.3, ...SPEED_STEPS] as any[]).map((speed, index, array) => {
                    const isSupported = SPEED_STEPS.includes(speed);
                    const isLast = index === array.length - 1;
                    return (
                      <TouchableOpacity
                        key={speed}
                        style={[
                          styles.smallPopupOption,
                          selectedSpeed === speed && styles.smallPopupOptionActive,
                          !isSupported && { opacity: 0.5 },
                          isLast && { borderBottomWidth: 0 },
                        ]}
                        onPress={() => {
                          if (isSupported) {
                            setSelectedSpeed(speed as SpeedOption);
                            setShowSpeedPopup(false);
                          }
                        }}
                        disabled={!isSupported}
                      >
                        <Text
                          style={[
                            styles.smallPopupOptionText,
                            selectedSpeed === speed && styles.smallPopupOptionTextActive,
                          ]}
                        >
                          {speed}x
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </TouchableOpacity>
          </Modal>
        )}

        {showTimerPopup && (
          <Modal
            visible={showTimerPopup}
            transparent
            animationType="fade"
            onRequestClose={() => setShowTimerPopup(false)}
          >
            <TouchableOpacity
              style={styles.popupOverlay}
              activeOpacity={1}
              onPress={() => setShowTimerPopup(false)}
            >
              <View
                style={[
                  styles.smallPopup,
                  {
                    left: timerPopupPos.x,
                    top: timerPopupPos.y,
                  },
                ]}
                onStartShouldSetResponder={() => true}
              >
                <View style={styles.popupArrow} />
                <View style={styles.smallPopupContent}>
                  {([15, 30, 60] as TimerOption[]).map((duration, index) => (
                    <TouchableOpacity
                      key={duration}
                      style={[
                        styles.smallPopupOption,
                        maxRecordingDuration === duration && styles.smallPopupOptionActive,
                        index === 2 && { borderBottomWidth: 0 },
                      ]}
                      onPress={() => {
                        setMaxRecordingDuration(duration);
                        setShowTimerPopup(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.smallPopupOptionText,
                          maxRecordingDuration === duration && styles.smallPopupOptionTextActive,
                        ]}
                      >
                        {duration}s
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </TouchableOpacity>
          </Modal>
        )}

        <MusicLibraryModal
          visible={showMusicPickerModal}
          onCancel={() => setShowMusicPickerModal(false)}
          onSelect={(music: any) => {
            setSelectedMusicTrack(music);
          }}
          selectedMusic={selectedMusicTrack}
        />

        {showFilterGrid && (
          <Modal
            visible={showFilterGrid}
            transparent
            animationType="fade"
            onRequestClose={() => setShowFilterGrid(false)}
          >
            <TouchableOpacity
              style={styles.fullOverlay}
              activeOpacity={1}
              onPress={() => setShowFilterGrid(false)}
            >
              <View style={styles.filterGridContainer} onStartShouldSetResponder={() => true}>
                <View style={styles.filterGridHeader}>
                  <Text style={styles.filterGridTitle}>Filters</Text>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={() => setShowFilterGrid(false)}>
                    <CloseIcon size={24} color="#fff" />
                  </TouchableOpacity>
                </View>

                {loadingFilters ? (
                  <SkeletonGrid count={6} columns={3} aspectRatio={1} style={{ padding: 12 }} />
                ) : (
                  <ScrollView
                    scrollEnabled
                    showsVerticalScrollIndicator={false}
                    style={styles.filterGridScroll}
                  >
                    <View style={styles.filterGrid}>
                      <TouchableOpacity
                        style={[
                          styles.filterGridTile,
                          !selectedFilter && styles.filterGridTileSelected,
                        ]}
                        onPress={() => {
                          setSelectedFilter(null);
                          setShowFilterGrid(false);
                          showFilterLabelBriefly();
                        }}
                      >
                        <View
                          style={[
                            styles.filterGridThumbnail,
                            !selectedFilter && styles.filterGridThumbnailSelected,
                          ]}
                        >
                          <Text style={styles.filterGridThumbnailText}>◯</Text>
                        </View>
                        <Text style={styles.filterGridTileName} numberOfLines={2}>
                          None
                        </Text>
                      </TouchableOpacity>

                      {filterList.map((filter) => (
                        <TouchableOpacity
                          key={filter.id}
                          style={[
                            styles.filterGridTile,
                            selectedFilter?.id === filter.id && styles.filterGridTileSelected,
                          ]}
                          onPress={() => {
                            // Filters render on-device; a backend filter needs a matching preset.
                            const presetId = matchPresetByName(filter.name);
                            if (!presetId) {
                              Alert.alert("Not supported yet", `The "${filter.name}" filter can't be applied on this device yet.`);
                              return;
                            }
                            setSelectedFilter({ ...filter, presetId });
                            setShowFilterGrid(false);
                            showFilterLabelBriefly();
                          }}
                        >
                          <View
                            style={[
                              styles.filterGridThumbnail,
                              selectedFilter?.id === filter.id &&
                                styles.filterGridThumbnailSelected,
                            ]}
                          >
                            <Text style={styles.filterGridThumbnailText}>
                              {filter.name.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                          <Text style={styles.filterGridTileName} numberOfLines={2}>
                            {filter.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </ScrollView>
                )}
              </View>
            </TouchableOpacity>
          </Modal>
        )}

        {showFilterPopup && (
          <Modal
            visible={showFilterPopup}
            transparent
            animationType="fade"
            onRequestClose={() => setShowFilterPopup(false)}
          >
            <TouchableOpacity
              style={styles.popupOverlay}
              activeOpacity={1}
              onPress={() => setShowFilterPopup(false)}
            >
              <View
                style={[
                  styles.smallPopup,
                  {
                    left: filterPopupPos.x,
                    top: filterPopupPos.y,
                  },
                ]}
                onStartShouldSetResponder={() => true}
              >
                <View style={styles.popupArrow} />
                <View style={styles.smallPopupContent}>
                  {loadingFilters ? (
                    <SkeletonList rows={3} avatarSize={28} trailing={false} />
                  ) : (
                    <>
                      <TouchableOpacity
                        style={[
                          styles.smallPopupOption,
                          !selectedFilter && { backgroundColor: "#EC9A15" },
                        ]}
                        onPress={() => {
                          setSelectedFilter(null);
                          setShowFilterPopup(false);
                        }}
                      >
                        <Text style={styles.smallPopupOptionText}>None</Text>
                      </TouchableOpacity>
                      {filterList.map((filter, index) => (
                        <TouchableOpacity
                          key={filter.id}
                          style={[
                            styles.smallPopupOption,
                            selectedFilter?.id === filter.id && { backgroundColor: "#EC9A15" },
                            index === filterList.length - 1 && { borderBottomWidth: 0 },
                          ]}
                          onPress={() => {
                            setSelectedFilter(filter);
                            setShowFilterPopup(false);
                          }}
                        >
                          <Text style={styles.smallPopupOptionText} numberOfLines={1}>
                            {filter.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          </Modal>
        )}
      </View>


      {showFilterLabel && selectedFilter && (
        <Animated.View
          style={[
            {
              position: "absolute",
              top: "50%",
              left: "50%",
              marginLeft: -60,
              marginTop: -20,
              opacity: filterLabelOpacity,
              zIndex: 100,
            },
          ]}
        >
          <View
            style={{
              backgroundColor: "rgba(0, 0, 0, 0.8)",
              borderRadius: 20,
              paddingHorizontal: 20,
              paddingVertical: 8,
              borderWidth: 1,
              borderColor: "rgba(255, 255, 255, 0.3)",
            }}
          >
            <Text style={{ color: "#fff", fontSize: 14, fontWeight: "600" }}>
              {selectedFilter.name}
            </Text>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  shutterFlash: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#fff",
    zIndex: 60,
  },
  captureBottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
  },
  liveComingSoon: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.75)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 30,
  },
  countdownOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.3)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 30,
  },
  countdownNumber: { color: "#fff", fontSize: 96, fontWeight: "800" },
  liveComingSoonText: { color: "rgba(255,255,255,0.7)", fontSize: 16, marginTop: 8 },
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  overlay: {
        ...StyleSheet.absoluteFill,
    zIndex: 100,
    pointerEvents: "box-none",
  },
  permissionContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
    backgroundColor: "#000",
  },
  permissionTitle: {
    color: "#fff",
    fontSize: 24,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 20,
  },
  permissionText: {
    color: "#fff",
    fontSize: 16,
    textAlign: "center",
    marginBottom: 30,
    lineHeight: 24,
  },
  permissionButton: {
    backgroundColor: "#EC9A15",
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 25,
    minWidth: 200,
  },
  permissionButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  recordingTimerContainer: {
    position: "absolute",
    top: Platform.OS === "ios" ? 50 : 40,
    left: 0,
    right: 0,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 15,
    flexDirection: "row",
    gap: 12,
  },
  recordingIndicatorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#FF0000",
    opacity: 1,
    shadowColor: "#FF0000",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 4,
  },
  recordingTimerText: {
    fontSize: 28,
    fontWeight: "700",
    color: "#fff",
    fontFamily: "monospace",
    textShadowColor: "#000",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  recordingIndicatorsContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    pointerEvents: "none",
    zIndex: 20,
  },
  modeSelector: {
    position: "absolute",
    top: Platform.OS === "ios" ? 50 : 40,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 10,
  },
  modeScrollContent: {
    paddingHorizontal: 20,
    gap: 12,
  },
  modeButton: {
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    borderWidth: 1.5,
    borderColor: "rgba(255, 255, 255, 0.2)",
  },
  modeButtonActive: {
    backgroundColor: "rgba(236, 154, 21, 0.3)",
    borderColor: "#EC9A15",
  },
  modeText: {
    color: "rgba(255, 255, 255, 0.7)",
    fontSize: 15,
    fontWeight: "600",
  },
  modeTextActive: {
    color: "#fff",
    fontWeight: "700",
  },
  closeButton: {
    position: "absolute",
    top: Platform.OS === "ios" ? 60 : 40,
    left: 20,
    zIndex: 50,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.8,
    shadowRadius: 2,
  },
  leftToolbar: {
    position: "absolute",
    left: 15,
    top: Platform.OS === "ios" ? 140 : 120,
    alignItems: "center",
    gap: 24,
    zIndex: 10,
  },
  toolbarButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "transparent",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.8,
    shadowRadius: 2,
  },
  toolbarLabel: {
    color: "#fff",
    fontSize: 9,
    marginTop: 2,
    fontWeight: "600",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  toolbarText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "bold",
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  bottomControlsContainer: {
    position: "absolute",
    bottom: 30,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    zIndex: 20,
  },
  bottomSideGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    width: 80,
  },
  bottomSideGroupRight: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    width: 80,
  },
  bottomActionBtn: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.8,
    shadowRadius: 2,
  },
  captureCenterGroup: {
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
  },
  curvedZoomDial: {
    flexDirection: "row",
    backgroundColor: "rgba(30, 30, 30, 0.7)",
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "space-evenly",
    paddingHorizontal: 4,
    marginBottom: 15,
  },
  zoomDialRow: { alignSelf: "center", gap: 4 },
  zoomPill: {
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  zoomPillActive: {
    backgroundColor: "#fff",
  },
  zoomPillText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "bold",
  },
  zoomPillTextActive: {
    color: "#000",
  },
  recordButtonContainer: {
    width: 90,
    height: 90,
    justifyContent: "center",
    alignItems: "center",
  },
  progressRing: {
    position: "absolute",
    width: 100,
    height: 100,
    justifyContent: "center",
    alignItems: "center",
  },
  progressSvg: {
    position: "absolute",
  },
  progressRingIndicator: {
    position: "absolute",
    width: 100,
    height: 100,
    justifyContent: "flex-start",
    alignItems: "center",
  },
  progressRingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#fff",
    marginTop: 2,
  },
  recordButton: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 5,
    borderColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "transparent",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  recordButtonRecording: {
    borderColor: "#EC9A15",
    shadowColor: "#EC9A15",
  },
  recordButtonCircle: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: "#EC9A15",
  },
  recordButtonSquare: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#EC9A15",
  },
  clipTimeline: {
    position: "absolute",
    bottom: 130,
    left: 0,
    right: 0,
    height: 70,
    zIndex: 10,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    paddingVertical: 10,
  },
  clipTimelineContent: {
    paddingHorizontal: 20,
    alignItems: "center",
    gap: 8,
  },
  clipSegment: {
    width: 50,
    height: 50,
    borderRadius: 8,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    borderWidth: 2,
    borderColor: "transparent",
    position: "relative",
    overflow: "hidden",
  },
  clipSegmentSelected: {
    borderColor: "#EC9A15",
  },
  clipSegmentInner: {
    width: "100%",
    height: "100%",
    borderRadius: 6,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
  },
  clipSegmentImage: {
    width: "100%",
    height: "100%",
    borderRadius: 6,
  },
  deleteClipButton: {
    position: "absolute",
    top: -8,
    right: -8,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#EC9A15",
    justifyContent: "center",
    alignItems: "center",
  },
  nextButton: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: "#EC9A15",
    marginLeft: 12,
    zIndex: 100,
  },
  nextButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
  popupOverlay: {
        ...StyleSheet.absoluteFill,
    zIndex: 1000,
  },
  // Video quality sheet (matches the Music sheet: MusicLibraryModal).
  sheetOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" },
  qualitySheet: {
    backgroundColor: "#1A1A1A",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: "rgba(236,154,21,0.35)",
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  sheetHandle: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#3A3A3A", marginBottom: 10 },
  sheetHeader: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 14 },
  sheetTitle: { color: "#fff", fontSize: 18, fontFamily: "Inter_700Bold" },
  sheetSubtitle: { color: "#8A8F90", fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  sheetClose: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#2A2A2A" },
  sheetLabel: { color: "#8A8F90", fontSize: 12, fontFamily: "Inter_600SemiBold", marginBottom: 8 },
  sheetHint: { color: "#7C8283", fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 10 },
  qualityList: { gap: 8, marginBottom: 16 },
  qualityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 12,
    backgroundColor: "#222",
    borderWidth: 1,
    borderColor: "#2E2E2E",
  },
  qualityRowOn: { borderColor: "#EC9A15", backgroundColor: "rgba(236,154,21,0.1)" },
  qualityRowOff: { opacity: 0.4 },
  qualityBadge: { width: 44, height: 44, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: "#333" },
  qualityBadgeOn: { backgroundColor: "#EC9A15" },
  qualityBadgeText: { color: "#fff", fontSize: 13, fontFamily: "Inter_700Bold" },
  qualityBadgeTextOn: { color: "#000" },
  qualityName: { color: "#fff", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  qualityMeta: { color: "#8A8F90", fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  fpsRow: { flexDirection: "row", gap: 8 },
  fpsChip: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#252525",
    borderWidth: 1,
    borderColor: "#3A3A3A",
  },
  fpsChipOn: { borderColor: "#EC9A15", backgroundColor: "rgba(236,154,21,0.15)" },
  fpsText: { color: "#CAD7D8", fontSize: 14, fontFamily: "Inter_600SemiBold" },
  fpsTextOn: { color: "#EC9A15" },
  smallPopup: {
    position: "absolute",
    zIndex: 1001,
  },
  popupArrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 6,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: "#2a2a2a",
    alignSelf: "flex-start",
    marginLeft: 20,
    marginTop: -1,
  },
  smallPopupContent: {
    backgroundColor: "#2a2a2a",
    borderRadius: 8,
    padding: 4,
    flexDirection: "column",
    minWidth: 80,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.15)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 8,
  },
  smallPopupOption: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 4,
    backgroundColor: "transparent",
    alignItems: "center",
    minWidth: 72,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.08)",
  },
  smallPopupOptionActive: {
    backgroundColor: "rgba(236, 154, 21, 0.2)",
  },
  smallPopupOptionText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "500",
  },
  smallPopupOptionTextActive: {
    fontWeight: "600",
    color: "#EC9A15",
  },
  fullOverlay: {
        ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.85)",
    justifyContent: "flex-end",
    zIndex: 1001,
  },
  filterGridContainer: {
    backgroundColor: "#1a1a1a",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: "85%",
    paddingTop: 16,
  },
  filterGridHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.1)",
  },
  filterGridTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
  },
  filterGridScroll: {
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  filterGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  filterGridTile: {
    width: "23%",
    aspectRatio: 1,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 2,
    borderColor: "transparent",
  },
  filterGridTileSelected: {
    borderColor: "#EC9A15",
    backgroundColor: "rgba(236, 154, 21, 0.15)",
  },
  filterGridThumbnail: {
    width: "100%",
    height: "70%",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 8,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    marginBottom: 4,
  },
  filterGridThumbnailSelected: {
    backgroundColor: "rgba(236, 154, 21, 0.3)",
  },
  filterGridThumbnailText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "600",
  },
  filterGridTileName: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "500",
    textAlign: "center",
    width: "100%",
  },
  filterGridLoading: {
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 40,
  },
  filterGridLoadingText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "500",
  },
});
