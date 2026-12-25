import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  fetchNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type Notification,
} from "@/api/services/notificationIntegrationService";
import { shortTime, targetOf } from "../../../app/(main)/settings/notifications";
import { getErrorMessage } from "@/api/client";
import { colors, font } from "@/theme/tokens";

const DAY = 24 * 60 * 60 * 1000;
const GROUPS = ["Today", "Yesterday", "This week", "Earlier"] as const;

const groupOf = (iso: string) => {
  const midnight = new Date().setHours(0, 0, 0, 0);
  const t = new Date(iso).getTime();
  if (t >= midnight) return "Today";
  if (t >= midnight - DAY) return "Yesterday";
  return t >= midnight - 7 * DAY ? "This week" : "Earlier";
};

/** Computer screens: notifications slide out beside the menu, over the page. */
export default function NotificationsDrawer({ left, onClose }: { left: number; onClose: () => void }) {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setItems((await fetchNotifications(0, 1, 30)).notifications);
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [load, onClose]);

  const open = (n: Notification) => {
    if (!n.read) {
      setItems((prev) => prev?.map((x) => (x.id === n.id ? { ...x, read: true } : x)) ?? prev);
      markNotificationAsRead(n.id);
    }
    const target = targetOf(n);
    if (target) {
      onClose();
      target.open();
    }
  };

  const markAll = async () => {
    const res = await markAllNotificationsAsRead();
    if (res.success) setItems((prev) => prev?.map((n) => ({ ...n, read: true })) ?? prev);
  };

  return (
    <View style={[styles.drawer, { left }]} testID="web-notifications-drawer">
      <View style={styles.head}>
        <Text style={styles.title}>Notifications</Text>
        <Pressable onPress={onClose} accessibilityLabel="Close notifications" style={styles.close}>
          <Ionicons name="close" size={24} color={colors.text} />
        </Pressable>
      </View>
      <View style={styles.tools}>
        <Pressable onPress={markAll} accessibilityRole="button">
          <Text style={styles.link}>Mark all as read</Text>
        </Pressable>
        <Pressable onPress={() => { onClose(); router.push("/(main)/settings/notifications"); }} accessibilityRole="button">
          <Text style={styles.link}>All and settings</Text>
        </Pressable>
      </View>
      <ScrollView>
        {error ? (
          <Pressable onPress={load}>
            <Text style={styles.note}>{`${error} Tap to try again.`}</Text>
          </Pressable>
        ) : items === null ? (
          <Text style={styles.note}>Loading...</Text>
        ) : items.length === 0 ? (
          <Text style={styles.note}>No notifications yet.</Text>
        ) : (
          GROUPS.map((group) => {
            const rows = items.filter((n) => groupOf(n.createdAt) === group);
            if (!rows.length) return null;
            return (
              <View key={group} style={styles.group}>
                <Text style={styles.groupTitle}>{group}</Text>
                {rows.map((n) => (
                  <Pressable key={n.id} style={[styles.row, !n.read && styles.unread]} onPress={() => open(n)} accessibilityRole="button">
                    <View style={styles.icon}>
                      <Ionicons name="notifications-outline" size={20} color={colors.accent} />
                    </View>
                    <Text style={styles.text} numberOfLines={3}>
                      <Text style={styles.bold}>{n.title}</Text>
                      {n.message ? ` ${n.message}` : ""}
                      <Text style={styles.time}>{`  ${shortTime(n.createdAt)}`}</Text>
                    </Text>
                  </Pressable>
                ))}
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  drawer: { position: "absolute", top: 0, bottom: 0, width: 397, zIndex: 25, backgroundColor: colors.bar, borderRightWidth: 1, borderRightColor: colors.line, borderTopRightRadius: 16, borderBottomRightRadius: 16, boxShadow: "8px 0 32px rgba(0,0,0,0.55)" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, paddingTop: 24 },
  title: { color: colors.text, fontSize: 24, fontFamily: font.bold },
  close: { padding: 4 },
  tools: { flexDirection: "row", gap: 20, paddingHorizontal: 24, paddingVertical: 14 },
  link: { color: colors.accent, fontSize: 13, fontFamily: font.semibold },
  group: { borderTopWidth: 1, borderTopColor: colors.line, paddingBottom: 8 },
  groupTitle: { color: colors.text, fontSize: 16, fontFamily: font.bold, paddingHorizontal: 24, paddingTop: 14, paddingBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 24, paddingVertical: 10 },
  unread: { backgroundColor: colors.accentSoft },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, color: colors.textBody, fontSize: 14, lineHeight: 19, fontFamily: font.regular },
  bold: { color: colors.text, fontFamily: font.semibold },
  time: { color: colors.textMuted },
  note: { color: colors.textMuted, fontSize: 13, textAlign: "center", padding: 24, fontFamily: font.regular },
});
