// Web version of the camera screen. The in-app camera, editor, filters and lenses need native
// modules (vision-camera, FFmpeg), so on web the user picks a video file and goes straight to the
// post screen (caption, competition, publish). Phones use camera/index.tsx, unchanged.
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { safeBack } from "@/utils/safeBack";
import { validatePickedAsset } from "@/utils/fileValidation";

/** Reads the real length (seconds) of a picked file in the browser; 0 when unknown. */
function readDuration(uri: string): Promise<number> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const finish = (seconds: number) => {
      video.removeAttribute("src");
      resolve(Number.isFinite(seconds) && seconds > 0 ? seconds : 0);
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => finish(video.duration);
    video.onerror = () => finish(0);
    video.src = uri;
  });
}

export default function CameraWebScreen() {
  const params = useLocalSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pickVideo = async () => {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        // Video only: photo posts need FFmpeg (photo to video), which the web version doesn't have.
        mediaTypes: ["videos"],
        allowsEditing: false,
        quality: 1,
      });
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset) return;

      const invalid = validatePickedAsset(asset, ["video"]);
      if (invalid) {
        setError(invalid);
        return;
      }

      // The picker reports milliseconds when it knows; the browser's own reading is in seconds.
      const duration = (await readDuration(asset.uri)) || (asset.duration ?? 0) / 1000;
      const clip = {
        id: `web-${Date.now()}`,
        uri: asset.uri,
        duration,
        type: "video",
        thumbnail: asset.uri,
        speed: 1,
      };

      router.push({
        pathname: "/(main)/upload/post",
        params: {
          clips: JSON.stringify([clip]),
          mediaType: "video",
          ...(params.competitionId ? { competitionId: String(params.competitionId) } : {}),
          ...(params.competitionName ? { competitionName: String(params.competitionName) } : {}),
          ...(params.entryFee ? { entryFee: String(params.entryFee) } : {}),
        },
      } as any);
    } catch {
      setError("We couldn't open that file. Please try another video.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go back"
        onPress={() => safeBack()}
        style={styles.back}
      >
        <Ionicons name="close" size={28} color="#FFFFFF" />
      </Pressable>

      <View style={styles.card}>
        <Ionicons name="videocam-outline" size={56} color="#EC9A15" />
        <Text style={styles.title}>Upload a video</Text>
        {params.competitionName ? (
          <Text style={styles.subtitle}>For: {String(params.competitionName)}</Text>
        ) : null}
        <Text style={styles.body}>
          Choose a video from your computer or phone. Recording, editing, filters and effects are available in the
          Gully Fame app.
        </Text>

        <Pressable
          accessibilityRole="button"
          onPress={pickVideo}
          disabled={busy}
          style={({ pressed }) => [styles.button, (pressed || busy) && styles.buttonPressed]}
          testID="web-pick-video"
        >
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Choose a video</Text>}
        </Pressable>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.hint}>MP4 or MOV, up to 500 MB.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  back: {
    position: "absolute",
    top: 16,
    left: 16,
    padding: 8,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    alignItems: "center",
    paddingVertical: 32,
    paddingHorizontal: 24,
    backgroundColor: "#241A11",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.08)",
    gap: 12,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 22,
    fontFamily: "PlayfairDisplay_800ExtraBold",
  },
  subtitle: {
    color: "#EC9A15",
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  body: {
    color: "#BDBDBD",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    fontFamily: "Inter_400Regular",
  },
  button: {
    marginTop: 8,
    minWidth: 200,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#EC9A15",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  error: {
    color: "#F87171",
    fontSize: 13,
    textAlign: "center",
  },
  hint: {
    color: "#808080",
    fontSize: 12,
  },
});
