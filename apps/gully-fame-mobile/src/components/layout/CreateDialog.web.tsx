import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { openPostWithVideo } from "@/utils/webVideoPost.web";
import { colors, font } from "@/theme/tokens";

/** Computer screens: the "Create" window. Drop a video on it or choose one from the computer. */
export default function CreateDialog({ onClose }: { onClose: () => void }) {
  const dropRef = useRef<View>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const take = async (asset: Parameters<typeof openPostWithVideo>[0]) => {
    setBusy(true);
    setError("");
    try {
      const problem = await openPostWithVideo(asset);
      if (problem) setError(problem);
      else onClose();
    } catch {
      setError("We couldn't open that file. Please try another video.");
    } finally {
      setBusy(false);
    }
  };

  const choose = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], allowsEditing: false, quality: 1 });
    const asset = result.canceled ? null : result.assets?.[0];
    if (asset) await take(asset);
  };

  useEffect(() => {
    const node = dropRef.current as unknown as HTMLElement | null;
    const stop = (e: Event) => e.preventDefault();
    const enter = (e: Event) => {
      e.preventDefault();
      setOver(true);
    };
    const leave = () => setOver(false);
    const drop = (e: DragEvent) => {
      e.preventDefault();
      setOver(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) void take({ uri: URL.createObjectURL(file), type: "video", mimeType: file.type, fileSize: file.size });
    };
    // A file dropped beside the box must not make the browser leave the app.
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    node?.addEventListener("dragover", enter);
    node?.addEventListener("dragleave", leave);
    node?.addEventListener("drop", drop);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
      window.removeEventListener("keydown", esc);
      node?.removeEventListener("dragover", enter);
      node?.removeEventListener("dragleave", leave);
      node?.removeEventListener("drop", drop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.backdrop} testID="web-create-dialog">
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      <Pressable style={styles.close} onPress={onClose} accessibilityLabel="Close">
        <Ionicons name="close" size={30} color={colors.text} />
      </Pressable>
      <View style={styles.box}>
        <Text style={styles.head}>Create new post</Text>
        <View ref={dropRef} style={[styles.drop, over && styles.dropOver]}>
          <Ionicons name="videocam-outline" size={76} color={colors.text} />
          <Text style={styles.title}>Drag your video here</Text>
          <Pressable style={styles.button} onPress={choose} disabled={busy} accessibilityRole="button" testID="web-create-pick">
            {busy ? <ActivityIndicator color={colors.page} /> : <Text style={styles.buttonText}>Select from computer</Text>}
          </Pressable>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Text style={styles.hint}>MP4 or MOV, up to 500 MB.</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.75)", alignItems: "center", justifyContent: "center", padding: 24, zIndex: 40 },
  close: { position: "absolute", top: 16, right: 20, padding: 6 },
  box: { width: "100%", maxWidth: 680, height: "100%", maxHeight: 640, borderRadius: 14, overflow: "hidden", backgroundColor: colors.card },
  head: { color: colors.text, fontSize: 16, fontFamily: font.bold, textAlign: "center", paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  drop: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  dropOver: { backgroundColor: colors.accentSoft },
  title: { color: colors.text, fontSize: 20, fontFamily: font.medium },
  button: { minWidth: 190, height: 38, borderRadius: 10, paddingHorizontal: 20, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  buttonText: { color: colors.page, fontSize: 14, fontFamily: font.bold },
  error: { color: colors.danger, fontSize: 13, textAlign: "center" },
  hint: { color: colors.textMuted, fontSize: 12 },
});
