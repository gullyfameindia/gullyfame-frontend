import { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert, Animated } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  createAudioPlayer,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  RecordingPresets,
  type AudioPlayer,
} from "expo-audio";
import { showPermissionSettingsAlert } from "@/utils/permissionSettings";
import PanelSheet, { panel } from "./PanelSheet";
import { EDITOR_ACCENT } from "./editorTheme";
import { formatSeconds } from "./soundFXFilter";

interface VoiceToolPanelProps {
  onClose: () => void;
  onAddVoice: (voiceRecording: { uri: string; duration: number; title: string }) => void;
  currentTime: number;
}

/** mm:ss.t, e.g. 00:07.4 */
function formatClock(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export default function VoiceToolPanel({ onClose, onAddVoice, currentTime }: VoiceToolPanelProps) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 100);
  const isRecording = recorderState.isRecording;

  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [recordedLength, setRecordedLength] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const playerRef = useRef<AudioPlayer | null>(null);
  const [pulse] = useState(() => new Animated.Value(1));

  const stopPlayback = () => {
    const player = playerRef.current;
    playerRef.current = null;
    if (player) {
      try {
        player.pause();
        player.remove();
      } catch {
        // already released
      }
    }
    setIsPlaying(false);
  };

  // Release the preview player when the panel closes. The recorder hook cleans itself up.
  useEffect(
    () => () => {
      playerRef.current?.remove();
      playerRef.current = null;
    },
    []
  );

  useEffect(() => {
    if (!isRecording) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.12, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(1);
    };
  }, [isRecording, pulse]);

  const startRecording = async () => {
    setError(null);
    setStarting(true);
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        if (!permission.canAskAgain) showPermissionSettingsAlert("Microphone access");
        else setError("Allow microphone access to record a voice-over.");
        return;
      }
      stopPlayback();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      setError("Couldn't start recording. Close other apps using the mic and try again.");
    } finally {
      setStarting(false);
    }
  };

  const stopRecording = async () => {
    try {
      const length = recorder.getStatus().durationMillis / 1000;
      await recorder.stop();
      // Back to normal playback so the preview plays through the speaker, not the earpiece.
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (recorder.uri && length >= 0.3) {
        setRecordedUri(recorder.uri);
        setRecordedLength(length);
      } else {
        setError("That recording was too short. Hold on a little longer.");
      }
    } catch {
      setError("Couldn't save the recording. Please try again.");
    }
  };

  const togglePlayback = () => {
    if (!recordedUri) return;
    if (isPlaying) {
      stopPlayback();
      return;
    }
    try {
      const player = createAudioPlayer({ uri: recordedUri });
      player.addListener("playbackStatusUpdate", (status) => {
        if (playerRef.current === player && status.didJustFinish) stopPlayback();
      });
      playerRef.current = player;
      setIsPlaying(true);
      player.play();
    } catch {
      stopPlayback();
      setError("Couldn't play the recording.");
    }
  };

  const discard = () => {
    Alert.alert("Discard recording?", "You can record a new one after this.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: () => {
          stopPlayback();
          setRecordedUri(null);
          setRecordedLength(0);
        },
      },
    ]);
  };

  const add = () => {
    if (!recordedUri) return;
    stopPlayback();
    // The recording stays on the phone; the export mixes it into the video file, so it is
    // never uploaded on its own (BACKEND_CHANGES.md, part C.8).
    onAddVoice({
      uri: recordedUri,
      duration: recordedLength,
      title: `Voice-over ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
    });
  };

  const close = () => {
    if (isRecording) recorder.stop().catch(() => {});
    stopPlayback();
    onClose();
  };

  const clock = recordedUri ? recordedLength : recorderState.durationMillis / 1000;
  const status = isRecording ? "Recording…" : recordedUri ? "Recording ready" : starting ? "Starting mic…" : "Ready to record";

  return (
    <PanelSheet
      title="Voice-over"
      subtitle={`Record your voice. It starts at ${formatSeconds(currentTime)} on the timeline.`}
      onClose={close}
      height="55%"
    >
      <View style={styles.stage}>
        <View style={styles.statusRow}>
          {isRecording && <View style={styles.liveDot} />}
          <Text style={[styles.statusText, isRecording && styles.statusLive]}>{status}</Text>
        </View>
        <Text style={styles.clock}>{formatClock(clock)}</Text>

        {!recordedUri ? (
          <TouchableOpacity
            onPress={isRecording ? stopRecording : startRecording}
            disabled={starting}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={isRecording ? "Stop recording" : "Start recording"}
          >
            <Animated.View style={[styles.recordRing, isRecording && styles.recordRingLive, { transform: [{ scale: pulse }] }]}>
              <View style={[styles.recordButton, isRecording && styles.recordButtonLive]}>
                <Ionicons name={isRecording ? "stop" : "mic"} size={isRecording ? 30 : 36} color="#fff" />
              </View>
            </Animated.View>
          </TouchableOpacity>
        ) : (
          <View style={styles.reviewRow}>
            <TouchableOpacity style={styles.roundButton} onPress={discard} accessibilityRole="button" accessibilityLabel="Discard recording">
              <Ionicons name="trash-outline" size={22} color="#FF6B6B" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.playButton}
              onPress={togglePlayback}
              accessibilityRole="button"
              accessibilityLabel={isPlaying ? "Stop preview" : "Play recording"}
            >
              <Ionicons name={isPlaying ? "pause" : "play"} size={30} color="#000" />
            </TouchableOpacity>
            <View style={styles.roundButtonSpacer} />
          </View>
        )}

        {error ? (
          <Text style={[panel.errorText, styles.message]}>{error}</Text>
        ) : (
          <Text style={[panel.hint, styles.message]}>
            {recordedUri
              ? "Listen back, then add it. You can change its volume or voice effect on the timeline."
              : isRecording
                ? "Tap stop when you're done."
                : "Find a quiet spot and hold the phone close to your mouth."}
          </Text>
        )}
      </View>

      {recordedUri && (
        <TouchableOpacity style={panel.primaryButton} onPress={add} accessibilityRole="button">
          <Ionicons name="add" size={20} color="#000" />
          <Text style={panel.primaryButtonText}>Add to video</Text>
        </TouchableOpacity>
      )}
    </PanelSheet>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#FF3B30" },
  statusText: { color: "#8A8F90", fontSize: 13, fontFamily: "Inter_600SemiBold" },
  statusLive: { color: "#FF6B6B" },
  clock: { color: "#fff", fontSize: 34, fontFamily: "Inter_700Bold", fontVariant: ["tabular-nums"] },
  recordRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "rgba(236,154,21,0.45)",
  },
  recordRingLive: { borderColor: "rgba(255,59,48,0.5)" },
  recordButton: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", backgroundColor: EDITOR_ACCENT },
  recordButtonLive: { backgroundColor: "#FF3B30" },
  reviewRow: { flexDirection: "row", alignItems: "center", gap: 28 },
  roundButton: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "#2A2A2A" },
  roundButtonSpacer: { width: 48 },
  playButton: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", backgroundColor: EDITOR_ACCENT },
  message: { paddingHorizontal: 12, marginTop: 4 },
});
