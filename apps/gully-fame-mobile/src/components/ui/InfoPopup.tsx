import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, font, radius, space } from "@/theme/tokens";

type Props = {
  visible: boolean;
  title: string;
  message: string;
  buttonText?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onClose: () => void;
};

/** In-app notice with one button, in the app's dark + orange theme (replaces plain error banners/alerts). */
export default function InfoPopup({
  visible,
  title,
  message,
  buttonText = "Got it",
  icon = "time-outline",
  onClose,
}: Props) {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={styles.card} onPress={() => {}}>
          <View style={styles.iconCircle}>
            <Ionicons name={icon} size={30} color={colors.accent} />
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <TouchableOpacity style={styles.button} activeOpacity={0.85} onPress={onClose} accessibilityRole="button">
            <Text style={styles.buttonText}>{buttonText}</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "center", paddingHorizontal: 24 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 24,
    alignItems: "center",
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.lg,
  },
  title: { color: colors.text, fontSize: 20, fontFamily: font.titleMedium, textAlign: "center", marginBottom: 8 },
  message: {
    color: colors.textBody,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: font.regular,
    textAlign: "center",
    marginBottom: 20,
  },
  button: {
    width: "100%",
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontFamily: font.bold },
});
