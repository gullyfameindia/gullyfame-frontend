import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, font, radius, space } from "@/theme/tokens";

type Props = {
  visible: boolean;
  title?: string;
  onCamera: () => void;
  onGallery: () => void;
  onClose: () => void;
};

/** Themed bottom sheet for choosing where a photo comes from (replaces the native alert). */
export default function PhotoSourceSheet({
  visible,
  title = "Add profile photo",
  onCamera,
  onGallery,
  onClose,
}: Props) {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>Choose how you want to add your photo</Text>

          <TouchableOpacity style={styles.option} activeOpacity={0.8} onPress={onCamera} accessibilityRole="button">
            <View style={styles.iconCircle}>
              <Ionicons name="camera-outline" size={22} color={colors.accent} />
            </View>
            <Text style={styles.optionText}>Take a photo</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.option} activeOpacity={0.8} onPress={onGallery} accessibilityRole="button">
            <View style={styles.iconCircle}>
              <Ionicons name="images-outline" size={22} color={colors.accent} />
            </View>
            <Text style={styles.optionText}>Choose from gallery</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancel} activeOpacity={0.7} onPress={onClose} accessibilityRole="button">
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.cardBorder,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: 32,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
    marginBottom: space.lg,
  },
  title: { color: colors.text, fontSize: 18, fontFamily: font.bold, textAlign: "center" },
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    fontFamily: font.regular,
    textAlign: "center",
    marginTop: 4,
    marginBottom: space.lg,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.field,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
    marginBottom: space.sm,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: space.md,
  },
  optionText: { flex: 1, color: colors.text, fontSize: 15, fontFamily: font.semibold },
  cancel: { alignItems: "center", paddingVertical: space.md, marginTop: space.xs },
  cancelText: { color: colors.textMuted, fontSize: 14, fontFamily: font.medium },
});
