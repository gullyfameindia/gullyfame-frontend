import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { listCompetitionsByStatus, type CompetitionListItem } from "@/api/services/competitionService";
import { getAuthToken, getErrorMessage } from "@/api/client";
import { toastError } from "@/components/ui/Toast";
import { openCompetition } from "@/utils/openCompetition";
import { openUserProfile } from "@/utils/openProfile";
import { searchUsersPage, type SearchUser } from "@/api/services/searchService";
import { toggleFollow } from "@/api/services/userService";
import { formatCoins } from "@/utils/convertToFormattedPrize";
import { resolveMediaUrl } from "@/utils/mediaUrl";
import { colors, font } from "@/theme/tokens";
import { goToTab } from "./tabNavigation";

export const RIGHT_COLUMN_WIDTH = 340;

const LINKS = [
  { label: "Help", path: "/(main)/settings/help-support" },
  { label: "FAQs", path: "/(main)/faq" },
  { label: "Terms", path: "/(main)/terms-of-service" },
  { label: "Privacy", path: "/(main)/privacy-policy" },
];

type Me = { name: string; image: string | null };

/** Computer screens, beside Home: your profile, the live competitions and the legal links. */
export default function RightColumn() {
  const [me, setMe] = useState<Me | null>(null);
  const [live, setLive] = useState<CompetitionListItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [people, setPeople] = useState<SearchUser[]>([]);

  useEffect(() => {
    let alive = true;
    getAuthToken()
      .then(async (token) => {
        if (!token) return;
        const [[, first], [, last], [, image]] = await AsyncStorage.multiGet(["userFirstName", "userLastName", "userProfileImage"]);
        if (alive) setMe({ name: [first, last].filter(Boolean).join(" ") || "Your profile", image: image || null });
      })
      .catch(() => {});
    // Suggestions: active accounts you don't follow yet (the server has no ranked list).
    Promise.all([searchUsersPage("", 1, 15), AsyncStorage.getItem("userId")])
      .then(([page, myId]) => alive && setPeople(page.results.filter((u) => u._id !== myId && !u.is_followed_by_me).slice(0, 5)))
      .catch(() => {});
    listCompetitionsByStatus("LIVE", 1)
      .then((list) => alive && setLive(list.slice(0, 5)))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const avatar = me?.image ? resolveMediaUrl(me.image) : null;

  const follow = async (user: SearchUser) => {
    if (!me) return router.push("/auth/signin");
    try {
      const { following } = await toggleFollow(user._id);
      setPeople((prev) => prev.map((u) => (u._id === user._id ? { ...u, is_followed_by_me: following } : u)));
    } catch (error) {
      toastError(getErrorMessage(error));
    }
  };

  return (
    <View style={styles.column} testID="web-right-column">
      <ScrollView showsVerticalScrollIndicator={false}>
        {me ? (
          <Pressable style={styles.me} onPress={() => goToTab("MyFame")} accessibilityRole="button" testID="right-column-profile">
            {avatar ? (
              <Image source={{ uri: avatar }} style={styles.avatar} />
            ) : (
              <View style={styles.avatar}>
                <Ionicons name="person" size={20} color={colors.textMuted} />
              </View>
            )}
            <Text numberOfLines={1} style={styles.name}>{me.name}</Text>
            <Text style={styles.action}>View profile</Text>
          </Pressable>
        ) : null}

        {people.length ? (
          <View style={{ marginBottom: 24 }}>
            <View style={styles.head}>
              <Text style={styles.heading}>Suggested for you</Text>
              <Pressable onPress={() => router.push("/(main)/search")} accessibilityRole="button">
                <Text style={styles.action}>See all</Text>
              </Pressable>
            </View>
            {people.map((u) => {
              const name = [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username;
              const picture = u.profile_picture_url ? resolveMediaUrl(u.profile_picture_url) : null;
              return (
                <View key={u._id} style={styles.row}>
                  <Pressable
                    style={styles.person}
                    onPress={() => openUserProfile({ id: u._id, name, username: u.username, avatar: u.profile_picture_url })}
                    accessibilityRole="button"
                  >
                    {picture ? (
                      <Image source={{ uri: picture }} style={styles.avatar} />
                    ) : (
                      <View style={styles.avatar}>
                        <Ionicons name="person" size={20} color={colors.textMuted} />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={styles.name}>{name}</Text>
                      <Text numberOfLines={1} style={styles.note}>{`${u.followers_count} followers`}</Text>
                    </View>
                  </Pressable>
                  <Pressable onPress={() => follow(u)} accessibilityRole="button" testID={`right-column-follow-${u._id}`}>
                    <Text style={styles.action}>{u.is_followed_by_me ? "Following" : "Follow"}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ) : null}

        <View style={styles.head}>
          <Text style={styles.heading}>Live competitions</Text>
          <Pressable onPress={() => router.push("/(main)/competitions/live")} accessibilityRole="button">
            <Text style={styles.action}>See all</Text>
          </Pressable>
        </View>

        {live === null ? (
          <Text style={styles.note}>{failed ? "Couldn't load competitions." : "Loading..."}</Text>
        ) : live.length === 0 ? (
          <Text style={styles.note}>No live competitions right now.</Text>
        ) : (
          live.map((c) => {
            const image = c.imageUrl ? resolveMediaUrl(c.imageUrl) : null;
            return (
              <Pressable key={c._id} style={styles.row} onPress={() => openCompetition(c._id, "LIVE")} accessibilityRole="button">
                {image ? (
                  <Image source={{ uri: image }} style={styles.thumb} />
                ) : (
                  <View style={styles.thumb}>
                    <Ionicons name="trophy-outline" size={20} color={colors.accent} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={styles.name}>{c.title}</Text>
                  {c.prize ? <Text style={styles.note}>{`Prize ${formatCoins(c.prize)}`}</Text> : null}
                </View>
              </Pressable>
            );
          })
        )}

        <View style={styles.links}>
          {LINKS.map((l) => (
            <Pressable key={l.label} onPress={() => router.push(l.path as any)} accessibilityRole="link">
              <Text style={styles.link}>{l.label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { width: RIGHT_COLUMN_WIDTH, paddingHorizontal: 20, paddingVertical: 28 },
  me: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 28 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.field, alignItems: "center", justifyContent: "center" },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  heading: { color: colors.textMuted, fontSize: 14, fontFamily: font.semibold },
  name: { flex: 1, color: colors.text, fontSize: 14, fontFamily: font.semibold },
  action: { color: colors.accent, fontSize: 12, fontFamily: font.semibold },
  note: { color: colors.textMuted, fontSize: 12, fontFamily: font.regular },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  person: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  thumb: { width: 48, height: 48, borderRadius: 10, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  links: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 28 },
  link: { color: colors.placeholder, fontSize: 12, fontFamily: font.regular },
});
