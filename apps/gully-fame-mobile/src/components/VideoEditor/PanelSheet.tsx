import { useEffect, useState, type ReactNode } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Keyboard, Platform, type DimensionValue } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EDITOR_ACCENT } from "./editorTheme";

interface PanelSheetProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** Height of the sheet (default 65% of the screen); "auto" fits the content. */
  height?: DimensionValue;
  /** Optional button next to close, e.g. "Done" or "Clear". */
  headerAction?: { label: string; onPress: () => void; disabled?: boolean };
  /** Set false when the content handles its own horizontal padding (lists, chip rows). */
  padded?: boolean;
  children: ReactNode;
}

/** Bottom sheet used by every editor tool panel, so they all look the same. */
export default function PanelSheet({
  title,
  subtitle,
  onClose,
  height = "65%",
  headerAction,
  padded = true,
  children,
}: PanelSheetProps) {
  const insets = useSafeAreaInsets();
  const keyboard = useIosKeyboardHeight();
  const auto = height === "auto";
  // iOS doesn't resize the window for the keyboard (Android does), so lift the sheet above it
  // and let it fill the space up to the top bar instead of its usual height.
  const placement = keyboard > 0
    ? { bottom: keyboard, paddingBottom: 12, ...(auto ? {} : { top: insets.top + 56, height: undefined }) }
    : { height: auto ? undefined : height, paddingBottom: Math.max(insets.bottom, 12) };
  return (
    <View style={[panel.container, placement]}>
      <View style={panel.handle} />
      <View style={panel.header}>
        <View style={panel.headerText}>
          <Text style={panel.title}>{title}</Text>
          {!!subtitle && <Text style={panel.subtitle}>{subtitle}</Text>}
        </View>
        {headerAction && (
          <TouchableOpacity
            style={[panel.headerAction, headerAction.disabled && panel.disabled]}
            onPress={headerAction.onPress}
            disabled={headerAction.disabled}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={panel.headerActionText}>{headerAction.label}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={panel.close} onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
          <Ionicons name="close" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
      <View style={[!auto && panel.body, padded && panel.bodyPadded]}>{children}</View>
    </View>
  );
}

function useIosKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const show = Keyboard.addListener("keyboardWillShow", (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardWillHide", () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

/** Shared pieces (chips, buttons, labels) so the panels match each other. */
export const panel = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#241A11",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: "rgba(255, 228, 190, 0.08)",
    paddingTop: 8,
  },
  handle: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#3D2E1F", marginBottom: 10 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: 16, marginBottom: 12 },
  headerText: { flex: 1 },
  title: { color: "#fff", fontSize: 18, fontFamily: "Inter_700Bold" },
  subtitle: { color: "#BBAA96", fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  headerAction: { height: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: "center", backgroundColor: EDITOR_ACCENT },
  headerActionText: { color: "#000", fontSize: 13, fontFamily: "Inter_700Bold" },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#2F2318" },
  body: { flex: 1 },
  bodyPadded: { paddingHorizontal: 16 },
  disabled: { opacity: 0.45 },

  sectionLabel: { color: "#BBAA96", fontSize: 12, fontFamily: "Inter_600SemiBold", marginBottom: 8, marginTop: 4 },
  chips: { gap: 8 },
  chip: {
    paddingHorizontal: 14,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    backgroundColor: "#2F2318",
    borderWidth: 1,
    borderColor: "#3D2E1F",
  },
  chipOn: { borderColor: EDITOR_ACCENT, backgroundColor: "rgba(236,154,21,0.15)" },
  chipText: { color: "#E3D7C8", fontSize: 13, fontFamily: "Inter_500Medium" },
  chipTextOn: { color: EDITOR_ACCENT, fontFamily: "Inter_600SemiBold" },
  card: { backgroundColor: "#241A11", borderRadius: 12, borderWidth: 1, borderColor: "#2F2318", padding: 12 },
  primaryButton: {
    height: 48,
    borderRadius: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: EDITOR_ACCENT,
  },
  primaryButtonText: { color: "#000", fontSize: 15, fontFamily: "Inter_700Bold" },
  secondaryButton: {
    height: 48,
    borderRadius: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#2F2318",
    borderWidth: 1,
    borderColor: "#3D2E1F",
  },
  secondaryButtonText: { color: "#fff", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  hint: { color: "#95836F", fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "center", marginTop: 8 },
  errorText: { color: "#FF6B6B", fontSize: 13, fontFamily: "Inter_500Medium", textAlign: "center" },
});
