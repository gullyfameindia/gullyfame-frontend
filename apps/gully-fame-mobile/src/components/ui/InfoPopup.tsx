import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { popup } from "@/theme/popup";

type Props = {
  visible: boolean;
  title: string;
  message: string;
  buttonText?: string;
  onClose: () => void;
};

/** In-app notice with one button, in the app's dark + orange theme (replaces plain error banners/alerts). */
export default function InfoPopup({
  visible,
  title,
  message,
  buttonText = "Got it",
  onClose,
}: Props) {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={styles.card} onPress={() => {}}>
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
  overlay: { ...popup.backdrop, justifyContent: "center", paddingHorizontal: 24 },
  card: popup.card,
  title: popup.title,
  message: popup.message,
  button: popup.button,
  buttonText: popup.buttonText,
});
