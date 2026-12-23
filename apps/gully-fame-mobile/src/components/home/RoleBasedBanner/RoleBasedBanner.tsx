import { router } from "expo-router";
import { View, TouchableOpacity, Text } from "react-native";
import { styles } from "./styles";
import { useUserRole } from "@/contexts/UserRoleContext";

const RoleBasedBanner = ({ onLayout }: { onLayout?: (event: any) => void }) => {
  const { role } = useUserRole();

  // Backend returns "participants" (plural), check for the exact type
  const isParticipant = role === "participants";

  return (
    <View style={styles.communityBannerSection} onLayout={onLayout}>
      <View style={styles.communityBanner}>
        <View style={styles.bannerText}>
          <Text style={styles.bannerTitle}>
            {isParticipant ? "Ready to compete?" : "Want to compete?"}
          </Text>
          <Text style={styles.bannerBody}>
            {isParticipant
              ? "Enter a live competition and win prizes."
              : "Switch to a participant account to enter competitions."}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.bannerButton}
          activeOpacity={0.8}
          onPress={() => {
            if (isParticipant) {
              router.push("/(main)/competitions/live" as any);
            } else {
              router.push("/(main)/account-center" as any);
            }
          }}
        >
          <Text style={styles.bannerButtonText}>{isParticipant ? "Enter a competition" : "Switch to participant"}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};
export default RoleBasedBanner;
