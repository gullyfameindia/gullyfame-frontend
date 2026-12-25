import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { popup } from "@/theme/popup";

type Props = {
  visible: boolean;
  title: string;
  message: string;
  onClose: () => void;
};

/** Small in-app popup for features that are not ready yet. */
export default function ComingSoonPopup({ visible, title, message, onClose }: Props) {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <TouchableOpacity style={styles.button} onPress={onClose} activeOpacity={0.8} accessibilityRole="button">
            <Text style={styles.buttonText}>Got it</Text>
          </TouchableOpacity>
        </View>
      </View>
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
