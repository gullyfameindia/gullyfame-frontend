import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  communityBannerSection: {
    marginBottom: 20,
    paddingHorizontal: 16,
  },
  communityBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 14,
    backgroundColor: "#1A1A1A",
  },
  bannerText: { flex: 1 },
  bannerTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 2,
  },
  bannerBody: {
    color: "#8A8F90",
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "Inter_400Regular",
  },
  bannerButton: {
    backgroundColor: "#EC9A15",
    paddingHorizontal: 16,
    height: 34,
    justifyContent: "center",
    borderRadius: 17,
  },
  bannerButtonText: {
    color: "#1A1A1A",
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
});
