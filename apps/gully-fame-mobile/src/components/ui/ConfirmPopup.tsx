import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { popup } from "@/theme/popup";
import { colors } from "@/theme/tokens";

type Props = {
  visible: boolean;
  title: string;
  message: string;
  confirmText: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** Red confirm button, for deleting and blocking. */
  danger?: boolean;
  /** Optional second choice between confirm and cancel, e.g. "Delete for everyone". */
  extraAction?: { text: string; onPress: () => void };
};

/** In-app confirmation popup with a cancel and a confirm button. */
export default function ConfirmPopup({
  visible,
  title,
  message,
  confirmText,
  cancelText = "Cancel",
  onConfirm,
  onCancel,
  danger = false,
  extraAction,
}: Props) {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>

          <TouchableOpacity style={[styles.primaryButton, danger && styles.dangerButton]} onPress={onConfirm} activeOpacity={0.8} accessibilityRole="button">
            <Text style={[styles.primaryText, danger && styles.dangerText]}>{confirmText}</Text>
          </TouchableOpacity>
          {extraAction ? (
            <TouchableOpacity style={styles.outlineButton} onPress={extraAction.onPress} activeOpacity={0.8} accessibilityRole="button">
              <Text style={styles.outlineText}>{extraAction.text}</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.secondaryButton} onPress={onCancel} activeOpacity={0.7} accessibilityRole="button">
            <Text style={styles.secondaryText}>{cancelText}</Text>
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
  primaryButton: popup.button,
  primaryText: popup.buttonText,
  dangerButton: { backgroundColor: colors.dangerSolid },
  dangerText: { color: colors.text },
  outlineButton: popup.outlineButton,
  outlineText: popup.outlineText,
  secondaryButton: popup.cancel,
  secondaryText: popup.cancelText,
});
