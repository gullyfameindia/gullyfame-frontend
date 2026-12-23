import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  upgradeBanner: {
    width: "100%",
  },
  modalTitle: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: "#F7F1E8",
    textAlign: "center",
    marginBottom: 24,
  },
  crossIconWrapper: {
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    padding: 6,
    borderRadius: 20,
  },
  benefitIconContainer: {
    width: 30,
    alignItems: "center",
    marginRight: 12,
  },
  bulletPoint: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#EC9A15",
  },
  upgradeModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  upgradeModalContainer: {
    width: "100%",
    backgroundColor: "#17100A",
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.08)",
    shadowColor: "#EC9A15",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 10,
  },
  upgradeBannerContainer: {
    width: "100%",
    height: 180,
    position: "relative",
  },
  upgradeImage: {
    width: "100%",
    height: "100%",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  upgradeCross: {
    position: "absolute",
    top: 16,
    right: 16,
    zIndex: 10,
  },
  upgradeModalContent: {
    padding: 24,
  },
  upgradeBenefitsCard: {
    backgroundColor: "#241A11",
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.08)",
  },
  upgradeLabel: {
    fontSize: 14,
    fontFamily: "Inter_700Bold",
    color: "#EC9A15",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 16,
  },
  upgradeBenefitsListContainer: {
    gap: 16,
  },
  upgradeBenefitRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  upgradeBenefitText: {
    flexShrink: 1,
    fontSize: 16,
    color: "#E5DCD0",
    lineHeight: 22,
    fontFamily: "Inter_500Medium",
  },
  upgradeButton: {
    backgroundColor: "#EC9A15",
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  upgradeButtonText: {
    color: "#17100A",
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
});
