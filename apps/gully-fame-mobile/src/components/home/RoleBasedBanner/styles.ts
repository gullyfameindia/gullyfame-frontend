import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  communityBannerSection: {
    marginBottom: 20,
    paddingHorizontal: 16,
  },
  // Text on top, a full-width warm-white button underneath.
  communityBanner: {
    gap: 14,
    padding: 20,
    borderRadius: 12,
    backgroundColor: "#241A11",
  },
  bannerText: {},
  bannerTitle: {
    color: "#F7F1E8",
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  bannerBody: {
    color: "#BBAA96",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    fontFamily: "Inter_400Regular",
  },
  bannerButton: {
    height: 44,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F7F1E8",
  },
  bannerButtonText: {
    color: "#17100A",
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
});
