/**
 * GullyFame design tokens. Use these instead of raw hex values / sizes in new code.
 * Look: deep coffee-brown page, warm dark cards with a hairline edge, gold only on what you tap.
 */
export const colors = {
  page: "#17100A",
  /** Darkest brown: the profile posts section (tabs + video grid) and the Search screen. */
  pageDeep: "#120C07",
  /** Bottom bar background. */
  bar: "#0F0A06",
  card: "#241A11",
  /** Hairline edge on cards (no gold borders). */
  cardBorder: "rgba(255, 228, 190, 0.08)",
  field: "#2F2318",
  line: "#3D2E1F",

  accent: "#EC9A15",
  accentSoft: "rgba(236, 154, 21, 0.15)",

  /** Warm white. */
  text: "#F7F1E8",
  textBody: "#E3D7C8",
  textMuted: "#BBAA96",
  placeholder: "#95836F",

  danger: "#F87171",
  dangerSolid: "#DC2626",
  dangerSoft: "rgba(248, 113, 113, 0.12)",
  success: "#34D399",
  successSoft: "rgba(52, 211, 153, 0.12)",
} as const;

/** Three corner sizes only: chips/inputs, buttons/cards, sheets/hero cards. */
export const radius = {
  sm: 8,
  md: 12,
  lg: 20,
  pill: 999,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

/** Inter everywhere; titles use the bold weight. */
export const font = {
  title: "Inter_700Bold",
  titleMedium: "Inter_700Bold",
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
} as const;

export const type = {
  screenTitle: { fontFamily: font.title, fontSize: 22, color: colors.text },
  headerTitle: { fontFamily: font.titleMedium, fontSize: 19, color: colors.text },
  section: { fontFamily: font.semibold, fontSize: 16, color: colors.text },
  body: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.textBody },
  caption: { fontFamily: font.regular, fontSize: 12, lineHeight: 16, color: colors.textMuted },
  label: { fontFamily: font.semibold, fontSize: 13, color: colors.textBody },
  button: { fontFamily: font.bold, fontSize: 16 },
} as const;
