import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";

import { familyOrDefault, preloadPickerFonts, useFontStatus, usePickerFamilies, usePreviewFont, useTextFont } from "../../fonts/fontStore";
import { useEditorConfig } from "@/hooks/useEditorConfig";
import { looksFromConfig } from "./textLooks";
import { WEIGHT_NAMES, familyWeights, parseStyleKey, resolveStyle, type FontFamilyDef } from "../../fonts/fontTypes";
import FontBrowser from "./FontBrowser";
import { FONT_FILTERS, type FontFilter, matchesFilter } from "./fontFilters";
import {
  LETTER_SPACING,
  LINE_HEIGHT,
  OUTLINE_WIDTHS,
  type TextBackground,
  type TextStyle,
} from "./textStyles";

export interface TextDraft extends TextStyle {
  text: string;
}

interface TextEditorOverlayProps {
  draft: TextDraft;
  /** Each change, applied live to the text on the media. */
  onChange: (draft: TextDraft) => void;
  onDone: (draft: TextDraft) => void;
  onCancel: () => void;
}

type Tab = "keyboard" | "font" | "style" | "color" | "effects" | "looks";
type ColorTarget = "text" | "outline" | "effect";

const ALIGN_ICON = { left: "format-align-left", center: "format-align-center", right: "format-align-right" } as const;
const NEXT_ALIGN = { left: "center", center: "right", right: "left" } as const;
const NEXT_BG: Record<TextBackground, TextBackground> = { none: "solid", solid: "translucent", translucent: "none" };
const TABS: { id: Tab; label: string }[] = [
  { id: "keyboard", label: "Keyboard" },
  { id: "font", label: "Font" },
  { id: "style", label: "Style" },
  { id: "color", label: "Color" },
  { id: "effects", label: "Effects" },
  { id: "looks", label: "Looks" },
];
const round2 = (v: number) => Math.round(v * 100) / 100;

/** A chip showing a family's name in that family's font. */
const FamilyPill: React.FC<{ family: FontFamilyDef; active: boolean; onPress: () => void }> = ({ family, active, onPress }) => {
  const { fontFamily, local } = usePreviewFont(family.id);
  return (
    <TouchableOpacity style={[styles.pill, styles.pillRow, active && styles.pillActive]} onPress={onPress}>
      {local === false && <Ionicons name="cloud-download-outline" size={13} color={active ? "#000" : "rgba(255,255,255,0.7)"} />}
      <Text style={[styles.pillText, { fontFamily }, active && styles.pillTextActive]} numberOfLines={1}>
        {family.family}
      </Text>
    </TouchableOpacity>
  );
};

/** A preset look, labelled in its own font. */
const LookPill: React.FC<{ id: string; label: string; style: Partial<TextStyle>; active: boolean; onPress: () => void }> = ({
  label,
  style,
  active,
  onPress,
}) => {
  const { fontFamily } = usePreviewFont(style.fontId);
  return (
    <TouchableOpacity style={[styles.pill, active && styles.pillActive]} onPress={onPress}>
      <Text
        style={[
          styles.pillText,
          { fontFamily, textTransform: style.uppercase ? "uppercase" : "none" },
          active && styles.pillTextActive,
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
};

const Chip: React.FC<{ label: string; active?: boolean; disabled?: boolean; onPress: () => void; italic?: boolean }> = ({
  label,
  active,
  disabled,
  onPress,
  italic,
}) => (
  <TouchableOpacity
    style={[styles.chip, active && styles.chipActive, disabled && styles.chipDisabled]}
    onPress={onPress}
    disabled={disabled}
  >
    <Text style={[styles.chipText, active && styles.chipTextActive, italic && { fontStyle: "italic" }]}>{label}</Text>
  </TouchableOpacity>
);

const Stepper: React.FC<{ label: string; value: string; onMinus: () => void; onPlus: () => void }> = ({ label, value, onMinus, onPlus }) => (
  <View style={styles.stepper}>
    <Text style={styles.stepLabel}>{label}</Text>
    <TouchableOpacity onPress={onMinus} hitSlop={6} style={styles.stepBtn} accessibilityLabel={`Less ${label}`}>
      <Ionicons name="remove" size={16} color="#fff" />
    </TouchableOpacity>
    <Text style={styles.stepValue}>{value}</Text>
    <TouchableOpacity onPress={onPlus} hitSlop={6} style={styles.stepBtn} accessibilityLabel={`More ${label}`}>
      <Ionicons name="add" size={16} color="#fff" />
    </TouchableOpacity>
  </View>
);

/**
 * Text editing panel, docked at the bottom so the media stays in view: the canvas draws the draft
 * (EditLayers liveText), so typing and every style change show on the video as they happen.
 * Font / Style / Color / Effects / Looks take the keyboard's place; Keyboard brings it back.
 */
const TextEditorOverlay: React.FC<TextEditorOverlayProps> = ({ draft, onChange, onDone, onCancel }) => {
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInput>(null);
  const [tab, setTab] = useState<Tab>("keyboard");
  const [filter, setFilter] = useState<FontFilter>("all");
  const [colorTarget, setColorTarget] = useState<ColorTarget>("text");
  const [browsing, setBrowsing] = useState(false);
  const cfg = useEditorConfig();
  const families = usePickerFamilies();
  const looks = useMemo(() => looksFromConfig(cfg.text.looks), [cfg.text.looks]);
  const palette = cfg.text.colors;
  const family = familyOrDefault(draft.fontId);
  const status = useFontStatus(draft.fontId, draft.fontWeight, draft.italic);
  const inputFont = useTextFont(draft.fontId, draft.fontWeight, draft.italic);

  useEffect(preloadPickerFonts, []);

  // Tapping the input brings the keyboard back: show that tab.
  useEffect(() => {
    const sub = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setTab("keyboard"));
    return () => sub.remove();
  }, []);

  const openTab = (next: Tab) => {
    setTab(next);
    if (next === "keyboard") inputRef.current?.focus();
    else Keyboard.dismiss();
  };

  /** Any manual change ends the preset look (it is only a highlight). */
  const update = (patch: Partial<TextDraft>) => onChange({ ...draft, look: undefined, ...patch });

  const featured = useMemo(
    () => new Set(cfg.text.fonts.map((f) => f.family.toLowerCase())),
    [cfg.text.fonts]
  );
  const shownFamilies = families.filter((f) => matchesFilter(f, filter, !featured.has(f.family.toLowerCase())));

  const current = parseStyleKey(resolveStyle(family, draft.fontWeight, draft.italic));
  const hasItalic = family.styles.some((k) => k.endsWith("i"));
  const hasOutline = (draft.outlineWidth ?? 0) > 0;
  const hasEffect = !!draft.effect && draft.effect !== "none";
  const target: ColorTarget =
    (colorTarget === "outline" && !hasOutline) || (colorTarget === "effect" && !hasEffect) ? "text" : colorTarget;
  const activeColor =
    target === "outline" ? draft.outlineColor ?? "#000000" : target === "effect" ? draft.effectColor : draft.color;
  const setColor = (c: string) =>
    update(target === "outline" ? { outlineColor: c } : target === "effect" ? { effectColor: c } : { color: c });

  const spacing = draft.letterSpacing ?? 0;
  const stepSpacing = (dir: 1 | -1) =>
    update({
      letterSpacing: round2(Math.min(LETTER_SPACING.max, Math.max(LETTER_SPACING.min, spacing + dir * LETTER_SPACING.step))),
    });
  const stepLineHeight = (dir: 1 | -1) => {
    const base = draft.lineHeight ?? (dir > 0 ? 1.1 : 1.3);
    update({ lineHeight: round2(Math.min(LINE_HEIGHT.max, Math.max(LINE_HEIGHT.min, base + dir * LINE_HEIGHT.step))) });
  };

  const strip = (children: React.ReactNode) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.row} keyboardShouldPersistTaps="always">
      {children}
    </ScrollView>
  );

  return (
    <>
      {/* Clear, so the video and the live text stay visible; blocks the editor's other controls meanwhile. */}
      <Pressable style={styles.blocker} onPress={() => Keyboard.dismiss()} accessibilityLabel="Hide keyboard" />

      <KeyboardAvoidingView
        style={styles.dock}
        behavior="padding"
        pointerEvents="box-none"
      >
        <View style={[styles.panel, { paddingBottom: tab === "keyboard" ? 0 : insets.bottom }]}>
          <View style={styles.topRow}>
            <TouchableOpacity onPress={onCancel} hitSlop={10}>
              <Text style={styles.topText}>Cancel</Text>
            </TouchableOpacity>
            <View style={styles.tools}>
              <TouchableOpacity
                style={styles.toolBtn}
                onPress={() => update({ alignment: NEXT_ALIGN[draft.alignment] })}
                accessibilityLabel={`Align ${draft.alignment}`}
              >
                <MaterialCommunityIcons name={ALIGN_ICON[draft.alignment]} size={22} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.toolBtn, draft.background !== "none" && styles.toolBtnActive]}
                onPress={() => update({ background: NEXT_BG[draft.background] })}
                accessibilityLabel={`Background ${draft.background}`}
              >
                <MaterialCommunityIcons name="format-color-highlight" size={20} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.toolBtn, draft.uppercase && styles.toolBtnActive]}
                onPress={() => update({ uppercase: !draft.uppercase })}
                accessibilityLabel="Uppercase"
              >
                <MaterialCommunityIcons name="format-letter-case-upper" size={22} color="#fff" />
              </TouchableOpacity>
            </View>
            <TouchableOpacity onPress={() => (draft.text.trim() ? onDone(draft) : onCancel())} hitSlop={10}>
              <Text style={[styles.topText, styles.done]}>Done</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            ref={inputRef}
            value={draft.text}
            onChangeText={(text) => onChange({ ...draft, text })}
            onFocus={() => setTab("keyboard")}
            autoFocus
            multiline
            allowFontScaling={false}
            autoCapitalize={draft.uppercase ? "characters" : "sentences"}
            placeholder="Type something"
            placeholderTextColor="rgba(255,255,255,0.45)"
            selectionColor="#FFD000"
            cursorColor="#FFD000"
            style={[styles.input, { fontFamily: inputFont }]}
          />

          {status.state !== "ready" && (
            <View style={styles.status}>
              {status.state === "loading" ? (
                <>
                  <ActivityIndicator size="small" color="#FFD000" />
                  <Text style={styles.statusText}>Downloading font…</Text>
                </>
              ) : (
                <TouchableOpacity onPress={status.retry} style={styles.statusRow}>
                  <Ionicons name="cloud-offline-outline" size={16} color="#FF6B6B" />
                  <Text style={styles.statusText}>Couldn't download this style · Tap to retry</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {tab !== "keyboard" && (
            <View style={styles.content}>
              {tab === "font" && (
                <>
                  {strip(FONT_FILTERS.map((x) => <Chip key={x.id} label={x.label} active={filter === x.id} onPress={() => setFilter(x.id)} />))}
                  {strip(
                    <>
                      {cfg.text.googleFonts && (
                        <TouchableOpacity style={[styles.pill, styles.morePill]} onPress={() => setBrowsing(true)}>
                          <Ionicons name="add" size={16} color="#000" />
                          <Text style={styles.moreText}>More fonts</Text>
                        </TouchableOpacity>
                      )}
                      {shownFamilies.map((f) => (
                        <FamilyPill key={f.id} family={f} active={f.id === family.id} onPress={() => update({ fontId: f.id })} />
                      ))}
                      {shownFamilies.length === 0 && (
                        <Text style={styles.hint}>
                          {filter === "mine"
                            ? "Fonts you download from “More fonts” show here."
                            : cfg.loaded
                              ? "No fonts in this group."
                              : "Fonts are loading…"}
                        </Text>
                      )}
                    </>
                  )}
                </>
              )}

              {tab === "style" && (
                <>
                  {strip(
                    <>
                      <Chip label="Italic" italic active={!!draft.italic && current.italic} disabled={!hasItalic} onPress={() => update({ italic: !draft.italic })} />
                      {familyWeights(family).map((w) => (
                        <Chip key={w} label={WEIGHT_NAMES[w] ?? `${w}`} active={current.weight === w} onPress={() => update({ fontWeight: w })} />
                      ))}
                    </>
                  )}
                  {strip(
                    <>
                      <Stepper label="Spacing" value={spacing.toFixed(2)} onMinus={() => stepSpacing(-1)} onPlus={() => stepSpacing(1)} />
                      <Stepper
                        label="Line"
                        value={draft.lineHeight ? draft.lineHeight.toFixed(1) : "Auto"}
                        onMinus={() => stepLineHeight(-1)}
                        onPlus={() => stepLineHeight(1)}
                      />
                      {(spacing !== 0 || !!draft.lineHeight) && (
                        <Chip label="Reset" onPress={() => update({ letterSpacing: 0, lineHeight: undefined })} />
                      )}
                    </>
                  )}
                </>
              )}

              {tab === "color" && (
                <>
                  {(hasOutline || hasEffect) &&
                    strip(
                      (["text", "outline", "effect"] as const)
                        .filter((t) => t === "text" || (t === "outline" ? hasOutline : hasEffect))
                        .map((t) => (
                          <Chip
                            key={t}
                            label={t === "text" ? "Text" : t === "outline" ? "Outline" : draft.effect === "glow" ? "Glow" : "Shadow"}
                            active={target === t}
                            onPress={() => setColorTarget(t)}
                          />
                        ))
                    )}
                  <View style={styles.swatches}>
                    {palette.length === 0 && <Text style={styles.hint}>{cfg.loaded ? "No colours set up yet." : "Colours are loading…"}</Text>}
                    {palette.map((c) => (
                      <TouchableOpacity
                        key={c}
                        onPress={() => setColor(c)}
                        style={[styles.swatch, { backgroundColor: c }, c === activeColor && styles.swatchActive]}
                        accessibilityLabel={`Colour ${c}`}
                      />
                    ))}
                  </View>
                </>
              )}

              {tab === "effects" && (
                <>
                  {strip(
                    <>
                      <Text style={styles.rowLabel}>Outline</Text>
                      {OUTLINE_WIDTHS.map((o) => (
                        <Chip
                          key={o.label}
                          label={o.label}
                          active={(draft.outlineWidth ?? 0) === o.value}
                          onPress={() => {
                            update({ outlineWidth: o.value, outlineColor: draft.outlineColor ?? "#000000" });
                            if (o.value) setColorTarget("outline");
                          }}
                        />
                      ))}
                    </>
                  )}
                  {strip(
                    <>
                      <Text style={styles.rowLabel}>Effect</Text>
                      {(["none", "shadow", "glow"] as const).map((e) => (
                        <Chip
                          key={e}
                          label={e === "none" ? "None" : e === "shadow" ? "Shadow" : "Glow"}
                          active={(draft.effect ?? "none") === e}
                          onPress={() => {
                            update({ effect: e, effectColor: undefined });
                            if (e !== "none") setColorTarget("effect");
                          }}
                        />
                      ))}
                    </>
                  )}
                  <Text style={styles.hint}>Pick their colours in Color.</Text>
                </>
              )}

              {tab === "looks" && (
                <View style={styles.swatches}>
                  {looks.length === 0 && <Text style={styles.hint}>{cfg.loaded ? "No looks set up yet." : "Looks are loading…"}</Text>}
                  {looks.map((l) => (
                    <LookPill
                      key={l.id}
                      id={l.id}
                      label={l.label}
                      style={l.style}
                      active={draft.look === l.id}
                      onPress={() => onChange({ ...draft, ...l.style, look: l.id })}
                    />
                  ))}
                </View>
              )}
            </View>
          )}

          <View style={styles.tabs}>
            {TABS.map((t) => (
              <TouchableOpacity key={t.id} style={styles.tab} onPress={() => openTab(t.id)} accessibilityLabel={t.label}>
                {t.id === "keyboard" ? (
                  <MaterialCommunityIcons name="keyboard-outline" size={20} color={tab === t.id ? "#fff" : "rgba(255,255,255,0.6)"} />
                ) : (
                  <Text style={[styles.tabText, tab === t.id && styles.tabTextActive]}>{t.label}</Text>
                )}
                {tab === t.id && <View style={styles.tabBar} />}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </KeyboardAvoidingView>

      <FontBrowser
        visible={browsing}
        onClose={() => setBrowsing(false)}
        onPick={(f) => {
          setBrowsing(false);
          setFilter("all");
          update({ fontId: f.id });
        }}
      />
    </>
  );
};

const styles = StyleSheet.create({
  blocker: { ...StyleSheet.absoluteFill, zIndex: 99, elevation: 99 },
  dock: { position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 100, elevation: 100 },
  panel: { backgroundColor: "rgba(14,14,16,0.96)", borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingTop: 10 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16 },
  topText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  done: { color: "#FFD000", fontWeight: "800" },
  tools: { flexDirection: "row", gap: 10 },
  toolBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.12)" },
  toolBtnActive: { backgroundColor: "rgba(255,208,0,0.35)" },
  input: {
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxHeight: 96,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.1)",
    color: "#fff",
    fontSize: 17,
    textAlignVertical: "top",
  },
  status: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingBottom: 6 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  statusText: { color: "#fff", fontSize: 13 },
  content: { height: 150, paddingTop: 2 },
  strip: { flexGrow: 0 },
  row: { paddingHorizontal: 16, gap: 8, paddingBottom: 10, alignItems: "center" },
  rowLabel: { color: "rgba(255,255,255,0.7)", fontSize: 13, fontWeight: "600", marginRight: 2 },
  pillRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  pill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.4)", maxWidth: 180 },
  pillActive: { backgroundColor: "#fff", borderColor: "#fff" },
  pillText: { color: "#fff", fontSize: 15 },
  pillTextActive: { color: "#000" },
  morePill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#FFD000", borderColor: "#FFD000" },
  moreText: { color: "#000", fontSize: 14, fontWeight: "700" },
  hint: { color: "rgba(255,255,255,0.55)", fontSize: 13, paddingHorizontal: 16 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.14)" },
  chipActive: { backgroundColor: "#fff" },
  chipDisabled: { opacity: 0.35 },
  chipText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: "#000" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.14)" },
  stepLabel: { color: "rgba(255,255,255,0.8)", fontSize: 13, fontWeight: "600" },
  stepBtn: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.18)" },
  stepValue: { color: "#fff", fontSize: 13, minWidth: 34, textAlign: "center", fontVariant: ["tabular-nums"] },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 12, paddingHorizontal: 16 },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: "rgba(255,255,255,0.6)" },
  swatchActive: { borderColor: "#FFD000", borderWidth: 3, transform: [{ scale: 1.15 }] },
  tabs: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.2)" },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 10 },
  tabText: { color: "rgba(255,255,255,0.6)", fontSize: 13, fontWeight: "700" },
  tabTextActive: { color: "#fff" },
  tabBar: { position: "absolute", bottom: 0, width: 24, height: 3, borderRadius: 2, backgroundColor: "#FFD000" },
});

export default TextEditorOverlay;
