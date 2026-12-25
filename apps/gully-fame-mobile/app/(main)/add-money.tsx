import { useState, useCallback, useEffect } from "react";
import KeyboardAvoidingScreen from "@/components/KeyboardAvoidingScreen";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, Platform, Alert, ActivityIndicator, TextInput } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { safeBack } from "@/utils/safeBack";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { BackIcon } from "@/icons";
import { getWallet, rechargeWallet, coinsForRupees } from "@/api/services/walletService";
import { useRemoteConfig } from "@/hooks/useRemoteConfig";
import { getProfile, displayName } from "@/api/services/userService";
import { getErrorMessage } from "@/api/client";
import { toastError, toastSuccess } from "@/components/ui/Toast";
import { COIN_PURCHASE_ENABLED } from "@/config/features";
import { SkeletonDetail } from "@/components/Skeleton/Skeleton";

interface CoinPackage {
  id: string;
  coins: number;
  finalPrice: number;
  popular?: boolean;
}

// The backend accepts any whole amount within the admin's recharge limits, at the admin's coin
// price (Settings > Coins; ₹1 = 10 coins by default). These are quick picks; the custom field
// covers any other amount. The server prices the order itself, so the app only shows the number.
const QUICK_AMOUNTS = [50, 100, 250, 500, 1000, 2000];
const coinPackages_ = (coinsPerRupee: number, min: number, max: number): CoinPackage[] =>
  QUICK_AMOUNTS.filter((amount) => amount >= min && amount <= max).map((amount) => ({
    id: String(amount),
    coins: amount * coinsPerRupee,
    finalPrice: amount,
    popular: amount === 250,
  }));

// While coin purchase is switched off, anyone who reaches this screen (old link,
// back stack) is sent back with a message. The purchase screen below is kept.
export default function AddMoneyRoute() {
  return COIN_PURCHASE_ENABLED ? <AddMoneyScreen /> : <CoinPurchaseUnavailable />;
}

function CoinPurchaseUnavailable() {
  useEffect(() => {
    toastError("Buying coins is not available yet.");
    if (router.canGoBack()) safeBack("/(main)/home");
    else router.replace("/(main)/coins" as any);
  }, []);
  return <View style={{ flex: 1, backgroundColor: "#000" }} />;
}

function AddMoneyScreen() {
  const { rules } = useRemoteConfig();
  const limits = { min: rules.walletMinRecharge, max: rules.walletMaxRecharge };
  const coinPackages = coinPackages_(rules.coinsPerRupee, limits.min, limits.max);
  const [selectedPackage, setSelectedPackage] = useState<CoinPackage | null>(
    () => coinPackages.find((p) => p.popular) || null
  );
  const [customAmount, setCustomAmount] = useState("");
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [userInfo, setUserInfo] = useState({ email: "", phone: "", name: "" });

  const loadDetails = useCallback(async () => {
    setLoading(true);
    try {
      const [wallet, profile] = await Promise.all([getWallet(1, 1), getProfile()]);
      setBalance(wallet.balance);
      setUserInfo({
        email: profile.email || "",
        phone: profile.mobile || "",
        name: displayName(profile),
      });
    } catch (error) {
      toastError(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadDetails();
    }, [loadDetails])
  );

  const handleCustomAmount = (text: string) => {
    const digits = text.replace(/[^0-9]/g, "").slice(0, 6);
    setCustomAmount(digits);
    if (digits) {
      const amount = parseInt(digits, 10);
      setSelectedPackage({ id: "custom", coins: coinsForRupees(amount), finalPrice: amount });
    } else {
      setSelectedPackage(null);
    }
  };

  const handlePayment = async (packageData: CoinPackage) => {
    if (processing) return;
    setProcessing(true);
    try {
      const outcome = await rechargeWallet(packageData.finalPrice, {
        name: userInfo.name || undefined,
        email: userInfo.email || undefined,
        contact: userInfo.phone || undefined,
      });
      if (outcome.status === "paid") {
        if (typeof outcome.balance === "number") setBalance(outcome.balance);
        toastSuccess(`${(outcome.coins ?? packageData.coins).toLocaleString("en-IN")} GFI coins added to your wallet.`);
        safeBack("/(main)/home");
      } else if (outcome.status === "pending") {
        Alert.alert("Payment processing", outcome.message);
      } else if (outcome.status === "failed") {
        Alert.alert("Payment failed", outcome.message);
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <KeyboardAvoidingScreen style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#17100A" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" hitSlop={10}
          onPress={() => safeBack("/(main)/home")}
          style={styles.backButton}
        >
          <BackIcon />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Add GFI Coins</Text>
        <View style={styles.backButton} />
      </View>

      {loading ? (
        <SkeletonDetail bannerHeight={120} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {balance !== null && (
            <Text style={styles.sectionTitle}>Current balance: {balance.toLocaleString()} GFI Coins</Text>
          )}

          {/* Info Card */}
          <View style={styles.infoCard}>
            <Ionicons name="information-circle" size={20} color="#EC9A15" />
            <Text style={styles.infoText}>
              ₹1 = {rules.coinsPerRupee.toLocaleString("en-IN")} GFI coins. Use them to support creators and take part in exclusive competitions.
            </Text>
          </View>

          {/* Coin Packages Grid */}
          <Text style={styles.sectionTitle}>Choose a Package</Text>
          <View style={styles.packagesGrid}>
            {coinPackages.map((pkg) => (
              <TouchableOpacity
                key={pkg.id}
                style={[
                  styles.packageCard,
                  selectedPackage?.id === pkg.id && styles.packageCardSelected,
                ]}
                onPress={() => {
                  setCustomAmount("");
                  setSelectedPackage(pkg);
                }}
                disabled={processing}
              >
                {pkg.popular && (
                  <LinearGradient
                    colors={["#EC9A15", "#EC9A15"]}
                    style={styles.popularBadge}
                  >
                    <Text style={styles.popularBadgeText}>Popular</Text>
                  </LinearGradient>
                )}

                <Text style={styles.coinAmount}>{pkg.coins}</Text>
                <Text style={styles.coinLabel}>GFI Coins</Text>

                <Text style={styles.finalPrice}>₹{pkg.finalPrice}</Text>

              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.sectionTitle}>Or enter an amount</Text>
          <TextInput
            style={styles.customAmountInput}
            value={customAmount}
            onChangeText={handleCustomAmount}
            keyboardType="number-pad"
            placeholder={`₹${limits.min.toLocaleString("en-IN")} – ₹${limits.max.toLocaleString("en-IN")}`}
            placeholderTextColor="#BBAA96"
            editable={!processing}
          />

          {/* Selected Package Details */}
          {selectedPackage && (
            <View style={styles.detailsCard}>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Coins</Text>
                <Text style={styles.detailValue}>{selectedPackage.coins}</Text>
              </View>
              <View style={styles.detailDivider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Price</Text>
                <Text style={[styles.detailValue, { fontSize: 20 }]}>
                  ₹{selectedPackage.finalPrice}
                </Text>
              </View>
            </View>
          )}

          {/* Payment Info */}
          <View style={styles.paymentInfoCard}>
            <Text style={styles.paymentInfoTitle}>Payment Details</Text>
            <View style={styles.paymentInfoItem}>
              <Text style={styles.paymentInfoLabel}>Email:</Text>
              <Text style={styles.paymentInfoValue}>{userInfo.email || "Not provided"}</Text>
            </View>
            <View style={styles.paymentInfoItem}>
              <Text style={styles.paymentInfoLabel}>Phone:</Text>
              <Text style={styles.paymentInfoValue}>{userInfo.phone || "Not provided"}</Text>
            </View>
            <Text style={styles.paymentNote}>
              Payments are processed by Razorpay.
            </Text>
          </View>

          {/* Payment Button */}
          {selectedPackage && (
            <TouchableOpacity
              style={[styles.paymentButton, processing && styles.paymentButtonDisabled]}
              onPress={() => handlePayment(selectedPackage)}
              disabled={processing}
            >
              {processing ? (
                <>
                  <ActivityIndicator size="small" color="#fff" />
                  <Text style={styles.paymentButtonText}>Processing...</Text>
                </>
              ) : (
                <>
                  <Ionicons name="card" size={20} color="#fff" />
                  <Text style={styles.paymentButtonText}>
                    Pay ₹{selectedPackage.finalPrice} Now
                  </Text>
                </>
              )}
            </TouchableOpacity>
          )}

          {/* Spacing */}
          <View style={{ height: 30 }} />
        </ScrollView>
      )}
    </KeyboardAvoidingScreen>
  );
}

const styles = StyleSheet.create({
  customAmountInput: {
    backgroundColor: "rgba(255, 228, 190, 0.08)",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.10)",
    color: "#F7F1E8",
    fontSize: 16, fontFamily: "Inter_400Regular",
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  container: {
    flex: 1,
    backgroundColor: "#17100A",
    paddingTop: Platform.OS === "android" ? 20 : 0,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "ios" ? 60 : 20,
    paddingBottom: 20,
  },
  backButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    color: "#F7F1E8",
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 30,
  },
  infoCard: {
    backgroundColor: "rgba(236, 154, 21, 0.1)",
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 24,
    borderLeftWidth: 3,
    borderLeftColor: "#EC9A15",
  },
  infoText: {
    color: "#E3D7C8",
    fontSize: 14, fontFamily: "Inter_400Regular",
    flex: 1,
    marginLeft: 12,
  },
  sectionTitle: {
    color: "#F7F1E8",
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 16,
  },
  packagesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 24,
    gap: 12,
  },
  packageCard: {
    width: "48%",
    backgroundColor: "#2F2318",
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: "#4A3A2A",
    alignItems: "center",
  },
  packageCardSelected: {
    borderColor: "#EC9A15",
    backgroundColor: "rgba(236, 154, 21, 0.08)",
  },
  popularBadge: {
    position: "absolute",
    top: 0,
    right: 0,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomLeftRadius: 12,
    borderTopRightRadius: 14,
  },
  popularBadgeText: {
    color: "#F7F1E8",
    fontSize: 11,
    fontFamily: "Inter_700Bold",
  },
  coinAmount: {
    color: "#EC9A15",
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    marginTop: 8,
  },
  coinLabel: {
    color: "#BBAA96",
    fontSize: 12, fontFamily: "Inter_400Regular",
    marginBottom: 8,
  },
  originalPrice: {
    color: "#BBAA96",
    fontSize: 12, fontFamily: "Inter_400Regular",
    textDecorationLine: "line-through",
  },
  discountBadge: {
    color: "#22C55E",
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    marginVertical: 4,
  },
  finalPrice: {
    color: "#F7F1E8",
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    marginVertical: 8,
  },
  bonusBox: {
    backgroundColor: "rgba(34, 197, 94, 0.15)",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 8,
  },
  bonusText: {
    color: "#22C55E",
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  detailsCard: {
    backgroundColor: "#2F2318",
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: "#4A3A2A",
    marginBottom: 20,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
  },
  detailLabel: {
    color: "#BBAA96",
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  detailValue: {
    color: "#F7F1E8",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  detailDivider: {
    height: 1,
    backgroundColor: "#4A3A2A",
  },
  paymentInfoCard: {
    backgroundColor: "#2F2318",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#4A3A2A",
    marginBottom: 20,
  },
  paymentInfoTitle: {
    color: "#F7F1E8",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 12,
  },
  paymentInfoItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  paymentInfoLabel: {
    color: "#BBAA96",
    fontSize: 14, fontFamily: "Inter_400Regular",
  },
  paymentInfoValue: {
    color: "#F7F1E8",
    fontSize: 14, fontFamily: "Inter_400Regular",
  },
  paymentNote: {
    color: "#BBAA96",
    fontSize: 12, fontFamily: "Inter_400Regular",
    marginTop: 12,
    fontStyle: "italic",
  },
  paymentButton: {
    backgroundColor: "#EC9A15",
    borderRadius: 999,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginBottom: 20,
  },
  paymentButtonDisabled: {
    opacity: 0.6,
  },
  paymentButtonText: {
    color: "#17100A",
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
});
