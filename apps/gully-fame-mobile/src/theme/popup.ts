import type { TextStyle, ViewStyle } from "react-native";
import { colors, font, radius, space } from "./tokens";

/**
 * One look for every popup, on web and in the app: a plain brown card, a bold title in normal
 * case, flat rows with line icons, one gold button. No glow, no boxes around rows.
 *
 *   const styles = StyleSheet.create({ sheet: { ...popup.sheet, maxHeight: "80%" }, title: popup.title });
 */
export const popup = {
  backdrop: { flex: 1, backgroundColor: "rgba(0, 0, 0, 0.6)" },

  /** Slides up from the bottom (a centred window on computers, see utils/webPopups.web.ts). */
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.cardBorder,
    paddingTop: space.sm,
  },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.line, marginBottom: space.md },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md, marginBottom: space.md },
  title: { color: colors.text, fontSize: 18, fontFamily: font.bold },
  subtitle: { color: colors.textMuted, fontSize: 13, lineHeight: 18, fontFamily: font.regular },
  close: { width: 32, height: 32, alignItems: "flex-end", justifyContent: "center" },

  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 52 },
  rowText: { flex: 1, color: colors.text, fontSize: 16, fontFamily: font.medium },
  danger: { color: colors.danger },

  /** Small card in the middle: questions and notices. */
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: space.xl,
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
  },
  message: { color: colors.textBody, fontSize: 14, lineHeight: 20, fontFamily: font.regular, marginTop: space.sm, marginBottom: 20 },

  button: { height: 48, borderRadius: radius.pill, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  buttonText: { color: colors.page, fontSize: 15, fontFamily: font.bold },
  outlineButton: { height: 48, marginTop: space.sm, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  outlineText: { color: colors.text, fontSize: 15, fontFamily: font.semibold },
  cancel: { height: 44, marginTop: space.xs, alignItems: "center", justifyContent: "center" },
  cancelText: { color: colors.textMuted, fontSize: 15, fontFamily: font.semibold },
} satisfies Record<string, ViewStyle | TextStyle>;
