import { router } from "expo-router";
<<<<<<< HEAD
import { Platform, StatusBar, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import EmptyState from "@/components/ui/EmptyState";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { colors } from "@/theme/tokens";
=======
import KeyboardAvoidingScreen from "@/components/KeyboardAvoidingScreen";
import { useState } from "react";
import { Dimensions, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import BottomNav from "@components/layout/BottomNav";
import { BackIcon, CommunityIcon, UserIconSVG as UserIcon, HomeIconSVG, SearchIconSVG } from "@/icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ReelIconSVG as ReelIcon } from "@/icons";

const { width, height } = Dimensions.get("window");

const tabs = [
  { name: "Home", icon: HomeIconSVG, label: "" },
  { name: "Reel", icon: ReelIcon, label: "GullyReel" },
  { name: "Upload", icon: null, label: "UPLOAD" },
  { name: "Search", icon: SearchIconSVG, label: "" },
  { name: "MyFame", icon: UserIcon, label: "" },
];
>>>>>>> 63c4ea3e561070ced4ae8dfe0fa6cf9c5588236e

/**
 * Opened from the profile menu. The API has no communities endpoints yet, so nothing here can load
 * or publish: show one clear note instead of an empty list and a composer that does nothing.
 */
export default function CommunityScreen() {
<<<<<<< HEAD
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.container, { paddingTop: Platform.OS === "android" ? insets.top : 0 }]}>
      <StatusBar barStyle="light-content" backgroundColor={colors.page} />
      <ScreenHeader title="Community" />
      <EmptyState
        testID="community-coming-soon"
        icon="people-outline"
        title="Communities are coming soon"
        text="Groups for each talent and city are on the way. For now, post reels and enter competitions."
        actionLabel="Browse competitions"
        onAction={() => router.push("/(main)/competitions/live" as any)}
        actionTestID="community-browse-competitions"
=======
  // Community is not one of the bar's tabs, so no tab is lit here.
  const [activeTab, setActiveTab] = useState("");
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingScreen style={styles.container}>
      <StatusBar barStyle="light-content" />

      {}
      <ScrollView contentContainerStyle={styles.mainScrollContainer}>
        {}
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" hitSlop={10}
            onPress={() => router.push("/(main)")}
            style={styles.backButton}
            testID="community-back"
          >
            <BackIcon />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Communities</Text>
        </View>

        {/* The API collection has no communities or community-posts endpoints yet, so nothing here can
            load or publish. Show one clear note instead of an empty list and a composer that does nothing. */}
        <View style={styles.comingSoonCard} testID="community-coming-soon">
          <CommunityIcon color="#EC9A15" />
          <Text style={styles.comingSoonTitle}>Communities are coming soon</Text>
          <Text style={styles.comingSoonText}>
            Groups for each talent and city are on the way. For now, post reels and enter competitions.
          </Text>
          <TouchableOpacity
            style={styles.comingSoonButton}
            onPress={() => router.push("/(main)/competitions/live" as any)}
            testID="community-browse-competitions"
          >
            <Text style={styles.comingSoonButtonText}>Browse competitions</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <BottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        tabs={tabs}
        onOpenDrawer={() => {}}
>>>>>>> 63c4ea3e561070ced4ae8dfe0fa6cf9c5588236e
      />
    </View>
  );
}

const styles = StyleSheet.create({
<<<<<<< HEAD
  container: { flex: 1, backgroundColor: colors.page },
=======
  container: {
    flex: 1,
    backgroundColor: "#17100A",
    position: "relative",
  },
  
  comingSoonCard: {
    marginHorizontal: 20,
    marginTop: 28,
    padding: 24,
    borderRadius: 16,
    backgroundColor: "#241A11",
    borderWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.08)",
    alignItems: "center",
    gap: 10,
  },
  comingSoonTitle: {
    color: "#F7F1E8",
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
  },
  comingSoonText: {
    color: "#BBAA96",
    fontSize: 14, fontFamily: "Inter_400Regular",
    lineHeight: 20,
    textAlign: "center",
  },
  comingSoonButton: {
    marginTop: 6,
    backgroundColor: "#EC9A15",
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  comingSoonButtonText: {
    color: "#17100A",
    fontWeight: "700",
  },
  mainScrollContainer: {
    paddingBottom: 100, 
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    paddingHorizontal: 20,
    marginBottom: 12,
    marginTop: 4,
    paddingTop: 0, 
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginBottom: 12,
    marginTop: 12,
  },
  backButton: {
    position: "absolute",
    left: 20,
    padding: 4,
    paddingTop: 60, 
  },
  headerTitle: {
    fontSize: 20, fontFamily: "Inter_700Bold",
    color: "#F7F1E8",
    textAlign: "center",
  },
  subtitle: {
    fontSize: width * 0.05, fontFamily: "Inter_400Regular",
    color: "#F7F1E8",
    textAlign: "center",
    marginTop: height * 0.01,
    paddingHorizontal: width * 0.15,
  },
  sectionTitle: {
    fontSize: width * 0.05, fontFamily: "Inter_700Bold",
    color: "#F7F1E8",
    marginTop: height * 0.05,
  },
  viewAll: {
    fontSize: width * 0.035, fontFamily: "Inter_400Regular",
    color: "#F7F1E8",
    opacity: 0.8,
    marginTop: height * 0.05,
  },
  
  horizontalScrollContainer: {
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 20,
    marginTop: 20,
  },
  item: {
    alignItems: "center",
    width: width * 0.22,
  },
  imageWrapper: {
    position: "relative",
    width: width * 0.17,
    height: width * 0.17,
    borderRadius: width * 0.085,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
    borderRadius: width * 0.085,
  },
  
  hotBadge: {
    position: "absolute",
    right: -5,
    top: -5,
    fontSize: 18, fontFamily: "Inter_400Regular",
  },
  comingSoonOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 35,
  },
  name: {
    color: "#F7F1E8",
    fontSize: width * 0.03, fontFamily: "Inter_600SemiBold",
    marginTop: height * 0.01,
    textAlign: "center",
  },

  
  sectionfeed: {
    backgroundColor: "white",
    marginTop: 40, 
    position: "relative",
  },
  feedTabsContainer: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 10,
    gap: 20,
  },
  feedTab: {
    paddingVertical: 15,
    position: "relative", 
  },
  feedTabText: {
    fontSize: width * 0.04, fontFamily: "Inter_400Regular",
  },
  feedTabActiveText: {
    color: "#EC9A15", 
  },
  feedTabInactiveText: {
    color: "#4B5563", 
  },
  activeTabUnderline: {
    height: 5,
    backgroundColor: "#EC9A15", 
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  
  feedContent: {
    padding: 20,
    minHeight: 300, 
    alignItems: "center",
    justifyContent: "center",
  },
  feedContentText: {
    color: "#F7F1E8",
    fontSize: 16, fontFamily: "Inter_400Regular",
    opacity: 0.7,
  },

  
  sectionpost: {
    backgroundColor: "white",
    borderRadius: 12,
    marginTop: 50,
    marginBottom: 20,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  postInputContainer: {
    flexDirection: "row",
    gap: 0,
  },
  profileIconContainer: {
    width: width * 0.075,
    height: width * 0.075,
    borderRadius: width * 0.038,
    overflow: "hidden",
    marginTop: height * 0.006,
  },
  defaultProfileIcon: {
    width: "100%",
    height: "100%",
    backgroundColor: "#EC9A15",
    justifyContent: "center",
    alignItems: "center",
  },
  profileInitial: {
    color: "#F7F1E8",
    fontSize: width * 0.038, fontFamily: "Inter_400Regular",
  },
  postInputContent: {
    flex: 1,
    gap: 20,
  },
  postPlaceholder: {
    fontSize: 15, fontFamily: "Inter_400Regular",
    color: "#BBAA96",
    lineHeight: 22,
  },
  postActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  addPostButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
    marginLeft: -25,
  },
  addPostText: {
    fontSize: width * 0.035, fontFamily: "Inter_400Regular",
    color: "#95836F",
  },
  postInput: {
    fontSize: width * 0.038, fontFamily: "Inter_400Regular",
    color: "#111827",
    lineHeight: height * 0.027,
    borderWidth: 1,
    borderColor: "#ffffff",
  },
  publishButton: {
    backgroundColor: "#EC9A15",
    paddingHorizontal: width * 0.06,
    paddingVertical: height * 0.015,
    borderRadius: width * 0.06,
    color: "#F7F1E8",
  },
  publishButtonText: {
    color: "#F7F1E8",
    fontSize: width * 0.035, fontFamily: "Inter_600SemiBold",
  },
  postdivider: {
    height: 1,
    backgroundColor: "#EBEEF0",
    width: "100%",
    right: 30,
  },
>>>>>>> 63c4ea3e561070ced4ae8dfe0fa6cf9c5588236e
});
