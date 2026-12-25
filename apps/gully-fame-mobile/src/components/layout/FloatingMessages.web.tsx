import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, font } from "@/theme/tokens";
import ChatList, { openChatRow } from "./ChatList.web";

/** Computer screens: the "Messages" button at the bottom right and the small window it opens. */
export default function FloatingMessages({ unread }: { unread: number }) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <Pressable style={styles.pill} onPress={() => setOpen(true)} accessibilityRole="button" testID="web-messages-button">
        <Ionicons name="paper-plane-outline" size={22} color={colors.text} />
        <Text style={styles.pillText}>Messages</Text>
        {unread ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unread > 9 ? "9+" : unread}</Text>
          </View>
        ) : null}
      </Pressable>
    );
  }
  return (
    <View style={styles.window} testID="web-messages-window">
      <View style={styles.head}>
        <Text style={styles.title}>Messages</Text>
        <Pressable onPress={() => router.push("/(main)/inbox")} accessibilityLabel="Open Messages page" style={styles.icon}>
          <Ionicons name="expand-outline" size={20} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => setOpen(false)} accessibilityLabel="Close messages" style={styles.icon}>
          <Ionicons name="close" size={22} color={colors.text} />
        </Pressable>
      </View>
      <ChatList onOpen={(c) => openChatRow(c)} />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { position: "absolute", right: 24, bottom: 24, zIndex: 20, flexDirection: "row", alignItems: "center", gap: 10, height: 52, paddingHorizontal: 22, borderRadius: 26, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, boxShadow: "0 6px 24px rgba(0,0,0,0.5)" },
  pillText: { color: colors.text, fontSize: 15, fontFamily: font.bold },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.dangerSolid, alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#fff", fontSize: 11, fontFamily: font.bold },
  window: { position: "absolute", right: 24, bottom: 24, zIndex: 20, width: 360, height: 520, maxHeight: "85%", borderRadius: 14, overflow: "hidden", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, boxShadow: "0 6px 32px rgba(0,0,0,0.6)" },
  head: { flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 8, height: 52, borderBottomWidth: 1, borderBottomColor: colors.line },
  title: { flex: 1, color: colors.text, fontSize: 16, fontFamily: font.bold },
  icon: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
});
