import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  ScrollView,
  Image,
  StatusBar,
} from "react-native";
import { router } from "expo-router";
import { safeBack } from "@/utils/safeBack";
import Svg, { Path, G } from "react-native-svg";
import { useCompetitionList } from "@/hooks/useCompetitionList";
import { resolveMediaUrl } from "@/utils/mediaUrl";
import { SkeletonCards } from "@/components/Skeleton/Skeleton";

const { width } = Dimensions.get("window");

export default function PastCompetitionsScreen() {
  const { items: competitions, loading, error, reload } = useCompetitionList("ENDED");

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#3C2610" />
      
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" hitSlop={10} onPress={() => safeBack("/(main)/home")} style={styles.backButton}>
          <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
            <Path d="M19 12H5M12 19l-7-7 7-7" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/>
          </Svg>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Past Competitions</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView 
        style={styles.listContainer}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
      >
        <View style={styles.competitionsSection}>
          <Text style={styles.sectionTitle}>All Past Competitions</Text>

          {loading ? (
            <SkeletonCards count={3} />
          ) : error ? (
            <TouchableOpacity onPress={reload} style={{ padding: 40, alignItems: "center" }}>
              <Text style={{ color: "#ccc", textAlign: "center" }}>{error}</Text>
              <Text style={{ color: "#EC9A15", marginTop: 8 }}>Tap to retry</Text>
            </TouchableOpacity>
          ) : competitions.length === 0 ? (
            <View style={{ padding: 40, alignItems: "center" }}>
              <Text style={{ color: "#ccc" }}>No past competitions available.</Text>
            </View>
          ) : (
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.pastCompScroll}
            >
              {competitions.map((comp) => (
                <TouchableOpacity 
                  key={comp.id} 
                  style={styles.compCardNew}
                  activeOpacity={0.9}
                  onPress={() => router.push(`/(main)/competition/past/${comp.id}` as any)}
                >
                  <View style={styles.compCardInner}>
                  <View style={styles.compCardImageWrapper}>
                    <Image 
                      source={resolveMediaUrl(comp.image) ? { uri: resolveMediaUrl(comp.image)! } : require("@assets/images/media-placeholder.png")} 
                      style={styles.compCardImageNew} 
                      resizeMode="cover" 
                    />
                    <View style={styles.completedBadge}>
                      <Text style={styles.completedBadgeText}>Completed</Text>
                    </View>
                    <View style={styles.dateBadge}>
                      <Text style={styles.dateBadgeText}>
                        {comp.endDate ? new Date(comp.endDate).toLocaleDateString() : ""}
                      </Text>
                    </View>
                  </View>
                  
                  <View style={styles.compCardContentNew}>
                    <Text style={styles.compCardTitleNew} numberOfLines={2}>{comp.title}</Text>
                    <Text style={styles.compCardSubtitle}>Prize pool ₹{Number(comp.prize || 0).toLocaleString("en-IN")}</Text>
                    <View style={styles.compCardDetailsNew}>
                      <View style={styles.compDetailItemNew}>
                        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                          <Path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill="#FFD700"/>
                        </Svg>
                        <Text style={styles.compDetailTextNew}>
                          Winner: {comp.winnerName || "Not announced"}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.compCardFooterNew}>
                      <View style={styles.prizeRowNew}>
                        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                          <G>
                            <Path d="M12 14V17M12 14C9.58104 14 7.56329 12.2822 7.10002 10M12 14C14.419 14 16.4367 12.2822 16.9 10M17 5H19.75C19.9823 5 20.0985 5 20.1951 5.01921C20.5918 5.09812 20.9019 5.40822 20.9808 5.80491C21 5.90151 21 6.01767 21 6.25C21 6.94698 21 7.29547 20.9424 7.58527C20.7056 8.77534 19.7753 9.70564 18.5853 9.94236C18.2955 10 17.947 10 17.25 10H17H16.9M7 5H4.25C4.01767 5 3.90151 5 3.80491 5.01921C3.40822 5.09812 3.09812 5.40822 3.01921 5.80491C3 5.90151 3 6.01767 3 6.25C3 6.94698 3 7.29547 3.05764 7.58527C3.29436 8.77534 4.22466 9.70564 5.41473 9.94236C5.70453 10 6.05302 10 6.75 10H7H7.10002M12 17C12.93 17 13.395 17 13.7765 17.1022C14.8117 17.3796 15.6204 18.1883 15.8978 19.2235C16 19.605 16 20.07 16 21H8C8 20.07 8 19.605 8.10222 19.2235C8.37962 18.1883 9.18827 17.3796 10.2235 17.1022C10.605 17 11.07 17 12 17ZM7.10002 10C7.03443 9.67689 7 9.34247 7 9V4.57143C7 4.03831 7 3.77176 7.09903 3.56612C7.19732 3.36201 7.36201 3.19732 7.56612 3.09903C7.77176 3 8.03831 3 8.57143 3H15.4286C15.9617 3 16.2282 3 16.4339 3.09903C16.638 3.19732 16.8027 3.36201 16.901 3.56612C17 3.77176 17 4.03831 17 4.57143V9C17 9.34247 16.9656 9.67689 16.9 10" stroke="#EC9A15" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                          </G>
                        </Svg>
                        <Text style={styles.compPrizeTextNew}>{Number(comp.totalViews || 0).toLocaleString()} views</Text>
                      </View>
                      <TouchableOpacity 
                        style={styles.resultsBtnNew}
                        onPress={(e) => {
                          e.stopPropagation();
                          router.push(`/(main)/competition/past/${comp.id}` as any);
                        }}
                      >
                        <Text style={styles.resultsBtnTextNew}>View Results</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#3C2610" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 50, paddingBottom: 15, backgroundColor: "#3C2610" },
  backButton: { width: 40, height: 40, justifyContent: "center" },
  headerTitle: { fontSize: 20, color: "#fff", fontWeight: "600" },
  listContainer: { flex: 1 },
  listContent: { paddingBottom: 30 },
  competitionsSection: { paddingHorizontal: 16, marginTop: 10, marginBottom: 30 },
  sectionTitle: { fontSize: 20, color: "#fff", marginBottom: 14, fontWeight: "700" },
  pastCompScroll: { gap: 15, paddingHorizontal: 0 },
  compCardNew: { marginRight: 15, width: width * 0.75, borderRadius: 16, shadowColor: "#000", shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.35, shadowRadius: 8 },
  compCardInner: { borderRadius: 16, overflow: "hidden", backgroundColor: "#2A1A0B", borderWidth: 1, borderColor: "rgba(255, 255, 255, 0.22)" },
  compCardImageWrapper: { position: "relative", width: "100%", borderTopLeftRadius: 15, borderTopRightRadius: 15, overflow: "hidden", backgroundColor: "#1E1208" },
  compCardImageNew: { width: "100%", height: 220, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  compCardContentNew: { backgroundColor: "#2A1A0B", padding: 12 },
  completedBadge: { position: "absolute", top: 12, left: 12, backgroundColor: "#4CAF50", paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20 },
  completedBadgeText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  dateBadge: { position: "absolute", top: 12, right: 12, backgroundColor: "rgba(60, 38, 16, 0.85)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  dateBadgeText: { color: "#fff", fontSize: 11, fontWeight: "500" },
  compCardTitleNew: { fontSize: 18, color: "#fff", fontWeight: "700", marginTop: 0, marginBottom: 4 },
  compCardSubtitle: { fontSize: 13, color: "#ccc", marginBottom: 8 },
  compCardDetailsNew: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  compDetailItemNew: { flexDirection: "row", alignItems: "center", gap: 5 },
  compDetailTextNew: { fontSize: 12, color: "#ccc" },
  compCardFooterNew: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 },
  prizeRowNew: { flexDirection: "row", alignItems: "center", gap: 5 },
  compPrizeTextNew: { fontSize: 14, color: "#EC9A15", fontWeight: "600" },
  resultsBtnNew: { backgroundColor: "#EC9A15", paddingHorizontal: 18, paddingVertical: 8, borderRadius: 8 },
  resultsBtnTextNew: { color: "#fff", fontSize: 13, fontWeight: "600" },
});