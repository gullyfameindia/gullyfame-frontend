import { StyleSheet } from "react-native";
import { popup } from "@/theme/popup";

export const styles = StyleSheet.create({
  upgradeBanner: {
    width: "100%",
  },
  modalTitle: { ...popup.title, marginBottom: 12 },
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
  upgradeModalOverlay: { ...popup.backdrop, justifyContent: "center", alignItems: "center", padding: 20 },
  upgradeModalContainer: { ...popup.card, padding: 0, overflow: "hidden" },
  upgradeBannerContainer: { width: "100%", height: 160 },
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
  upgradeModalContent: { padding: 20 },
  upgradeBenefitsCard: { marginBottom: 20 },
  upgradeLabel: { ...popup.subtitle, marginBottom: 12 },
  upgradeBenefitsListContainer: {
    gap: 16,
  },
  upgradeBenefitRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  upgradeBenefitText: { flexShrink: 1, fontSize: 15, lineHeight: 21, color: "#E3D7C8", fontFamily: "Inter_400Regular" },
  upgradeButton: popup.button,
  upgradeButtonText: popup.buttonText,
});
