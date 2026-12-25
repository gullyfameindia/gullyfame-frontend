import { View, Text, FlatList, Pressable, StatusBar, StyleSheet, RefreshControl } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import SafeImage from "@/components/SafeImage";
import { SkeletonCards } from "@/components/Skeleton/Skeleton";
import { useCompetitionList, type CompetitionCard } from "@/hooks/useCompetitionList";
import { resolveMediaUrl } from "@/utils/mediaUrl";
import { colors, radius } from "@/theme/tokens";
import {
    DetailHeader,
    PLACEHOLDER,
    Screen,
    StatusTag,
    compact,
    kit,
    shortDate,
    timeUntil,
    type Tone,
} from "./CompetitionKit";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { formatCoins } from "@/utils/convertToFormattedPrize";
import EmptyState from "@/components/ui/EmptyState";

/** "See all" list for one status: a vertical list of competition cards, pull to refresh. */

type ListStatus = "LIVE" | "UPCOMING" | "ENDED";

const CONFIG: Record<ListStatus, { title: string; tone: Tone; route: string; action: string; empty: string; emptyText: string }> = {
    LIVE: { title: "Live now", tone: "live", route: "live", action: "Vote", empty: "Nothing is live right now", emptyText: "New competitions start often. Check back soon." },
    UPCOMING: { title: "Coming up", tone: "upcoming", route: "upcoming", action: "Register", empty: "Nothing scheduled yet", emptyText: "Upcoming competitions will show up here. Check back soon." },
    ENDED: { title: "Results", tone: "ended", route: "past", action: "Results", empty: "No results yet", emptyText: "Finished competitions and their winners will show up here." },
};

const registeredText = (n: number) => (n > 0 ? `${compact(n)} registered` : "Be the first to register");

function metaFor(status: ListStatus, c: CompetitionCard) {
    if (status === "LIVE") {
        const left = timeUntil(c.endDate);
        return [left ? `${left} left` : "", `${compact(c.entries)} ${c.entries === 1 ? "entry" : "entries"}`].filter(Boolean).join(" · ");
    }
    if (status === "UPCOMING") {
        return [c.startDate ? `Starts ${shortDate(c.startDate)}` : "", registeredText(c.participants), "Free entry"]
            .filter(Boolean)
            .join(" · ");
    }
    return [c.winnerName ? `Won by ${c.winnerName}` : "", c.endDate ? `Ended ${shortDate(c.endDate)}` : ""].filter(Boolean).join(" · ");
}

export default function CompetitionListScreen({ status }: { status: ListStatus }) {
    const cfg = CONFIG[status];
    const insets = useSafeAreaInsets();
    const { items, loading, error, reload, refreshQuietly } = useCompetitionList(status);
    // Counts stay current while the list is on show (ended competitions don't change).
    useLiveRefresh(refreshQuietly, 30000, status !== "ENDED" && items.length > 0);

    const open = (id: string) => router.push(`/(main)/competition/${cfg.route}/${id}` as any);

    return (
        <Screen>
            <StatusBar barStyle="light-content" backgroundColor={colors.page} />
            <DetailHeader title={cfg.title} />

            {loading && items.length === 0 ? (
                <View style={styles.pad}>
                    <SkeletonCards count={3} />
                </View>
            ) : (
                <FlatList
                    data={items}
                    keyExtractor={(c) => c.id}
                    contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
                    refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.accent} colors={[colors.accent]} />}
                    ListEmptyComponent={
                        error ? (
                            <EmptyState icon="cloud-offline-outline" title="Couldn't load competitions" text={error} actionLabel="Try again" onAction={reload} />
                        ) : (
                            <EmptyState icon={status === "ENDED" ? "trophy-outline" : "calendar-outline"} title={cfg.empty} text={cfg.emptyText} />
                        )
                    }
                    renderItem={({ item: c }) => (
                        <Pressable
                            onPress={() => open(c.id)}
                            style={({ pressed }) => [styles.card, pressed && kit.pressed]}
                            accessibilityRole="button"
                            accessibilityLabel={c.title}
                        >
                            <View style={styles.imageWrap}>
                                <SafeImage
                                    defaultImage={PLACEHOLDER}
                                    imageUrl={resolveMediaUrl(c.image) || undefined}
                                    style={kit.fill}
                                    resizeMode="cover"
                                />
                                <View style={styles.tag}>
                                    <StatusTag tone={cfg.tone} />
                                </View>
                                <View style={styles.prize}>
                                    <Text style={styles.prizeText}>Prize {formatCoins(c.prize)}</Text>
                                </View>
                            </View>
                            <View style={styles.body}>
                                <View style={kit.rowBody}>
                                    <Text style={styles.title} numberOfLines={1}>
                                        {c.title}
                                    </Text>
                                    <Text style={kit.rowMeta} numberOfLines={1}>
                                        {metaFor(status, c)}
                                    </Text>
                                </View>
                                <View style={styles.actionPill}>
                                    <Text style={styles.action}>{cfg.action}</Text>
                                </View>
                            </View>
                        </Pressable>
                    )}
                />
            )}
        </Screen>
    );
}

const styles = StyleSheet.create({
    pad: { paddingHorizontal: 16, paddingTop: 8 },
    list: { paddingHorizontal: 16, paddingTop: 4, gap: 16, flexGrow: 1 },
    card: { borderRadius: radius.md, backgroundColor: colors.card, overflow: "hidden" },
    imageWrap: { aspectRatio: 16 / 9, backgroundColor: colors.field },
    tag: { position: "absolute", left: 12, top: 12 },
    prize: {
        position: "absolute",
        right: 12,
        top: 12,
        backgroundColor: "rgba(0,0,0,0.72)",
        borderRadius: radius.pill,
        paddingHorizontal: 10,
        height: 24,
        justifyContent: "center",
    },
    prizeText: { color: colors.text, fontSize: 12, fontFamily: "Inter_600SemiBold" },
    body: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
    title: { color: colors.text, fontSize: 17, fontFamily: "Inter_700Bold" },
    actionPill: { height: 38, paddingHorizontal: 18, borderRadius: radius.pill, justifyContent: "center", backgroundColor: colors.accent },
    action: { color: colors.page, fontSize: 14, fontFamily: "Inter_700Bold" },
});
