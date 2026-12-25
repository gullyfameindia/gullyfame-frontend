import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { popup } from "@/theme/popup";
import { colors, space } from "@/theme/tokens";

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
            <Ionicons name="camera-outline" size={22} color={colors.text} />
            <Text style={styles.optionText}>Take a photo</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.option} activeOpacity={0.8} onPress={onGallery} accessibilityRole="button">
            <Ionicons name="images-outline" size={22} color={colors.text} />
            <Text style={styles.optionText}>Choose from gallery</Text>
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
  overlay: { ...popup.backdrop, justifyContent: "flex-end" },
  sheet: { ...popup.sheet, paddingHorizontal: 20, paddingBottom: space.xl },
  handle: popup.handle,
  title: popup.title,
  subtitle: { ...popup.subtitle, marginTop: 2, marginBottom: space.sm },
  option: popup.row,
  optionText: popup.rowText,
  cancel: popup.cancel,
  cancelText: popup.cancelText,
});
