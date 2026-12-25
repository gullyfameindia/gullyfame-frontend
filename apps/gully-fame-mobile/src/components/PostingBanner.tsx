import React, { useEffect, useState } from "react";
import { Alert, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { POSTING_STAGES, clearToast } from "@/store/slices/postingSlice";
import { cancelPosting, retryPosting } from "@/services/postingService";
import { useSharingOpen } from "@/utils/webPostFlow";

const ACCENT = "#EC9A15";
const RED = "#D93025";
const GREEN = "#1E9E57";

/**
 * Persistent posting status, mounted once in the root layout (above every screen):
 * "Posting... 45%" while running, "Upload failed - Retry / Cancel" on failure,
 * a tick and "Posted" on success. Tap it for the stage list. Also shows short toasts.
 */
const PostingBanner: React.FC = () => {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const posting = useAppSelector((state) => state.posting);
  const [details, setDetails] = useState(false);
  const sharingOpen = useSharingOpen();

  // A toast disappears by itself.
  useEffect(() => {
    if (!posting.toast) return;
    const id = setTimeout(() => dispatch(clearToast()), 3500);
    return () => clearTimeout(id);
  }, [posting.toast, dispatch]);

  const { phase, progress, stage, stages, error, toast, note } = posting;
  const stageLabel = POSTING_STAGES.find((s) => s.id === stage)?.label ?? "";
  const show = phase !== "idle" && !sharingOpen;
  const isDraft = posting.mode === "draft";
  // Once publishing starts the server may already have the reel, so it can't be taken back.
  const canCancel = phase === "running" && stage !== "publishing" && stage !== "done";

  const confirmCancel = () =>
    Alert.alert(
      isDraft ? "Stop saving the draft?" : "Cancel upload?",
      isDraft ? "The draft won't be saved." : "Your reel won't be posted.",
      [
        { text: isDraft ? "Keep saving" : "Keep uploading", style: "cancel" },
        {
          text: isDraft ? "Stop" : "Cancel upload",
          style: "destructive",
          onPress: () => {
            setDetails(false);
            void cancelPosting();
          },
        },
      ]
    );

  return (
    <>
      {show && (
        <View style={[styles.wrap, { top: insets.top + 6 }]} pointerEvents="box-none">
          <Pressable
            style={[styles.banner, phase === "failed" && styles.failed, phase === "done" && styles.done]}
            onPress={() => setDetails(true)}
            accessibilityLabel="Posting status"
          >
            {phase === "running" && (
              <>
                <View style={styles.row}>
                  <Text style={styles.title}>{`${isDraft ? "Saving draft" : "Posting"}… ${progress}%`}</Text>
                  <Text style={[styles.sub, styles.flex]} numberOfLines={1}>{stageLabel}</Text>
                  {canCancel && (
                    <TouchableOpacity
                      style={styles.cancelIcon}
                      onPress={confirmCancel}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={isDraft ? "Stop saving draft" : "Cancel upload"}
                    >
                      <Ionicons name="close" size={16} color="#fff" />
                    </TouchableOpacity>
                  )}
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${progress}%` }]} />
                </View>
                {!!note && (
                  <Text style={styles.note} numberOfLines={2}>
                    {note}
                  </Text>
                )}
              </>
            )}
            {phase === "failed" && (
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Text style={styles.title} numberOfLines={1}>
                    {isDraft ? "Draft not saved" : "Not posted yet"}
                  </Text>
                  {!!error && (
                    <Text style={styles.reason} numberOfLines={5}>
                      {error}
                    </Text>
                  )}
                </View>
                <TouchableOpacity onPress={() => retryPosting()} hitSlop={8} accessibilityLabel="Retry upload">
                  <Text style={styles.action}>Retry</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => void cancelPosting()} hitSlop={8} accessibilityLabel="Cancel upload">
                  <Text style={styles.actionDim}>Cancel</Text>
                </TouchableOpacity>
              </View>
            )}
            {phase === "done" && (
              <View style={styles.row}>
                <Ionicons name="checkmark-circle" size={20} color="#fff" />
                <Text style={styles.title}>{posting.mode === "draft" ? "Draft saved" : "Posted"}</Text>
              </View>
            )}
          </Pressable>
        </View>
      )}

      {toast && !show && (
        <View style={[styles.wrap, { top: insets.top + 6 }]} pointerEvents="none">
          <View style={[styles.banner, toast.kind === "error" && styles.failed]}>
            <Text style={styles.title}>{toast.message}</Text>
          </View>
        </View>
      )}

      <Modal visible={details} transparent animationType="fade" onRequestClose={() => setDetails(false)}>
        <Pressable style={styles.backdrop} onPress={() => setDetails(false)}>
          <View style={[styles.sheet, { marginTop: insets.top + 60 }]}>
            <Text style={styles.sheetTitle}>{phase === "failed" ? (isDraft ? "Draft not saved" : "Not posted yet") : phase === "done" ? (posting.mode === "draft" ? "Draft saved" : "Posted") : posting.mode === "draft" ? "Saving draft" : "Posting"}</Text>
            {stages.map((id) => {
              const index = stages.indexOf(id);
              const currentIndex = stages.indexOf(stage);
              const finished = phase === "done" || index < currentIndex;
              const active = id === stage && phase !== "done";
              const label = POSTING_STAGES.find((s) => s.id === id)?.label ?? id;
              return (
                <View key={id} style={styles.stageRow}>
                  <Ionicons
                    name={finished ? "checkmark-circle" : active ? (phase === "failed" ? "alert-circle" : "ellipse") : "ellipse-outline"}
                    size={18}
                    color={finished ? GREEN : active ? (phase === "failed" ? RED : ACCENT) : "#95836F"}
                  />
                  <Text style={[styles.stageText, active && styles.stageActive]}>{label}</Text>
                  {active && phase === "running" && <Text style={styles.stagePct}>{progress}%</Text>}
                </View>
              );
            })}
            {phase === "failed" && error ? <Text style={styles.error}>{error}</Text> : null}
            {canCancel && (
              <TouchableOpacity style={[styles.cancelBtn, styles.cancelWide]} onPress={confirmCancel} accessibilityRole="button">
                <Text style={styles.cancelText}>{isDraft ? "Stop saving" : "Cancel upload"}</Text>
              </TouchableOpacity>
            )}
            {phase === "failed" && (
              <View style={styles.sheetActions}>
                <TouchableOpacity style={styles.retryBtn} onPress={() => { retryPosting(); setDetails(false); }}>
                  <Text style={styles.retryText}>Retry</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => { void cancelPosting(); setDetails(false); }}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </Pressable>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  note: { color: "rgba(255,255,255,0.85)", fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 6 },
  reason: { color: "rgba(255,255,255,0.9)", fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  wrap: { position: "absolute", left: 12, right: 12, zIndex: 9999, elevation: 9999 },
  banner: { backgroundColor: "#241A11", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  failed: { backgroundColor: RED },
  done: { backgroundColor: GREEN },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  flex: { flex: 1 },
  title: { color: "#F7F1E8", fontSize: 14, fontFamily: "Inter_700Bold", flexShrink: 1 },
  sub: { color: "rgba(255,255,255,0.7)", fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "right" },
  cancelIcon: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255, 228, 190, 0.15)" },
  cancelWide: { flex: 0, marginTop: 14 },
  track: { height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.2)", marginTop: 8, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: ACCENT },
  action: { color: "#F7F1E8", fontSize: 14, fontFamily: "Inter_700Bold", textDecorationLine: "underline" },
  actionDim: { color: "rgba(255,255,255,0.85)", fontSize: 14, fontFamily: "Inter_600SemiBold", },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", paddingHorizontal: 12 },
  sheet: { backgroundColor: "#1C140D", borderRadius: 14, padding: 18 },
  sheetTitle: { color: "#F7F1E8", fontSize: 16, fontFamily: "Inter_700Bold", marginBottom: 12 },
  stageRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  stageText: { color: "#BBAA96", fontSize: 14 , fontFamily: "Inter_400Regular"},
  stageActive: { color: "#F7F1E8", fontWeight: "700" },
  stagePct: { color: ACCENT, marginLeft: "auto", fontWeight: "700" },
  error: { color: "#ff8a80", fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 10 },
  sheetActions: { flexDirection: "row", gap: 10, marginTop: 14 },
  retryBtn: { flex: 1, backgroundColor: ACCENT, borderRadius: 999, paddingVertical: 11, alignItems: "center" },
  retryText: { color: "#17100A", fontWeight: "800" },
  cancelBtn: { flex: 1, backgroundColor: "#3A2B1D", borderRadius: 999, paddingVertical: 11, alignItems: "center" },
  cancelText: { color: "#F7F1E8", fontWeight: "700" },
});

export default PostingBanner;
