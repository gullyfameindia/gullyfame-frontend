import { useMemo, useState } from "react";
import { safeDecode } from "@/utils/routeParams";
import KeyboardAvoidingScreen from "@/components/KeyboardAvoidingScreen";
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Switch,
  Alert,
  Platform,
  Dimensions,
  StatusBar,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { safeBack } from "@/utils/safeBack";
import Svg, { Path } from "react-native-svg";

const { width } = Dimensions.get("window");

const categoryOptions = [
  "Hip-Hop",
  "Freestyle",
  "Classical",
  "Bollywood",
  "Street",
  "Folk",
  "Jazz",
  "Contemporary",
];

export default function PostDetailsScreen() {
  const params = useLocalSearchParams();

  const imageUri = params.imageUri ? safeDecode(String(params.imageUri)) : undefined;
  const competitionId = params.competitionId ? String(params.competitionId) : "";
  const competitionNameParam = params.competitionName ? String(params.competitionName) : "";
  const entryFeeParam = params.entryFee ? String(params.entryFee) : "";

  const competitionName = competitionNameParam ? safeDecode(competitionNameParam) : "Gully Fame Competition";
  const entryFee = entryFeeParam ? safeDecode(entryFeeParam) : "Free Entry";

  const [caption, setCaption] = useState(
    params.caption ? safeDecode(String(params.caption)) : ""
  );
  const [selectedCategory, setSelectedCategory] = useState<string>(
    params.category ? safeDecode(String(params.category)) : categoryOptions[0]
  );
  const [makePublic, setMakePublic] = useState(true);
  const [allowMentions, setAllowMentions] = useState(true);
  const [enableTips, setEnableTips] = useState(true);
  const [guidelinesAccepted, setGuidelinesAccepted] = useState(false);

  const truncatedCompetitionName = useMemo(() => {
    if (competitionName.length > 28) {
      return `${competitionName.slice(0, 28)}…`;
    }
    return competitionName;
  }, [competitionName]);

  const handleSubmit = () => {
    if (!guidelinesAccepted) {
      Alert.alert("Action required", "Please agree to the GFI Community Guidelines before submitting.");
      return;
    }

    const encodedCaption = encodeURIComponent(caption);
    const encodedCategory = encodeURIComponent(selectedCategory);
    const encodedCompetitionName = encodeURIComponent(competitionName);
    const encodedEntryFee = encodeURIComponent(entryFee);

    router.push(
      `/(main)/competition/verify?competitionId=${competitionId}&competitionName=${encodedCompetitionName}&entryFee=${encodedEntryFee}&imageUri=${
        params.imageUri ?? ""
      }&caption=${encodedCaption}&category=${encodedCategory}&makePublic=${makePublic}&allowMentions=${allowMentions}&enableTips=${enableTips}` as any
    );
  };

  const renderCategoryChip = (category: string) => {
    const isActive = selectedCategory === category;
    return (
      <TouchableOpacity
        key={category}
        style={[styles.categoryChip, isActive && styles.categoryChipActive]}
        onPress={() => setSelectedCategory(category)}
        activeOpacity={0.85}
      >
        <Text style={[styles.categoryChipText, isActive && styles.categoryChipTextActive]}>{category}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <KeyboardAvoidingScreen style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#17100A" />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" hitSlop={10} onPress={() => safeBack("/(main)/home")} style={styles.headerBackButton}>
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
              <Path d="M19 12H5M12 19l-7-7 7-7" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>New Post Details</Text>
          <TouchableOpacity style={styles.headerSpacer} activeOpacity={0.9} onPress={handleSubmit}>
            <Text style={styles.headerActionText}>Submit Post</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.mediaCard}>
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.mediaPreview} />
          ) : (
            <View style={styles.emptyMedia}>
              <Text style={styles.emptyMediaText}>No preview available</Text>
            </View>
          )}
          <View style={styles.captionContainer}>
            <Text style={styles.captionLabel}>Add a Caption</Text>
            <TextInput
              style={styles.captionInput}
              placeholder="Write something about your amazing dance..."
              placeholderTextColor="#BBAA96"
              multiline
              value={caption}
              onChangeText={setCaption}
              maxLength={300}
            />
            <Text style={styles.captionHelper}>#StreetMoves #GFCompetition</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Categories</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoriesRow}
          >
            {categoryOptions.map(renderCategoryChip)}
          </ScrollView>
        </View>

        <View style={styles.section}>
          <View style={styles.toggleRow}>
            <View>
              <Text style={styles.toggleTitle}>Make Post Public</Text>
              <Text style={styles.toggleSubtitle}>Visible to all users on timelines</Text>
            </View>
            <Switch value={makePublic} onValueChange={setMakePublic} trackColor={{ true: "#EC9A15" }} />
          </View>

          <View style={styles.toggleRow}>
            <View>
              <Text style={styles.toggleTitle}>Tag Dancers</Text>
              <Text style={styles.toggleSubtitle}>@Mention your friends or crew members</Text>
            </View>
            <Switch value={allowMentions} onValueChange={setAllowMentions} trackColor={{ true: "#EC9A15" }} />
          </View>

          <View style={styles.toggleRow}>
            <View>
              <Text style={styles.toggleTitle}>Enable Tips for this Post</Text>
              <Text style={styles.toggleSubtitle}>Allow fans to send you love instantly</Text>
            </View>
            <Switch value={enableTips} onValueChange={setEnableTips} trackColor={{ true: "#EC9A15" }} />
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.linkHeader}>
            <Text style={styles.sectionTitle}>Link to Competition</Text>
            <TouchableOpacity style={styles.changeButton} activeOpacity={0.7}>
              <Text style={styles.changeButtonText}>Change</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={styles.linkCard} activeOpacity={0.8}>
            <View style={styles.linkCardImageWrapper}>
              {imageUri ? (
                <Image source={{ uri: imageUri }} style={styles.linkCardImage} />
              ) : (
                <View style={styles.linkCardPlaceholder}>
                  <Text style={styles.linkCardPlaceholderText}>GFI</Text>
                </View>
              )}
            </View>
            <View style={styles.linkCardContent}>
              <Text style={styles.linkCardTitle}>{truncatedCompetitionName}</Text>
              <Text style={styles.linkCardSubtitle}>Entry Fee: {entryFee}</Text>
            </View>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
              <Path d="M9 18l6-6-6-6" stroke="#EC9A15" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </TouchableOpacity>
        </View>

        <View style={styles.guidelinesRow}>
          <TouchableOpacity accessibilityRole="checkbox" accessibilityLabel="I accept the guidelines" accessibilityState={{ checked: guidelinesAccepted }}
            style={[styles.checkbox, guidelinesAccepted && styles.checkboxChecked]}
            onPress={() => setGuidelinesAccepted((prev) => !prev)}
            activeOpacity={0.7}
          >
            {guidelinesAccepted && (
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                <Path d="M20 6L9 17l-5-5" stroke="#0B0B0B" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            )}
          </TouchableOpacity>
          <Text style={styles.guidelinesText}>I agree to GFI Community Guidelines</Text>
        </View>

        <TouchableOpacity style={styles.submitButton} activeOpacity={0.85} onPress={handleSubmit}>
          <LinearGradient
            colors={['#EC9A15', '#EC9A15']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.submitGradient}
          >
            <Text style={styles.submitButtonText}>Continue to Identity Verification</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#17100A",
    paddingTop: Platform.OS === "android" ? 20 : 0,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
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
    fontSize: 18, fontFamily: "Inter_700Bold",
  },
  headerSpacer: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "rgba(236, 154, 21,0.2)",
    borderRadius: 16,
  },
  headerActionText: {
    color: "#EC9A15",
    fontSize: 13, fontFamily: "Inter_400Regular",
  },
  mediaCard: {
    marginHorizontal: 20,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#241A11",
    borderWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.06)",
  },
  mediaPreview: {
    width: "100%",
    height: width * 0.55,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  emptyMedia: {
    width: "100%",
    height: width * 0.55,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2F2318",
  },
  emptyMediaText: {
    color: "#BBAA96",
    fontSize: 14, fontFamily: "Inter_400Regular",
  },
  captionContainer: {
    padding: 16,
    backgroundColor: "#241A11",
  },
  captionLabel: {
    color: "#F7F1E8",
    fontSize: 14, fontFamily: "Inter_400Regular",
    marginBottom: 8,
  },
  captionInput: {
    backgroundColor: "#2F2318",
    borderRadius: 12,
    padding: 12,
    color: "#F7F1E8",
    minHeight: 80,
    borderWidth: 1,
    borderColor: "#2F2318",
    textAlignVertical: "top",
  },
  captionHelper: {
    color: "#EC9A15",
    marginTop: 8,
  },
  section: {
    paddingHorizontal: 20,
    marginTop: 24,
  },
  sectionTitle: {
    color: "#F7F1E8",
    fontSize: 16, fontFamily: "Inter_700Bold",
    marginBottom: 12,
  },
  categoriesRow: {
    flexDirection: "row",
    gap: 10,
  },
  categoryChip: {
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#241A11",
    borderWidth: 1,
    borderColor: "#2F2318",
  },
  categoryChipActive: {
    borderColor: "#EC9A15",
    backgroundColor: "rgba(236, 154, 21,0.18)",
  },
  categoryChipText: {
    color: "#E3D7C8",
    fontSize: 13, fontFamily: "Inter_400Regular",
  },
  categoryChipTextActive: {
    color: "#EC9A15",
  },
  toggleRow: {
    backgroundColor: "#241A11",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.06)",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  toggleTitle: {
    color: "#F7F1E8",
    fontSize: 14, fontFamily: "Inter_600SemiBold",
  },
  toggleSubtitle: {
    color: "#BBAA96",
    fontSize: 12, fontFamily: "Inter_400Regular",
    marginTop: 4,
    maxWidth: width * 0.55,
  },
  linkHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  changeButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(236, 154, 21,0.15)",
  },
  changeButtonText: {
    color: "#EC9A15",
    fontSize: 12, fontFamily: "Inter_600SemiBold",
  },
  linkCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#241A11",
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.06)",
  },
  linkCardImageWrapper: {
    width: 56,
    height: 56,
    borderRadius: 12,
    overflow: "hidden",
    marginRight: 12,
    backgroundColor: "#2F2318",
    alignItems: "center",
    justifyContent: "center",
  },
  linkCardImage: {
    width: "100%",
    height: "100%",
    borderRadius: 12,
  },
  linkCardPlaceholder: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#241A11",
  },
  linkCardPlaceholderText: {
    color: "#EC9A15",
    fontSize: 16, fontFamily: "Inter_400Regular",
  },
  linkCardContent: {
    flex: 1,
  },
  linkCardTitle: {
    color: "#F7F1E8",
    fontSize: 14, fontFamily: "Inter_600SemiBold",
  },
  linkCardSubtitle: {
    color: "#BBAA96",
    fontSize: 12, fontFamily: "Inter_400Regular",
    marginTop: 4,
  },
  guidelinesRow: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 20,
    marginTop: 24,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#EC9A15",
    marginRight: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  checkboxChecked: {
    backgroundColor: "#EC9A15",
  },
  guidelinesText: {
    color: "#F7F1E8",
    fontSize: 13, fontFamily: "Inter_400Regular",
    flex: 1,
    flexWrap: "wrap",
  },
  submitButton: {
    marginHorizontal: 20,
    marginTop: 28,
    borderRadius: 999,
    overflow: "hidden",
  },
  submitGradient: {
    paddingVertical: 16,
    alignItems: "center",
  },
  submitButtonText: {
    color: "#17100A",
    fontSize: 15, fontFamily: "Inter_600SemiBold",
  },
});

