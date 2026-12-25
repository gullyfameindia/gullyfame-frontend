import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Image } from "expo-image";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { safeBack } from "@/utils/safeBack";
import { safeIdParam } from "@/utils/routeParams";
import { resolveMediaUrl } from "@/utils/mediaUrl";
import { getErrorMessage } from "@/api/client";
import { toastError, toastSuccess } from "@/components/ui/Toast";
import {
  APPEAL_MESSAGE_MAX_LENGTH,
  appealReelRemoval,
  getRemovedReels,
  type RemovalState,
  type RemovedReel,
} from "@/api/services/reelAppealService";

// Same brown + orange palette as the rest of the app.
const C = {
  bg: "#17100A",
  card: "#241A11",
  border: "#2F2318",
  accent: "#EC9A15",
  accentSoft: "rgba(236, 154, 21, 0.15)",
  text: "#F7F1E8",
  muted: "#E3D7C8",
  faint: "#BBAA96",
};

const STATE_LABEL: Record<RemovalState, { label: string; color: string; bg: string }> = {
  removed: { label: "Removed", color: "#F87171", bg: "rgba(248, 113, 113, 0.15)" },
  appealed: { label: "Appeal in review", color: "#FBBF24", bg: "rgba(251, 191, 36, 0.15)" },
  restored: { label: "Restored", color: "#4ADE80", bg: "rgba(74, 222, 128, 0.15)" },
  upheld: { label: "Appeal refused", color: "#F87171", bg: "rgba(248, 113, 113, 0.15)" },
  expired: { label: "Appeal time over", color: C.faint, bg: "rgba(187, 170, 150, 0.15)" },
};

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

const daysLeft = (iso: string | null) => {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
};

export default function RemovedReelsScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ reelId?: string }>();
  const focusReelId = safeIdParam(params.reelId);

  const [items, setItems] = useState<RemovedReel[]>([]);
  const [windowDays, setWindowDays] = useState(14);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");

  const [appealing, setAppealing] = useState<RemovedReel | null>(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const openedFromLink = useRef(false);

  const load = useCallback(async (pull = false) => {
    if (pull) setRefreshing(true);
    else setLoading(true);
    setLoadError("");
    try {
      const page = await getRemovedReels();
      setItems(page.items);
      setWindowDays(page.appealWindowDays);
      // Opened from a "reel removed" notification: go straight to the appeal for that reel (once).
      if (focusReelId && !openedFromLink.current) {
        openedFromLink.current = true;
        const target = page.items.find((i) => i.reelId === focusReelId);
        if (target?.canAppeal) {
          setMessage("");
          setAppealing(target);
        }
      }
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [focusReelId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const closeAppeal = () => {
    if (sending) return;
    setAppealing(null);
    setMessage("");
  };

  const submitAppeal = async () => {
    if (!appealing || sending) return;
    const text = message.trim();
    if (!text) {
      toastError("Please tell us why the reel should be restored.");
      return;
    }
    setSending(true);
    try {
      const updated = await appealReelRemoval(appealing.reelId, text);
      setItems((prev) => prev.map((i) => (i.reelId === updated.reelId ? updated : i)));
      setAppealing(null);
      setMessage("");
      toastSuccess("Appeal sent. We'll let you know when it has been reviewed.");
    } catch (error) {
      toastError(getErrorMessage(error));
      // The state may have changed on the server (window closed, already appealed).
      load(true);
    } finally {
      setSending(false);
    }
  };

  const renderItem = ({ item }: { item: RemovedReel }) => {
    const state = STATE_LABEL[item.state] ?? STATE_LABEL.removed;
    const thumb = resolveMediaUrl(item.thumbnailUrl);
    const left = daysLeft(item.appealDeadline);
    return (
      <View style={[styles.card, item.reelId === focusReelId && styles.cardFocused]}>
        <View style={styles.cardTop}>
          <View style={styles.thumb}>
            {thumb ? (
              <Image source={{ uri: thumb }} style={styles.thumbImage} contentFit="cover" />
            ) : (
              <Ionicons name="film-outline" size={24} color={C.faint} />
            )}
          </View>
          <View style={styles.cardInfo}>
            <View style={[styles.badge, { backgroundColor: state.bg }]}>
              <Text style={[styles.badgeText, { color: state.color }]}>{state.label}</Text>
            </View>
            <Text style={styles.caption} numberOfLines={2}>
              {item.caption || "No caption"}
            </Text>
            {item.removedAt ? <Text style={styles.meta}>Removed on {formatDate(item.removedAt)}</Text> : null}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Reason</Text>
          <Text style={styles.sectionText}>{item.reason || "It broke our community guidelines."}</Text>
        </View>

        {item.appeal ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Your appeal · {formatDate(item.appeal.at)}</Text>
            <Text style={styles.sectionText}>{item.appeal.message}</Text>
          </View>
        ) : null}

        {item.state === "appealed" ? (
          <Text style={styles.note}>Our team is reviewing your appeal. We'll notify you of the decision.</Text>
        ) : null}

        {item.state === "upheld" ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Decision{item.decision ? ` · ${formatDate(item.decision.at)}` : ""}</Text>
            <Text style={styles.sectionText}>
              {item.decision?.note || "We reviewed your appeal and the reel stays removed."}
            </Text>
          </View>
        ) : null}

        {item.state === "expired" ? (
          <Text style={styles.note}>The time to appeal this removal has passed.</Text>
        ) : null}

        {item.canAppeal ? (
          <>
            <Text style={styles.note}>
              {left > 0 ? `You can appeal for ${left} more day${left === 1 ? "" : "s"}.` : "You can appeal today."}
            </Text>
            <TouchableOpacity
              style={styles.appealButton}
              onPress={() => {
                setMessage("");
                setAppealing(item);
              }}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Appeal this removal"
            >
              <Ionicons name="chatbox-ellipses-outline" size={18} color="#17100A" />
              <Text style={styles.appealButtonText}>Appeal</Text>
            </TouchableOpacity>
          </>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => safeBack("/(main)/home")}
          style={styles.headerSide}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={28} color={C.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Removed Reels</Text>
        <View style={styles.headerSide} />
      </View>

      <Text style={styles.subtitle}>
        Reels our team removed. If you think we made a mistake, you can appeal once within {windowDays} days.
      </Text>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={C.accent} />
        </View>
      ) : loadError ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>{loadError}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => load()} accessibilityRole="button">
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.reelId}
          renderItem={renderItem}
          contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 30 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={C.accent} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Ionicons name="checkmark-done-outline" size={28} color={C.accent} />
              </View>
              <Text style={styles.emptyTitle}>No removed reels</Text>
              <Text style={styles.emptyText}>If our team ever removes one of your reels, it will appear here.</Text>
            </View>
          }
        />
      )}

      <Modal visible={appealing !== null} transparent animationType="slide" onRequestClose={closeAppeal}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <Pressable style={styles.backdrop} onPress={closeAppeal} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Appeal removal</Text>
            <Text style={styles.sheetText}>
              Tell us why this reel should be restored. You can appeal only once, so include everything that matters.
            </Text>
            {appealing?.reason ? <Text style={styles.sheetReason}>Reason given: {appealing.reason}</Text> : null}
            <TextInput
              style={styles.input}
              placeholder="Why should this reel be restored?"
              placeholderTextColor="#95836F"
              value={message}
              onChangeText={(t) => setMessage(t.slice(0, APPEAL_MESSAGE_MAX_LENGTH))}
              multiline
              maxLength={APPEAL_MESSAGE_MAX_LENGTH}
              editable={!sending}
              autoFocus
            />
            <Text style={styles.counter}>
              {message.length}/{APPEAL_MESSAGE_MAX_LENGTH}
            </Text>
            <TouchableOpacity
              style={[styles.appealButton, (!message.trim() || sending) && styles.disabled]}
              onPress={submitAppeal}
              disabled={!message.trim() || sending}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Send appeal"
            >
              {sending ? <ActivityIndicator color="#17100A" /> : <Text style={styles.appealButtonText}>Send appeal</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flex: 1,
    backgroundColor: C.bg,
    paddingTop: Platform.OS === "android" ? 20 : 0,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingTop: Platform.OS === "ios" ? 60 : 12,
    paddingBottom: 8,
  },
  headerSide: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
  headerTitle: { color: C.text, fontSize: 20, fontFamily: "Inter_700Bold" },
  subtitle: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    fontFamily: "Inter_400Regular",
    marginBottom: 18,
    paddingHorizontal: 28,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  listContent: { paddingHorizontal: 16, flexGrow: 1 },
  card: {
    backgroundColor: C.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14,
    marginBottom: 12,
  },
  cardFocused: { borderColor: C.accent },
  cardTop: { flexDirection: "row", gap: 12 },
  thumb: {
    width: 64,
    height: 96,
    borderRadius: 10,
    backgroundColor: "#2F2318",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  thumbImage: { width: "100%", height: "100%" },
  cardInfo: { flex: 1, gap: 6 },
  badge: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  caption: { color: C.text, fontSize: 14, fontFamily: "Inter_500Medium" },
  meta: { color: C.faint, fontSize: 12, fontFamily: "Inter_400Regular" },
  section: { marginTop: 12 },
  sectionLabel: { color: C.faint, fontSize: 12, fontFamily: "Inter_600SemiBold", marginBottom: 3 },
  sectionText: { color: C.muted, fontSize: 14, lineHeight: 20, fontFamily: "Inter_400Regular" },
  note: { color: C.muted, fontSize: 13, lineHeight: 18, marginTop: 12, fontFamily: "Inter_400Regular" },
  appealButton: {
    marginTop: 12,
    height: 46,
    borderRadius: 999,
    backgroundColor: C.accent,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  appealButtonText: { color: "#17100A", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  disabled: { opacity: 0.5 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32, paddingBottom: 80 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: { color: C.text, fontSize: 17, fontFamily: "Inter_600SemiBold", marginBottom: 6 },
  emptyText: { color: C.muted, fontSize: 14, lineHeight: 20, textAlign: "center", fontFamily: "Inter_400Regular" },
  retryButton: {
    marginTop: 14,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: C.accentSoft,
  },
  retryText: { color: C.accent, fontFamily: "Inter_600SemiBold" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)" },
  sheet: {
    backgroundColor: C.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#3D2E1F",
    marginBottom: 14,
  },
  sheetTitle: { color: C.text, fontSize: 18, fontFamily: "Inter_600SemiBold", marginBottom: 6 },
  sheetText: { color: C.muted, fontSize: 14, lineHeight: 20, fontFamily: "Inter_400Regular" },
  sheetReason: { color: C.faint, fontSize: 13, marginTop: 8, fontFamily: "Inter_400Regular" },
  input: {
    marginTop: 14,
    minHeight: 120,
    maxHeight: 200,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "#241A11",
    color: C.text,
    padding: 12,
    fontSize: 14,
    textAlignVertical: "top",
    fontFamily: "Inter_400Regular",
  },
  counter: { color: C.faint, fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "right", marginTop: 4 },
});
