import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  section: { marginBottom: 28 },
  sectionTitle: {
    color: "#FFFFFF",
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  row: { paddingHorizontal: 16, gap: 14 },
  item: { width: 64, alignItems: "center" },
  circle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#1A1A1A",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  label: {
    color: "#CAD7D8",
    fontSize: 11,
    lineHeight: 14,
    textAlign: "center",
    fontFamily: "Inter_500Medium",
  },
});
