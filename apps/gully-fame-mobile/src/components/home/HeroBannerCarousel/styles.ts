import { StyleSheet } from "react-native";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

export const HERO_SIDE = 16;
export const HERO_GAP = 10;

export const styles = StyleSheet.create({
  wrap: { marginBottom: 32 },
  card: {
    height: 196,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#2F2318",
    justifyContent: "flex-end",
  },
  image: { ...FILL, width: "100%", height: "100%", resizeMode: "cover" },
  shade: FILL,
  text: { padding: 16 },
  kicker: {
    color: "#F2B74A",
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    fontFamily: "Inter_700Bold",
    marginBottom: 4,
  },
  title: { color: "#F7F1E8", fontSize: 22, letterSpacing: -0.4, fontFamily: "Inter_700Bold", marginBottom: 4 },
  body: { color: "#E3D7C8", fontSize: 13, lineHeight: 18, fontFamily: "Inter_400Regular" },
  dots: { flexDirection: "row", justifyContent: "center", gap: 5, marginTop: 10 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: "#4A3A2A" },
  dotOn: { width: 16, backgroundColor: "#EC9A15" },
});
