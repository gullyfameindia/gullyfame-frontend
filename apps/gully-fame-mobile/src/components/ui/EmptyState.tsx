import type { ComponentProps } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, font, radius } from "@/theme/tokens";

/**
 * The one look for "nothing here", "coming soon" and "couldn't load": a gold icon in a soft
 * circle, a title, a short line of text and an optional button.
 */
export default function EmptyState({
  icon,
  title,
  text,
  actionLabel,
  onAction,
  actionTestID,
  compact = false,
  fill = false,
  testID,
}: {
  icon: ComponentProps<typeof Ionicons>["name"];
  title: string;
  text?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionTestID?: string;
  /** Tighter spacing, for use inside a card or a section. */
  compact?: boolean;
  /** Centres in all the space available. */
  fill?: boolean;
  testID?: string;
}) {
  return (
    <View style={[styles.wrap, compact && styles.wrapCompact, fill && styles.fill]} testID={testID}>
      <View style={[styles.icon, compact && styles.iconCompact]}>
        <Ionicons name={icon} size={compact ? 24 : 28} color={colors.accent} />
      </View>
      <Text style={[styles.title, compact && styles.titleCompact]}>{title}</Text>
      {text ? <Text style={styles.text}>{text}</Text> : null}
      {actionLabel && onAction ? (
        <TouchableOpacity style={styles.button} onPress={onAction} activeOpacity={0.8} accessibilityRole="button" testID={actionTestID}>
          <Text style={styles.buttonText}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", paddingVertical: 60, paddingHorizontal: 24 },
  wrapCompact: { paddingVertical: 24, paddingHorizontal: 16 },
  fill: { flex: 1, justifyContent: "center" },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  iconCompact: { width: 52, height: 52, borderRadius: 26, marginBottom: 10 },
  title: { color: colors.text, fontSize: 18, fontFamily: font.bold, textAlign: "center" },
  titleCompact: { fontSize: 16 },
  text: { color: colors.textBody, fontSize: 14, lineHeight: 20, fontFamily: font.regular, textAlign: "center", marginTop: 6 },
  button: { marginTop: 18, paddingHorizontal: 22, paddingVertical: 11, borderRadius: radius.pill, backgroundColor: colors.accent },
  buttonText: { color: colors.page, fontSize: 14, fontFamily: font.bold },
});
