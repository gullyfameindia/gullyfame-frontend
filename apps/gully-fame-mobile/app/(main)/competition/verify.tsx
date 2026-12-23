import { useState } from "react";
import { safeDecode } from "@/utils/routeParams";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Platform,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { safeBack } from "@/utils/safeBack";
import Svg, { Path } from "react-native-svg";


export default function VerifyIdentityScreen() {
  const params = useLocalSearchParams();
  const competitionId = params.competitionId ? String(params.competitionId) : "";
  const competitionNameParam = params.competitionName ? String(params.competitionName) : "";
  const entryFeeParam = params.entryFee ? String(params.entryFee) : "";

  const competitionName = competitionNameParam ? safeDecode(competitionNameParam) : "Gully Fame Competition";
  const entryFee = entryFeeParam ? safeDecode(entryFeeParam) : "Free Entry";

  const [hasVerified, setHasVerified] = useState(false);

  const handleVerification = () => {
    setHasVerified(true);
    
    setTimeout(() => {
      const encodedCompetitionName = encodeURIComponent(competitionName);
      const encodedEntryFee = encodeURIComponent(entryFee);
      router.push(
        `/(main)/competition/payment?competitionId=${competitionId}&competitionName=${encodedCompetitionName}&entryFee=${encodedEntryFee}` as any
      );
    }, 500);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#17100A" />
      <ScrollView 
        contentContainerStyle={styles.scrollContent} 
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" hitSlop={10} onPress={() => safeBack("/(main)/home")} style={styles.headerBackButton}>
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
              <Path d="M19 12H5M12 19l-7-7 7-7" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Face Verification</Text>
          <View style={styles.headerBackButton} />
        </View>

        <View style={styles.contentWrapper}>
          <View style={styles.faceIconContainer}>
            <View style={styles.faceIconCircle}>
              <Svg width={64} height={64} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M12 2a7 7 0 0 1 7 7v2a7 7 0 0 1-14 0V9a7 7 0 0 1 7-7z"
                  stroke="#EC9A15"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                <Path
                  d="M9.172 14.828A4.001 4.001 0 0 1 8 17v1m8-3a4.001 4.001 0 0 0 1.172 2.828"
                  stroke="#EC9A15"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </Svg>
            </View>
          </View>

          <Text style={styles.titleText}>Verify Your Identity</Text>
          <Text style={styles.subtitleText}>Quick face scan required to continue</Text>

          <View style={styles.competitionInfo}>
            <Text style={styles.competitionName}>{competitionName}</Text>
            <Text style={styles.entryFee}>{entryFee}</Text>
          </View>

          <TouchableOpacity 
            style={styles.verifyButton} 
            activeOpacity={0.9} 
            onPress={handleVerification}
          >
            <LinearGradient
              colors={hasVerified ? ["#34D399", "#34D399"] : ['#EC9A15', '#EC9A15']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.verifyGradient}
            >
              <Text style={styles.verifyButtonText}>
                {hasVerified ? "✓ Verified" : "Start Face Scan"}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#17100A",
    paddingTop: Platform.OS === "android" ? 20 : 0,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "ios" ? 60 : 20,
    paddingBottom: 30,
  },
  headerBackButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255, 228, 190, 0.08)",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    color: "#F7F1E8",
    fontSize: 20, fontFamily: "Inter_700Bold",
  },
  contentWrapper: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  faceIconContainer: {
    marginBottom: 40,
    alignItems: "center",
  },
  faceIconCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "rgba(236, 154, 21,0.15)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "rgba(255, 228, 190, 0.08)",
  },
  titleText: {
    color: "#F7F1E8",
    fontSize: 24, fontFamily: "Inter_700Bold",
    marginBottom: 8,
    textAlign: "center",
  },
  subtitleText: {
    color: "#E3D7C8",
    fontSize: 15, fontFamily: "Inter_400Regular",
    textAlign: "center",
    marginBottom: 40,
  },
  competitionInfo: {
    width: "100%",
    backgroundColor: "#241A11",
    borderRadius: 16,
    padding: 20,
    marginBottom: 40,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.06)",
  },
  competitionName: {
    color: "#F7F1E8",
    fontSize: 16, fontFamily: "Inter_600SemiBold",
    marginBottom: 8,
    textAlign: "center",
  },
  entryFee: {
    color: "#F2B74A",
    fontSize: 14, fontFamily: "Inter_400Regular",
  },
  verifyButton: {
    width: "100%",
    borderRadius: 999,
    overflow: "hidden",
    marginTop: 20,
  },
  verifyGradient: {
    paddingVertical: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  verifyButtonText: {
    color: "#17100A",
    fontSize: 16, fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.5,
  },
});

