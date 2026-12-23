import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  section: { marginBottom: 32 },
  sectionTitle: {
    color: "#F7F1E8",
    fontSize: 22,
    letterSpacing: -0.3,
    fontFamily: "Inter_700Bold",
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  row: { paddingHorizontal: 16, gap: 8 },
  // Compact chip: icon + name on one line.
  item: {
    height: 34,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 12,
    paddingRight: 14,
    borderRadius: 999,
    backgroundColor: "#2F2318",
  },
  itemOn: { backgroundColor: "#EC9A15" },
  labelOn: { color: "#17100A", fontFamily: "Inter_600SemiBold" },
  label: {
    color: "#F7F1E8",
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
});
