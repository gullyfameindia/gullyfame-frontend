import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { downloadFamily, getFamily, loadCatalog, removeDownloadedFamily, useFontFamilies, useTextFont } from "../../fonts/fontStore";
import type { FontFamilyDef } from "../../fonts/fontTypes";
import { FONT_FILTERS, type FontFilter, matchesFilter } from "./fontFilters";

interface FontBrowserProps {
  visible: boolean;
  onClose: () => void;
  /** Called with the family once its default style is on the phone. */
  onPick: (family: FontFamilyDef) => void;
}

/** A family's name, in its own font once it is downloaded. */
const FamilyName: React.FC<{ family: FontFamilyDef; downloaded: boolean }> = ({ family, downloaded }) => {
  const font = useTextFont(downloaded ? family.id : undefined, undefined, undefined);
  return (
    <Text style={[styles.name, downloaded && font ? { fontFamily: font, fontWeight: undefined } : null]} numberOfLines={1}>
      {family.family}
    </Text>
  );
};

/** Search the whole Google Fonts library and download any family into the text tool. */
const FontBrowser: React.FC<FontBrowserProps> = ({ visible, onClose, onPick }) => {
  const insets = useSafeAreaInsets();
  const mine = useFontFamilies();
  const [catalog, setCatalog] = useState<FontFamilyDef[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FontFilter>("all");
  const [busy, setBusy] = useState<string | null>(null);

  const fetchCatalog = () =>
    loadCatalog()
      .then(setCatalog)
      .catch((e) => setError(e?.message ?? "Couldn't load the font list"));

  const retry = () => {
    setError(null);
    void fetchCatalog();
  };

  useEffect(() => {
    if (visible && !catalog) void fetchCatalog();
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (catalog ?? []).filter((f) => matchesFilter(f, filter, false) && (!q || f.family.toLowerCase().includes(q)));
  }, [catalog, query, filter]);

  const downloadedIds = useMemo(() => new Set(mine.map((f) => f.id)), [mine]);

  const pick = async (f: FontFamilyDef) => {
    const have = getFamily(f.id);
    if (have) {
      onPick(have);
      return;
    }
    setBusy(f.id);
    try {
      onPick(await downloadFamily(f));
    } catch (e) {
      Alert.alert("Couldn't download font", `${f.family}: ${(e as Error)?.message ?? "check your internet connection"}`);
    } finally {
      setBusy(null);
    }
  };

  const remove = (f: FontFamilyDef) =>
    Alert.alert("Remove font?", `${f.family} will be deleted from this phone. Texts using it switch to the default font.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => void removeDownloadedFamily(f.id) },
    ]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityLabel="Close">
            <Ionicons name="chevron-back" size={26} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.title}>Google Fonts</Text>
          <Text style={styles.count}>{catalog ? `${results.length}` : ""}</Text>
        </View>

        <View style={styles.search}>
          <Ionicons name="search" size={18} color="#BBAA96" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search 1,900+ fonts"
            placeholderTextColor="#BBAA96"
            style={styles.searchInput}
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="while-editing"
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters} contentContainerStyle={styles.filterRow}>
          {FONT_FILTERS.filter((x) => x.id !== "mine").map((x) => (
            <TouchableOpacity key={x.id} style={[styles.chip, filter === x.id && styles.chipActive]} onPress={() => setFilter(x.id)}>
              <Text style={[styles.chipText, filter === x.id && styles.chipTextActive]}>{x.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {!catalog ? (
          <View style={styles.center}>
            {error ? (
              <>
                <Text style={styles.error}>{error}</Text>
                <TouchableOpacity style={styles.retry} onPress={retry}>
                  <Text style={styles.retryText}>Try again</Text>
                </TouchableOpacity>
              </>
            ) : (
              <ActivityIndicator color="#fff" />
            )}
          </View>
        ) : (
          <FlatList
            data={results}
            keyExtractor={(f) => f.id}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={20}
            renderItem={({ item }) => {
              const downloaded = downloadedIds.has(item.id);
              return (
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => void pick(item)}
                  onLongPress={downloaded ? () => remove(item) : undefined}
                  disabled={!!busy}
                >
                  <View style={styles.rowText}>
                    <FamilyName family={item} downloaded={downloaded} />
                    <Text style={styles.meta}>
                      {item.category} · {item.styles.length} style{item.styles.length === 1 ? "" : "s"}
                      {item.hindi ? " · हिंदी" : ""}
                    </Text>
                  </View>
                  {busy === item.id ? (
                    <ActivityIndicator color="#FFD000" />
                  ) : downloaded ? (
                    <Ionicons name="checkmark-circle" size={22} color="#34C759" />
                  ) : (
                    <Ionicons name="cloud-download-outline" size={22} color="#fff" />
                  )}
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={<Text style={styles.empty}>No fonts match “{query}”.</Text>}
          />
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#0B0B0C" },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 8 },
  title: { flex: 1, color: "#fff", fontSize: 18, fontWeight: "700" },
  count: { color: "#BBAA96", fontSize: 13 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    margin: 12,
    marginBottom: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "#1C1C1E",
  },
  searchInput: { flex: 1, color: "#fff", fontSize: 16, paddingVertical: 10 },
  filters: { flexGrow: 0 },
  filterRow: { paddingHorizontal: 12, gap: 8, paddingBottom: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: "#1C1C1E" },
  chipActive: { backgroundColor: "#fff" },
  chipText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: "#000" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  error: { color: "#FF6B6B", fontSize: 14, textAlign: "center", paddingHorizontal: 24 },
  retry: { paddingHorizontal: 18, paddingVertical: 9, borderRadius: 18, backgroundColor: "#fff" },
  retryText: { color: "#000", fontWeight: "700" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#2C2C2E",
    gap: 12,
  },
  rowText: { flex: 1 },
  name: { color: "#fff", fontSize: 18, fontWeight: "600" },
  meta: { color: "#BBAA96", fontSize: 12, marginTop: 2, textTransform: "capitalize" },
  empty: { color: "#BBAA96", textAlign: "center", marginTop: 40 },
});

export default FontBrowser;
