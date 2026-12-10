import { useCallback, useEffect, useState } from "react";
import { Alert, Modal, StyleSheet, Text, TouchableOpacity, View, type AlertButton, type AlertOptions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "@/theme/tokens";

/**
 * One popup for every error, warning and alert in the app, in the dark + orange theme.
 *
 *   showError("Couldn't save your profile.")
 *   showWarning("Your video is longer than 60 seconds.", "Video too long")
 *   showPopup({ type: "info", title: "Need help?", message: "...", buttons: [...] })
 *
 * `installAppPopup()` (called once in app/_layout.tsx) also routes React Native's
 * `Alert.alert` here, so existing alert calls show this popup with the same buttons.
 */

export type PopupType = "error" | "warning" | "info";

export interface PopupButton {
  text: string;
  /** "cancel" is shown last as a plain text button; "destructive" is red. */
  style?: "default" | "cancel" | "destructive";
  onPress?: () => void;
}

export interface PopupOptions {
  type?: PopupType;
  title?: string;
  message?: string;
  /** Defaults to a single "OK" button. */
  buttons?: PopupButton[];
  /** False: Android back button doesn't close it (the user must pick a button). Default true. */
  cancelable?: boolean;
  onDismiss?: () => void;
}

interface QueuedPopup extends PopupOptions {
  id: number;
}

const DEFAULT_TITLE: Record<PopupType, string> = {
  error: "Oops!",
  warning: "Heads up",
  info: "Note",
};

const ICON: Record<PopupType, keyof typeof Ionicons.glyphMap> = {
  error: "alert-circle-outline",
  warning: "warning-outline",
  info: "information-circle-outline",
};

const ICON_COLOR: Record<PopupType, string> = {
  error: colors.danger,
  warning: colors.accent,
  info: colors.accent,
};

const ICON_BG: Record<PopupType, string> = {
  error: colors.dangerSoft,
  warning: colors.accentSoft,
  info: colors.accentSoft,
};

// ---- Queue: one popup on screen at a time, the rest wait their turn. ----

type Listener = (queue: QueuedPopup[]) => void;
let queue: QueuedPopup[] = [];
let nextId = 1;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l(queue));

export function showPopup(options: PopupOptions) {
  if (!options.title && !options.message) return;
  // The same message fired twice in a row (e.g. a retried request) shows once.
  const last = queue[queue.length - 1];
  if (last && last.title === options.title && last.message === options.message && !options.buttons) return;
  queue = [...queue, { ...options, id: nextId++ }];
  emit();
}

export const showError = (message: string, title?: string) => showPopup({ type: "error", title, message });
export const showWarning = (message: string, title?: string) => showPopup({ type: "warning", title, message });
export const showInfo = (message: string, title?: string) => showPopup({ type: "info", title, message });

/**
 * Drop-in for `useState("")` error messages: setting a non-empty message also opens the popup.
 * The message stays in state, so a screen can still mark a field red while it is set.
 */
export function usePopupError(type: PopupType = "error"): [string, (message: string) => void] {
  const [message, setMessage] = useState("");
  const set = useCallback(
    (next: string) => {
      setMessage(next);
      if (next) showPopup({ type, message: next });
    },
    [type]
  );
  return [message, set];
}

function closeCurrent() {
  queue = queue.slice(1);
  emit();
}

/** Guess the popup style from an alert's title, e.g. "Error" → error, "Permission Denied" → warning. */
function typeFromTitle(title?: string): PopupType {
  const t = (title ?? "").toLowerCase();
  if (/error|fail|couldn.?t|could not|unable|invalid|wrong|denied|not allowed|problem/.test(t)) return "error";
  if (/warn|required|missing|not installed|limit|too |permission|sure|delete|remove|discard|leave|cancel/.test(t)) {
    return "warning";
  }
  return "info";
}

/** Same signature as React Native's Alert.alert, shown as the app popup. */
export function appAlert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) {
  showPopup({
    type: typeFromTitle(title),
    title,
    message,
    buttons: buttons?.map((b) => ({
      text: b.text ?? "OK",
      style: b.style === "cancel" || b.style === "destructive" ? b.style : "default",
      onPress: b.onPress ? () => b.onPress?.() : undefined,
    })),
    cancelable: options?.cancelable,
    onDismiss: options?.onDismiss,
  });
}

let installed = false;

/** Routes Alert.alert to the app popup. Call once at startup. */
export function installAppPopup() {
  if (installed) return;
  installed = true;
  Alert.alert = appAlert;
}

// ---- Host: mounted once at the app root. ----

export default function AppPopupHost() {
  const [current, setCurrent] = useState<QueuedPopup | null>(queue[0] ?? null);

  useEffect(() => {
    const listener: Listener = (q) => setCurrent(q[0] ?? null);
    listeners.add(listener);
    listener(queue);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const press = useCallback((button?: PopupButton) => {
    closeCurrent();
    // Run the action after the popup closes, so it can open another popup or navigate.
    if (button?.onPress) setTimeout(button.onPress, 0);
  }, []);

  if (!current) return null;

  const type = current.type ?? "error";
  const buttons: PopupButton[] = current.buttons?.length ? current.buttons : [{ text: "OK" }];
  const actions = buttons.filter((b) => b.style !== "cancel");
  const cancel = buttons.find((b) => b.style === "cancel");

  const onBack = () => {
    if (current.cancelable === false) return;
    current.onDismiss?.();
    press(cancel);
  };

  return (
    <Modal key={current.id} transparent visible animationType="fade" onRequestClose={onBack} statusBarTranslucent>
      <View style={styles.overlay}>
        <View style={styles.card} accessibilityRole="alert" accessibilityLiveRegion="assertive">
          <View style={[styles.iconCircle, { backgroundColor: ICON_BG[type] }]}>
            <Ionicons name={ICON[type]} size={30} color={ICON_COLOR[type]} />
          </View>
          <Text style={styles.title}>{current.title || DEFAULT_TITLE[type]}</Text>
          {current.message ? <Text style={styles.message}>{current.message}</Text> : null}

          {actions.map((b, i) => (
            <TouchableOpacity
              key={`${b.text}-${i}`}
              style={[
                i === 0 ? styles.primaryButton : styles.outlineButton,
                i === 0 && b.style === "destructive" && styles.destructiveButton,
              ]}
              onPress={() => press(b)}
              activeOpacity={0.85}
              accessibilityRole="button"
            >
              <Text
                style={[
                  i === 0 ? styles.primaryText : styles.outlineText,
                  i > 0 && b.style === "destructive" && styles.destructiveText,
                ]}
              >
                {b.text}
              </Text>
            </TouchableOpacity>
          ))}
          {cancel ? (
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => press(cancel)}
              activeOpacity={0.7}
              accessibilityRole="button"
            >
              <Text style={styles.cancelText}>{cancel.text}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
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
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },
  title: {
    color: colors.text,
    fontSize: 20,
    fontFamily: "PlayfairDisplay_700Bold",
    marginBottom: 8,
    textAlign: "center",
  },
  message: {
    color: colors.textBody,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    fontFamily: "Inter_400Regular",
    marginBottom: 20,
  },
  primaryButton: {
    width: "100%",
    backgroundColor: colors.accent,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  destructiveButton: { backgroundColor: colors.dangerSolid },
  primaryText: { color: "#FFFFFF", fontSize: 15, fontFamily: "Inter_700Bold" },
  outlineButton: {
    width: "100%",
    paddingVertical: 13,
    marginTop: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
  },
  outlineText: { color: colors.text, fontSize: 15, fontFamily: "Inter_600SemiBold" },
  destructiveText: { color: colors.danger },
  cancelButton: { width: "100%", alignItems: "center", paddingVertical: 14, marginTop: 6 },
  cancelText: { color: colors.textBody, fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
