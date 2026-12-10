import { StyleSheet } from "react-native";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

export const HERO_SIDE = 16;
export const HERO_GAP = 10;

export const styles = StyleSheet.create({
  wrap: { marginBottom: 24 },
  card: {
    height: 196,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#1A1A1A",
    justifyContent: "flex-end",
  },
  image: { ...FILL, width: "100%", height: "100%", resizeMode: "cover" },
  shade: FILL,
  text: { padding: 16 },
  kicker: { color: "#EC9A15", fontSize: 12, fontFamily: "Inter_600SemiBold", marginBottom: 2 },
  title: { color: "#FFFFFF", fontSize: 22, fontFamily: "Inter_700Bold", marginBottom: 4 },
  body: { color: "rgba(255,255,255,0.8)", fontSize: 13, lineHeight: 18, fontFamily: "Inter_400Regular" },
  dots: { flexDirection: "row", justifyContent: "center", gap: 4, marginTop: 10 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.25)" },
  dotOn: { width: 14, backgroundColor: "#FFFFFF" },
});
