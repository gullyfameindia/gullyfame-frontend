import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Check, Trophy } from "lucide-react-native";
import { colors, font, radius, space } from "@/theme/tokens";
import { TALENT_CATEGORIES } from "@/constants/talentCategories";
import { listCompetitionsByCategory } from "@/api/services/competitionService";
import { getErrorMessage } from "@/api/client";
import {
  classificationOf,
  entrySubCategories,
  findEntryCategory,
  isCompleteSelection,
  resolveCompetitionClassification,
  validateCompetitionEntry,
  type CompetitionClassification,
  type CompetitionEntrySelection,
} from "@/utils/competitionEntry";

export interface EntryCompetition {
  id: string;
  title: string;
  classification?: CompetitionClassification;
}

type Props = {
  visible: boolean;
  onClose: () => void;
  /** The competition being joined. Leave out to let the user pick a live one in the chosen sub-category. */
  competition?: EntryCompetition;
  initialSelection?: CompetitionEntrySelection | null;
  confirmLabel?: string;
  /** Runs after the pick is validated (joins the competition). Throw to show an error in the sheet. */
  onConfirm: (result: {
    selection: CompetitionEntrySelection;
    competition: EntryCompetition;
  }) => Promise<void>;
};

/**
 * Category -> Sub-category (-> Competition) -> Join. Both selections are mandatory: the join
 * button stays disabled until they (and a competition, in picker mode) are chosen.
 *
 * Opened from a competition, it offers only that competition's category, and only its
 * sub-category once the backend sends one (until then, that category's competition sub-categories).
 * Whatever the competition defines (set in the admin panel) is pre-selected, so the user just taps Join.
 */
export default function CompetitionEntrySheet(props: Props) {
  // The body mounts on each opening, so it always starts from the saved pick (or nothing).
  return (
    <Modal transparent visible={props.visible} animationType="fade" onRequestClose={props.onClose}>
      {props.visible ? <EntrySheetBody {...props} /> : null}
    </Modal>
  );
}

function EntrySheetBody({
  onClose,
  competition,
  initialSelection,
  confirmLabel = "Join Competition",
  onConfirm,
}: Props) {
  const [rawCategory, setCategory] = useState(initialSelection?.category ?? "");
  const [rawSubCategory, setSubCategory] = useState(initialSelection?.subCategory ?? "");
  const [picked, setPicked] = useState<EntryCompetition | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pickerMode = !competition;

  // Competition mode: find the competition's own category / sub-category (one lookup per opening).
  const [resolved, setResolved] = useState<
    | { state: "loading" }
    | { state: "ready"; classification: CompetitionClassification }
    | { state: "error"; message: string }
  >(competition ? { state: "loading" } : { state: "ready", classification: {} });
  const [resolveAttempt, setResolveAttempt] = useState(0);
  const competitionId = competition?.id;
  const knownCategory = competition?.classification?.category;
  const knownSubCategory = competition?.classification?.subCategory;
  useEffect(() => {
    if (!competitionId) return;
    let cancelled = false;
    resolveCompetitionClassification(competitionId, {
      category: knownCategory,
      subCategory: knownSubCategory,
    })
      .then((classification) => {
        if (!cancelled) setResolved({ state: "ready", classification });
      })
      .catch((e) => {
        if (!cancelled) setResolved({ state: "error", message: getErrorMessage(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [competitionId, knownCategory, knownSubCategory, resolveAttempt]);
  const classification = resolved.state === "ready" ? resolved.classification : undefined;

  // Only the competition's category when it is known; every category in picker mode or when unknown.
  const ownCategory = findEntryCategory(classification?.category);
  const categoryOptions = pickerMode || !ownCategory ? TALENT_CATEGORIES : [ownCategory];
  // Pre-selected from the competition (set in the admin panel), so the user only taps Join.
  const category =
    !pickerMode && ownCategory
      ? ownCategory.key
      : categoryOptions.some((c) => c.key === rawCategory)
        ? rawCategory
        : "";
  const allSubs = entrySubCategories(category);
  const ownSub = allSubs.find((s) => s.key === classification?.subCategory);
  const subOptions = !pickerMode && ownSub ? [ownSub] : allSubs;
  const subCategory =
    !pickerMode && ownSub
      ? ownSub.key
      : subOptions.some((s) => s.key === rawSubCategory)
        ? rawSubCategory
        : "";

  const chosenCategory = TALENT_CATEGORIES.find((c) => c.key === category);
  const selection = { category, subCategory };
  const complete = isCompleteSelection(selection);
  const target = competition ? { ...competition, classification } : picked;

  // Picker mode: live competitions in the chosen category; ones tagged with another sub-category
  // are hidden. Results are kept per category + sub-category, so a stale list is never shown.
  const optionsFor =
    pickerMode && chosenCategory && complete ? `${chosenCategory.key}:${subCategory}` : null;
  const [loaded, setLoaded] = useState<{
    key: string;
    list: EntryCompetition[];
    error: string;
  } | null>(null);
  useEffect(() => {
    if (!optionsFor || !chosenCategory) return;
    let cancelled = false;
    listCompetitionsByCategory(chosenCategory.name)
      .then((list) => {
        if (cancelled) return;
        const live = list
          .filter((c) => c.normalizedStatus === "LIVE")
          .map((c) => ({ id: String(c._id), title: c.title, classification: classificationOf(c) }))
          .filter(
            (c) => !c.classification.subCategory || c.classification.subCategory === subCategory
          );
        setLoaded({ key: optionsFor, list: live, error: "" });
      })
      .catch((e) => {
        if (!cancelled) setLoaded({ key: optionsFor, list: [], error: getErrorMessage(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [optionsFor, chosenCategory, subCategory]);
  const options = loaded && loaded.key === optionsFor ? loaded.list : null;
  const optionsError = loaded && loaded.key === optionsFor ? loaded.error : "";

  const canJoin = complete && !!target && !busy && resolved.state === "ready";

  const join = async () => {
    if (!canJoin || !target) return;
    setBusy(true);
    setError("");
    try {
      const check = await validateCompetitionEntry(target.id, selection, target.classification);
      if (!check.ok) {
        setError(check.message);
        return;
      }
      await onConfirm({ selection: { category, subCategory }, competition: target });
    } catch (e) {
      setError(getErrorMessage(e, "Couldn't join this competition. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Pressable
      style={styles.overlay}
      onPress={busy ? undefined : onClose}
      accessibilityLabel="Close"
    >
      <Pressable style={styles.sheet} onPress={() => {}} testID="competition-entry-sheet">
        <View style={styles.handle} />
        <Text style={styles.title}>{competition ? competition.title : "Enter a competition"}</Text>
        <Text style={styles.subtitle}>
          {!pickerMode && ownCategory && ownSub
            ? `This competition is in ${ownCategory.name} · ${ownSub.name}. Tap Join to enter.`
            : !pickerMode && ownCategory
              ? `This competition is in ${ownCategory.name}. Choose a sub-category to join.`
              : "Choose your category and sub-category to join."}
        </Text>

        {resolved.state === "loading" ? (
          <ActivityIndicator color={colors.accent} style={{ marginVertical: space.xl }} />
        ) : resolved.state === "error" ? (
          <TouchableOpacity
            style={styles.retry}
            onPress={() => {
              setResolved({ state: "loading" });
              setResolveAttempt((n) => n + 1);
            }}
            accessibilityRole="button"
          >
            <Text style={styles.hint}>{resolved.message}</Text>
            <Text style={styles.retryText}>Tap to try again</Text>
          </TouchableOpacity>
        ) : (
          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            <Text style={styles.stepLabel}>
              1. Category <Text style={styles.required}>*</Text>
            </Text>
            <View style={styles.wrap}>
              {categoryOptions.map((c) => {
                const selected = c.key === category;
                return (
                  <TouchableOpacity
                    key={c.key}
                    style={[styles.chip, selected && styles.chipActive]}
                    onPress={() => {
                      if (selected) return;
                      setCategory(c.key);
                      setSubCategory("");
                      setPicked(null);
                      setError("");
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    testID={`entry-category-${c.key}`}
                  >
                    <MaterialCommunityIcons
                      name={c.icon}
                      size={15}
                      color={selected ? "#1A1A1A" : colors.accent}
                    />
                    <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                      {c.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.stepLabel, !category && styles.stepLabelMuted]}>
              2. Sub-category <Text style={styles.required}>*</Text>
            </Text>
            {category ? (
              <View style={styles.wrap}>
                {subOptions.map((s) => {
                  const selected = s.key === subCategory;
                  return (
                    <TouchableOpacity
                      key={s.key}
                      style={[styles.chip, selected && styles.chipActive]}
                      onPress={() => {
                        setSubCategory(s.key);
                        setPicked(null);
                        setError("");
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      testID={`entry-sub-${s.key}`}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                        {s.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.hint}>Choose a category first.</Text>
            )}

            {pickerMode && (
              <>
                <Text style={[styles.stepLabel, !complete && styles.stepLabelMuted]}>
                  3. Competition <Text style={styles.required}>*</Text>
                </Text>
                {!complete ? (
                  <Text style={styles.hint}>
                    Choose a sub-category to see its live competitions.
                  </Text>
                ) : options === null ? (
                  <ActivityIndicator color={colors.accent} style={{ marginVertical: space.md }} />
                ) : options.length === 0 ? (
                  <Text style={styles.hint}>
                    {optionsError || "No live competitions here right now."}
                  </Text>
                ) : (
                  options.map((c) => {
                    const selected = picked?.id === c.id;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={[styles.compRow, selected && styles.compRowActive]}
                        onPress={() => {
                          setPicked(c);
                          setError("");
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        testID={`entry-competition-${c.id}`}
                      >
                        <Trophy size={18} color={colors.accent} strokeWidth={1.8} />
                        <Text style={styles.compTitle} numberOfLines={1}>
                          {c.title}
                        </Text>
                        {selected ? (
                          <Check size={18} color={colors.accent} strokeWidth={2.4} />
                        ) : null}
                      </TouchableOpacity>
                    );
                  })
                )}
              </>
            )}
          </ScrollView>
        )}

        {error ? (
          <Text style={styles.error} testID="competition-entry-error">
            {error}
          </Text>
        ) : null}

        <TouchableOpacity
          style={[styles.joinButton, !canJoin && styles.joinButtonDisabled]}
          onPress={join}
          disabled={!canJoin}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canJoin }}
          testID="competition-entry-join"
        >
          {busy ? (
            <ActivityIndicator color="#1A1A1A" />
          ) : (
            <Text style={[styles.joinText, !canJoin && styles.joinTextDisabled]}>
              {confirmLabel}
            </Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.cancel}
          onPress={onClose}
          disabled={busy}
          accessibilityRole="button"
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "flex-end" },
  sheet: {
    maxHeight: "88%",
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.cardBorder,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: 28,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
    marginBottom: space.lg,
  },
  title: { color: colors.text, fontSize: 18, fontFamily: font.bold, textAlign: "center" },
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    fontFamily: font.regular,
    textAlign: "center",
    marginTop: space.xs,
  },
  body: { marginTop: space.md, flexGrow: 0 },
  stepLabel: {
    color: colors.text,
    fontSize: 14,
    fontFamily: font.semibold,
    marginTop: space.lg,
    marginBottom: space.sm,
  },
  stepLabelMuted: { color: colors.textMuted },
  required: { color: colors.accent },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.textBody, fontSize: 13, fontFamily: font.semibold },
  chipTextActive: { color: "#1A1A1A" },
  retry: { alignItems: "center", gap: space.xs, paddingVertical: space.xl },
  retryText: { color: colors.accent, fontSize: 14, fontFamily: font.semibold },
  hint: { color: colors.textMuted, fontSize: 13, fontFamily: font.regular },
  compRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: space.sm,
  },
  compRowActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  compTitle: { flex: 1, color: colors.text, fontSize: 14, fontFamily: font.medium },
  error: {
    color: colors.danger,
    fontSize: 13,
    fontFamily: font.medium,
    marginTop: space.md,
    textAlign: "center",
  },
  joinButton: {
    marginTop: space.lg,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  joinButtonDisabled: { backgroundColor: "rgba(255,255,255,0.1)" },
  joinText: { color: "#1A1A1A", fontSize: 16, fontFamily: font.bold },
  joinTextDisabled: { color: colors.textMuted },
  cancel: { marginTop: space.sm, height: 44, alignItems: "center", justifyContent: "center" },
  cancelText: { color: colors.textBody, fontSize: 15, fontFamily: font.semibold },
});
