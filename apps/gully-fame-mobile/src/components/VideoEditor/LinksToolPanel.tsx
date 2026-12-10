import { useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

import PanelSheet, { panel } from "./PanelSheet";
import { usePopupError } from "@/components/ui/AppPopup";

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
  const [error, setError] = usePopupError();

  const save = () => {
    const normalized = normalizeLink(url);
    if (!normalized) {
      setError("Enter a valid web address, like example.com");
      return;
    }
    onSave({ url: normalized, label: label.trim().slice(0, 30) || LABELS[0] });
  };

  return (
    <PanelSheet
      title={current ? "Edit link" : "Add a link"}
      subtitle="Viewers see a button under your video that opens this link."
      onClose={onClose}
      height="auto"
    >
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

      <Text style={styles.label}>Button text</Text>
      <View style={styles.chips}>
        {LABELS.map((l) => (
          <TouchableOpacity
            key={l}
            style={[panel.chip, label === l && panel.chipOn]}
            onPress={() => setLabel(l)}
            accessibilityRole="button"
            accessibilityState={{ selected: label === l }}
          >
            <Text style={[panel.chipText, label === l && panel.chipTextOn]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.actions}>
        {current ? (
          <TouchableOpacity style={[panel.secondaryButton, styles.flex]} onPress={onRemove} accessibilityRole="button">
            <Text style={[panel.secondaryButtonText, styles.removeText]}>Remove link</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={[panel.primaryButton, styles.flex]} onPress={save} accessibilityRole="button">
          <Text style={panel.primaryButtonText}>{current ? "Update link" : "Add link"}</Text>
        </TouchableOpacity>
      </View>
    </PanelSheet>
  );
}

const styles = StyleSheet.create({
  label: { color: "#8A8F90", fontSize: 12, fontFamily: "Inter_600SemiBold", marginTop: 4, marginBottom: 8 },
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
    marginBottom: 12,
  },
  inputError: { borderColor: "#F87171" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  actions: { flexDirection: "row", gap: 10, marginTop: 20 },
  flex: { flex: 1 },
  removeText: { color: "#F87171" },
});
