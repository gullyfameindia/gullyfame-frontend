import { useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, ActivityIndicator } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { autoCaption } from "@/api/services/captionsService";
import { askCaptionConsent } from "@/utils/captionConsent";
import PanelSheet, { panel } from "./PanelSheet";
import { EDITOR_ACCENT } from "./editorTheme";
import { useEditorConfig } from "@/hooks/useEditorConfig";
import {
  CAPTION_BOX,
  DEFAULT_CAPTION_STYLE,
  NO_BOX,
  linesFromTranscript,
  nextCaptionSlot,
  nudgeCaption,
  type CaptionStyle,
} from "./captionHelpers";

export interface Caption {
  id: string;
  text: string;
  startTime: number;
  endTime: number;
  fontSize: number;
  fontFamily: string;
  color: string;
  backgroundColor: string;
  position: "top" | "center" | "bottom";
  animation: "none" | "fade" | "slide" | "typewriter";
}

interface CaptionsToolPanelProps {
  onClose: () => void;
  onCaptionsGenerated: (captions: Caption[]) => void;
  videoUri: string;
  videoDuration: number;
  /** Captions already in the project, so reopening the panel shows them. */
  initialCaptions?: Caption[];
}

const SIZES = [
  { label: "S", value: 16 },
  { label: "M", value: 20 },
  { label: "L", value: 24 },
  { label: "XL", value: 28 },
];
const POSITIONS = [
  { id: "top", label: "Top" },
  { id: "center", label: "Middle" },
  { id: "bottom", label: "Bottom" },
] as const;

const styleOf = (c: Caption): CaptionStyle => ({
  fontSize: c.fontSize,
  fontFamily: c.fontFamily,
  color: c.color,
  backgroundColor: c.backgroundColor,
  position: c.position,
  animation: c.animation,
});

export default function CaptionsToolPanel({
  onClose,
  onCaptionsGenerated,
  videoUri,
  videoDuration,
  initialCaptions,
}: CaptionsToolPanelProps) {
  // Caption colours come from the admin panel (App Content > Video Editor).
  const colors = useEditorConfig().captions.colors;
  const [captions, setCaptions] = useState<Caption[]>(initialCaptions ?? []);
  // One look for every line; reopening the panel starts from the saved captions' look.
  const [style, setStyle] = useState<CaptionStyle>(() => (initialCaptions?.[0] ? styleOf(initialCaptions[0]) : DEFAULT_CAPTION_STYLE));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [dirty, setDirty] = useState(false);

  const change = (next: Caption[]) => {
    setCaptions(next);
    setDirty(true);
  };
  const updateStyle = (patch: Partial<CaptionStyle>) => {
    const next = { ...style, ...patch };
    setStyle(next);
    change(captions.map((c) => ({ ...c, ...next })));
  };

  const generate = async () => {
    if (!videoUri) {
      setMessage({ text: "Add a video clip first.", error: true });
      return;
    }
    setMessage(null);
    // The video goes to OpenAI for this, so nothing is sent until the person allows it.
    if (!(await askCaptionConsent())) return;
    setGenerating(true);
    try {
      const result = await autoCaption("", videoUri);
      if (!result.success || !result.data) {
        setMessage({ text: result.message || "Couldn't make captions. Please try again.", error: true });
        return;
      }
      const lines = linesFromTranscript(result.data, videoDuration, Date.now());
      if (lines.length === 0) {
        setMessage({ text: "We couldn't hear any speech. You can type captions instead.", error: true });
        return;
      }
      change(lines.map((l) => ({ ...l, ...style })));
      setSelectedId(null);
      setMessage({ text: `${lines.length} line${lines.length === 1 ? "" : "s"} added. Tap a line to fix the words or timing.` });
    } catch {
      setMessage({ text: "Couldn't reach the server. Check your internet and try again.", error: true });
    } finally {
      setGenerating(false);
    }
  };

  const addTyped = () => {
    const caption: Caption = { id: `caption-${Date.now()}`, text: "", ...nextCaptionSlot(captions, videoDuration), ...style };
    change([...captions, caption]);
    setSelectedId(caption.id);
    setMessage(null);
  };

  const update = (id: string, fn: (c: Caption) => Caption) => change(captions.map((c) => (c.id === id ? fn(c) : c)));
  const remove = (id: string) => {
    change(captions.filter((c) => c.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const save = () => {
    onCaptionsGenerated(captions.filter((c) => c.text.trim()).map((c) => ({ ...c, text: c.text.trim() })));
    onClose();
  };
  const close = () => {
    if (!dirty) return onClose();
    Alert.alert("Save your captions?", "You changed the captions.", [
      { text: "Discard", style: "destructive", onPress: onClose },
      { text: "Save", onPress: save },
    ]);
  };

  const hasLines = captions.length > 0;

  return (
    <PanelSheet
      title="Captions"
      subtitle={hasLines ? `${captions.length} line${captions.length === 1 ? "" : "s"}. Tap one to edit.` : "Turn speech into text, or type your own."}
      onClose={close}
      height="72%"
      headerAction={dirty ? { label: "Save", onPress: save } : undefined}
      padded={false}
    >
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!hasLines && (
          <View style={styles.empty}>
            <MaterialCommunityIcons name="closed-caption-outline" size={44} color="#95836F" />
            <Text style={styles.emptyText}>No captions yet</Text>
          </View>
        )}

        <View style={styles.actions}>
          <TouchableOpacity
            style={[panel.primaryButton, styles.flex, generating && panel.disabled]}
            onPress={generate}
            disabled={generating}
            accessibilityRole="button"
          >
            {generating ? <ActivityIndicator size="small" color="#000" /> : <Ionicons name="sparkles" size={18} color="#000" />}
            <Text style={panel.primaryButtonText}>{generating ? "Listening…" : hasLines ? "Redo from speech" : "From speech"}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[panel.secondaryButton, styles.flex]} onPress={addTyped} accessibilityRole="button">
            <Ionicons name="add" size={18} color="#fff" />
            <Text style={panel.secondaryButtonText}>Type a line</Text>
          </TouchableOpacity>
        </View>
        {message && <Text style={[message.error ? panel.errorText : panel.hint, styles.message]}>{message.text}</Text>}

        {captions.map((c) => {
          const open = c.id === selectedId;
          return (
            <View key={c.id} style={[panel.card, styles.line, open && styles.lineOpen]}>
              <TouchableOpacity
                style={styles.lineHeader}
                onPress={() => setSelectedId(open ? null : c.id)}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
              >
                <Text style={styles.time}>
                  {c.startTime.toFixed(1)}s – {c.endTime.toFixed(1)}s
                </Text>
                {!open && (
                  <Text style={[styles.lineText, !c.text.trim() && styles.placeholder]} numberOfLines={1}>
                    {c.text.trim() || "Empty line"}
                  </Text>
                )}
                {open && <View style={styles.flex} />}
                <TouchableOpacity onPress={() => remove(c.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Delete line">
                  <Ionicons name="trash-outline" size={18} color="#FF6B6B" />
                </TouchableOpacity>
              </TouchableOpacity>
              {open && (
                <>
                  <TextInput
                    style={styles.input}
                    value={c.text}
                    onChangeText={(text) => update(c.id, (x) => ({ ...x, text }))}
                    placeholder="What's said here"
                    placeholderTextColor="#95836F"
                    multiline
                    autoFocus={!c.text}
                  />
                  <View style={styles.timing}>
                    {(["startTime", "endTime"] as const).map((field) => (
                      <View key={field} style={styles.stepper}>
                        <Text style={styles.stepLabel}>{field === "startTime" ? "Start" : "End"}</Text>
                        <TouchableOpacity
                          style={styles.stepButton}
                          onPress={() => update(c.id, (x) => nudgeCaption(x, field, -0.1, videoDuration))}
                          accessibilityRole="button"
                          accessibilityLabel={`${field === "startTime" ? "Start" : "End"} earlier`}
                        >
                          <Ionicons name="remove" size={16} color="#fff" />
                        </TouchableOpacity>
                        <Text style={styles.stepValue}>{c[field].toFixed(1)}s</Text>
                        <TouchableOpacity
                          style={styles.stepButton}
                          onPress={() => update(c.id, (x) => nudgeCaption(x, field, 0.1, videoDuration))}
                          accessibilityRole="button"
                          accessibilityLabel={`${field === "startTime" ? "Start" : "End"} later`}
                        >
                          <Ionicons name="add" size={16} color="#fff" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </View>
          );
        })}

        {hasLines && (
          <>
            <Text style={[panel.sectionLabel, styles.section]}>Look (all lines)</Text>
            <View style={styles.row}>
              {SIZES.map((sz) => {
                const on = sz.value === style.fontSize;
                return (
                  <TouchableOpacity
                    key={sz.value}
                    style={[panel.chip, styles.sizeChip, on && panel.chipOn]}
                    onPress={() => updateStyle({ fontSize: sz.value })}
                    accessibilityRole="button"
                    accessibilityLabel={`Text size ${sz.label}`}
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[panel.chipText, on && panel.chipTextOn]}>{sz.label}</Text>
                  </TouchableOpacity>
                );
              })}
              <View style={styles.flex} />
              {[
                { label: "Box", value: CAPTION_BOX },
                { label: "None", value: NO_BOX },
              ].map((b) => {
                const on = (style.backgroundColor === NO_BOX) === (b.value === NO_BOX);
                return (
                  <TouchableOpacity
                    key={b.label}
                    style={[panel.chip, on && panel.chipOn]}
                    onPress={() => updateStyle({ backgroundColor: b.value })}
                    accessibilityRole="button"
                    accessibilityLabel={`Background ${b.label}`}
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[panel.chipText, on && panel.chipTextOn]}>{b.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {colors.length > 0 && (
            <View style={[styles.row, styles.rowGap]}>
              {colors.map((col) => {
                const on = col === style.color;
                return (
                  <TouchableOpacity
                    key={col}
                    style={[styles.swatch, { backgroundColor: col }, on && styles.swatchOn]}
                    onPress={() => updateStyle({ color: col })}
                    accessibilityRole="button"
                    accessibilityLabel={`Text colour ${col}`}
                    accessibilityState={{ selected: on }}
                  />
                );
              })}
            </View>
            )}
            <View style={[styles.row, styles.rowGap]}>
              {POSITIONS.map((pos) => {
                const on = pos.id === style.position;
                return (
                  <TouchableOpacity
                    key={pos.id}
                    style={[panel.chip, styles.flex, on && panel.chipOn]}
                    onPress={() => updateStyle({ position: pos.id })}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[panel.chipText, on && panel.chipTextOn]}>{pos.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
    </PanelSheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  empty: { alignItems: "center", gap: 6, paddingVertical: 18 },
  emptyText: { color: "#BBAA96", fontSize: 14, fontFamily: "Inter_500Medium" },
  actions: { flexDirection: "row", gap: 10 },
  flex: { flex: 1 },
  message: { marginTop: 0 },
  line: { paddingVertical: 10 },
  lineOpen: { borderColor: "rgba(236,154,21,0.45)" },
  lineHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  time: { color: EDITOR_ACCENT, fontSize: 12, fontFamily: "Inter_600SemiBold", fontVariant: ["tabular-nums"] },
  lineText: { flex: 1, color: "#fff", fontSize: 14, fontFamily: "Inter_500Medium" },
  placeholder: { color: "#95836F", fontStyle: "italic" },
  input: {
    marginTop: 10,
    minHeight: 44,
    color: "#fff",
    fontSize: 15,
    fontFamily: "Inter_500Medium",
    backgroundColor: "#241A11",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#3D2E1F",
    paddingHorizontal: 12,
    paddingVertical: 10,
    textAlignVertical: "top",
  },
  timing: { flexDirection: "row", gap: 10, marginTop: 10 },
  stepper: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  stepLabel: { color: "#BBAA96", fontSize: 12, fontFamily: "Inter_500Medium", width: 34 },
  stepButton: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: "#2F2318" },
  stepValue: { flex: 1, color: "#fff", fontSize: 13, fontFamily: "Inter_600SemiBold", textAlign: "center", fontVariant: ["tabular-nums"] },
  section: { marginTop: 10, marginBottom: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowGap: { marginTop: 4 },
  sizeChip: { minWidth: 40, paddingHorizontal: 10 },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: "#3D2E1F" },
  swatchOn: { borderColor: "#fff", transform: [{ scale: 1.1 }] },
});
