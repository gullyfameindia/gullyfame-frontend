import { useState, type ReactNode } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { X } from "lucide-react-native";

interface Props {
  /** Full photo URL. Without one there is nothing to preview, so the picture is not tappable. */
  uri?: string | null;
  name?: string;
  /** The profile picture as shown on the page. */
  children: ReactNode;
}

/** Wraps a profile picture: tapping it opens the photo large, over a dark background. */
export default function ProfilePhotoPreview({ uri, name, children }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  if (!uri) return <>{children}</>;

  const size = Math.min(width - 32, height * 0.7, 560);
  const close = () => setOpen(false);
  const show = () => {
    setStatus("loading");
    setOpen(true);
  };

  return (
    <>
      <TouchableOpacity
        onPress={show}
        activeOpacity={0.8}
        accessibilityRole="imagebutton"
        accessibilityLabel={name ? `View ${name}'s profile photo` : "View profile photo"}
        testID="profile-photo-open"
      >
        {children}
      </TouchableOpacity>

      <Modal visible={open} transparent statusBarTranslucent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          {/* Tapping anywhere outside the photo closes the preview. */}
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} />
          <View style={{ width: size, height: size }}>
            <Image
              source={{ uri }}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              cachePolicy="memory-disk"
              accessibilityLabel={name ? `${name}'s profile photo` : "Profile photo"}
              onLoad={() => setStatus("ready")}
              onError={() => setStatus("failed")}
            />
            {status !== "ready" ? (
              <View style={styles.state} pointerEvents="none">
                {status === "loading" ? (
                  <ActivityIndicator color="#EC9A15" size="large" />
                ) : (
                  <Text style={styles.stateText}>Couldn't load this photo</Text>
                )}
              </View>
            ) : null}
          </View>
          <TouchableOpacity
            onPress={close}
            style={[styles.close, { top: insets.top + 8 }]}
            accessibilityRole="button"
            accessibilityLabel="Close"
            testID="profile-photo-close"
          >
            <X color="#fff" size={26} />
          </TouchableOpacity>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0, 0, 0, 0.92)", alignItems: "center", justifyContent: "center" },
  state: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  stateText: { color: "#E3D7C8", fontSize: 15, fontFamily: "Inter_400Regular" },
  close: { position: "absolute", right: 12, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
