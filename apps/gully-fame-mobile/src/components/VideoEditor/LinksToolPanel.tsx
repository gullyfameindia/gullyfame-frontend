import { useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { EDITOR_ACCENT } from "./editorTheme";

interface LinksToolPanelProps {
  /** The post's current link, if one is set. */
  current?: { url: string; label: string } | null;
  onSave: (link: { url: string; label: string }) => void;
  onRemove: () => void;
  onClose: () => void;
}

const LABELS = ["Visit link", "Shop now", "Watch more", "Follow me", "Book now"];

/** Accepts "example.com" too; returns null when it is not a usable http(s) link. */
export function normalizeLink(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Links tool: one call-to-action link for the post (published as `ctaLink`, shown as a
 * button under the video in the feed). It is post metadata, never burned into the video.
 */
export default function LinksToolPanel({ current, onSave, onRemove, onClose }: LinksToolPanelProps) {
  const [url, setUrl] = useState(current?.url ?? "");
  const [label, setLabel] = useState(current?.label ?? LABELS[0]);
  const [error, setError] = useState("");

  const save = () => {
    const normalized = normalizeLink(url);
    if (!normalized) {
      setError("Enter a valid web address, like example.com");
      return;
    }
    onSave({ url: normalized, label: label.trim().slice(0, 30) || LABELS[0] });
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Add a link</Text>
        <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
          <Ionicons name="close" size={24} color="#fff" />
        </TouchableOpacity>
      </View>
      <Text style={styles.subtitle}>Viewers see a button under your video that opens this link.</Text>

      <Text style={styles.label}>Web address</Text>
      <TextInput
        style={[styles.input, !!error && styles.inputError]}
        placeholder="example.com/my-page"
        placeholderTextColor="#7C8283"
        value={url}
        onChangeText={(t) => {
          setUrl(t);
          if (error) setError("");
        }}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        maxLength={300}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.label}>Button text</Text>
      <View style={styles.chips}>
        {LABELS.map((l) => (
          <TouchableOpacity key={l} style={[styles.chip, label === l && styles.chipOn]} onPress={() => setLabel(l)}>
            <Text style={[styles.chipText, label === l && styles.chipTextOn]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.actions}>
        {current ? (
          <TouchableOpacity style={styles.removeBtn} onPress={onRemove} accessibilityRole="button">
            <Text style={styles.removeText}>Remove link</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={styles.saveBtn} onPress={save} accessibilityRole="button">
          <Text style={styles.saveText}>{current ? "Update link" : "Add link"}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#1A1A1A",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: "rgba(236,154,21,0.35)",
    padding: 16,
    paddingBottom: 32,
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: "#fff", fontSize: 18, fontFamily: "Inter_700Bold" },
  subtitle: { color: "#8A8F90", fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 4, marginBottom: 12 },
  label: { color: "#CAD7D8", fontSize: 13, fontFamily: "Inter_600SemiBold", marginTop: 12, marginBottom: 8 },
  input: {
    backgroundColor: "#252525",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#3A3A3A",
    paddingHorizontal: 14,
    height: 46,
    color: "#fff",
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  inputError: { borderColor: "#F87171" },
  error: { color: "#F87171", fontSize: 12, marginTop: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 12, height: 34, borderRadius: 17, justifyContent: "center", backgroundColor: "#252525", borderWidth: 1, borderColor: "#3A3A3A" },
  chipOn: { borderColor: EDITOR_ACCENT, backgroundColor: "rgba(236,154,21,0.15)" },
  chipText: { color: "#fff", fontSize: 13, fontFamily: "Inter_500Medium" },
  chipTextOn: { color: EDITOR_ACCENT, fontFamily: "Inter_600SemiBold" },
  actions: { flexDirection: "row", gap: 10, marginTop: 20 },
  removeBtn: { flex: 1, height: 48, borderRadius: 12, borderWidth: 1, borderColor: "#3A3A3A", alignItems: "center", justifyContent: "center" },
  removeText: { color: "#F87171", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  saveBtn: { flex: 1, height: 48, borderRadius: 12, backgroundColor: EDITOR_ACCENT, alignItems: "center", justifyContent: "center" },
  saveText: { color: "#fff", fontSize: 15, fontFamily: "Inter_700Bold" },
});
