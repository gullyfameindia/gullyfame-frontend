import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { getChatList, type ChatListItem } from "@/api/services/chatService";
import { socketChatService } from "@/api/services/socketChatService";
import { getBlockedUserIds } from "@/utils/moderation";
import { convertDateToChatTimePassed } from "@/utils/convertDateToChatTimePassed";
import { resolveMediaUrl } from "@/utils/mediaUrl";
import UserAvatar from "@/components/UserAvatar";
import { colors, font } from "@/theme/tokens";

export const openChatRow = (c: ChatListItem, replace = false) => {
  const target = {
    pathname: "/(main)/chat/[id]",
    params: {
      id: String(c.chatter_user_id),
      name: c.name || c.username || "User",
      ...(c.profile_image ? { avatar: c.profile_image } : {}),
      ...(c.username ? { username: c.username } : {}),
    },
  } as any;
  if (replace) router.replace(target);
  else router.push(target);
};

/** The conversations, newest first. Used by the Messages popup and beside an open chat. */
export default function ChatList({ onOpen, activeId }: { onOpen: (c: ChatListItem) => void; activeId?: string }) {
  const [chats, setChats] = useState<ChatListItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    try {
      const [data, blocked] = await Promise.all([getChatList(), getBlockedUserIds()]);
      const list = (data.chatlist || []).filter((c) => !c.archived && !blocked.has(String(c.chatter_user_id)));
      list.sort(
        (a, b) => Number(!!b.pinned) - Number(!!a.pinned) || new Date(b.last_message_time).getTime() - new Date(a.last_message_time).getTime()
      );
      setChats(list);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
    const every = setInterval(load, 30000);
    const off = socketChatService.onMessage(() => setTimeout(load, 600));
    return () => {
      clearInterval(every);
      off();
    };
  }, [load, activeId]);

  const q = query.trim().toLowerCase();
  const shown = (chats || []).filter((c) => !q || `${c.name || ""} ${c.username || ""}`.toLowerCase().includes(q));

  return (
    <View style={{ flex: 1 }}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search"
        placeholderTextColor={colors.placeholder}
        style={styles.search}
        accessibilityLabel="Search conversations"
      />
      <ScrollView>
        {chats === null ? (
          <Text style={styles.note}>{failed ? "Couldn't load messages." : "Loading..."}</Text>
        ) : shown.length === 0 ? (
          <Text style={styles.note}>{q ? "No one found." : "No messages yet."}</Text>
        ) : (
          shown.map((c) => {
            const unread = (c.unread_count || 0) > 0;
            return (
              <Pressable
                key={c.chatter_user_id}
                style={[styles.row, String(c.chatter_user_id) === activeId && styles.rowActive]}
                onPress={() => onOpen(c)}
                accessibilityRole="button"
                testID={`web-chat-${c.chatter_user_id}`}
              >
                <UserAvatar uri={c.profile_image ? resolveMediaUrl(c.profile_image) : null} name={c.name || c.username || "User"} style={styles.avatar} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={[styles.name, unread && styles.bold]}>{c.name || c.username || "User"}</Text>
                  <Text numberOfLines={1} style={[styles.last, unread && styles.lastUnread]}>
                    {`${c.latest_message || ""} · ${convertDateToChatTimePassed(c.last_message_time)}`}
                  </Text>
                </View>
                {unread ? <View style={styles.dot} /> : null}
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  search: { marginHorizontal: 16, marginVertical: 10, height: 40, borderRadius: 20, paddingHorizontal: 16, backgroundColor: colors.field, color: colors.text, fontFamily: font.regular, fontSize: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  rowActive: { backgroundColor: colors.accentSoft },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  name: { color: colors.text, fontSize: 14, fontFamily: font.medium },
  bold: { fontFamily: font.bold },
  last: { color: colors.textMuted, fontSize: 12, fontFamily: font.regular, marginTop: 3 },
  lastUnread: { color: colors.text, fontFamily: font.semibold },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  note: { color: colors.textMuted, fontSize: 13, textAlign: "center", padding: 24, fontFamily: font.regular },
});
