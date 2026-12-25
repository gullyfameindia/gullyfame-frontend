import { useState, useEffect, useCallback } from "react";
import { View, Text, ScrollView, Pressable, StatusBar, StyleSheet, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { safeIdParam } from "@/utils/routeParams";
import SafeImage from "@/components/SafeImage";
import { getCompetitionDetails, type EndedCompetitionDetails } from "@/api/services/competitionService";
import { getErrorMessage } from "@/api/client";
import { resolveMediaUrl } from "@/utils/mediaUrl";
import { openCompetition } from "@/utils/openCompetition";
import {
    AboutRules,
    Avatar,
    Banner,
    DetailHeader,
    EmptyCard,
    LoadState,
    MEDAL,
    PLACEHOLDER,
    RankList,
    Screen,
    Section,
    Stats,
    TitleBlock,
    compact,
    dateRange,
    kit,
    openProfile,
    shareCompetition,
    votesLabel,
} from "@/components/competition/CompetitionKit";
import { colors, radius } from "@/theme/tokens";
import { formatCoins } from "@/utils/convertToFormattedPrize";

/**
 * Results of an ended competition (GET /competitions/:id, ENDED shape):
 * banner, key numbers, the winner, the final ranking, rules, and more past events.
 */

type Ended = EndedCompetitionDetails & { image?: string; rules?: string };

export default function PastCompetitionScreen() {
    const params = useLocalSearchParams();
    const competitionId = safeIdParam(params.id);
    const insets = useSafeAreaInsets();
    const { width } = useWindowDimensions();

    const [data, setData] = useState<Ended | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");

    const fetchData = useCallback(async () => {
        if (!competitionId) return;
        setLoading(true);
        setLoadError("");
        try {
            const details = await getCompetitionDetails(competitionId);
            if (details.status !== "ENDED") {
                openCompetition(competitionId, details.status);
                return;
            }
            setData(details as Ended);
        } catch (err) {
            setLoadError(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [competitionId]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    if (loading || !data) {
        return (
            <Screen>
                <StatusBar barStyle="light-content" backgroundColor={colors.page} />
                <DetailHeader title="Results" />
                <LoadState loading={loading} error={loadError} onRetry={fetchData} />
            </Screen>
        );
    }

    const results = [...(data.results || [])].sort((a, b) => a.rank - b.rank);
    const winner = results.find((r) => r.rank === 1);
    const more = data.recommendedPastCompetitions || [];
    const moreCardWidth = Math.min(260, width * 0.66);

    return (
        <Screen>
            <StatusBar barStyle="light-content" backgroundColor={colors.page} />
            <DetailHeader title="Results" onShare={() => shareCompetition(competitionId, data.title, "See the results of")} />

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
                <Banner image={data.image} tone="ended" />
                <TitleBlock
                    title={data.title}
                    meta={[data.subtitle, dateRange(data.startDate, data.endDate)].filter(Boolean).join(" · ")}
                />

                <Stats
                    items={[
                        { value: formatCoins(data.prizePool), label: "Prize pool", accent: true },
                        { value: compact(data.totalParticipants), label: "Participants" },
                        { value: compact(data.totalViews), label: "Views" },
                    ]}
                />

                {winner && (
                    <Pressable
                        onPress={() => openProfile(winner.id)}
                        style={({ pressed }) => [styles.winner, pressed && kit.pressed]}
                        accessibilityRole="button"
                        accessibilityLabel={`Winner ${winner.name}`}
                    >
                        <View style={styles.winnerRing}>
                            <Avatar uri={resolveMediaUrl(winner.profilePictureUrl) || undefined} size={56} name={winner.name} />
                        </View>
                        <View style={kit.rowBody}>
                            <View style={styles.winnerTag}>
                                <Ionicons name="trophy" size={12} color={MEDAL[0]} />
                                <Text style={styles.winnerTagText}>Winner</Text>
                            </View>
                            <Text style={styles.winnerName} numberOfLines={1}>
                                {winner.name || "Participant"}
                            </Text>
                            <Text style={kit.rowMeta}>
                                {votesLabel(winner.votes)}
                                {winner.prizeMoneyWon ? ` · won ${formatCoins(winner.prizeMoneyWon)}` : ""}
                            </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                    </Pressable>
                )}

                <Section title="Final ranking" hint={results.length ? `Top ${results.length}` : undefined}>
                    {results.length ? (
                        <RankList
                            rows={results.map((r) => ({
                                id: r.id,
                                rank: r.rank,
                                name: r.name,
                                photo: r.profilePictureUrl,
                                votes: r.votes,
                                prize: r.prizeMoneyWon,
                            }))}
                        />
                    ) : (
                        <EmptyCard title="No results yet" text="The final ranking hasn't been published yet." />
                    )}
                </Section>

                <AboutRules description={data.description} rules={data.rules} />

                {more.length > 0 && (
                    <Section title="More results">
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.moreList}>
                            {more.map((c) => (
                                <Pressable
                                    key={c._id}
                                    onPress={() => router.push(`/(main)/competition/past/${c._id}` as any)}
                                    style={({ pressed }) => [styles.moreCard, { width: moreCardWidth }, pressed && kit.pressed]}
                                    accessibilityRole="button"
                                    accessibilityLabel={c.title}
                                >
                                    <SafeImage
                                        defaultImage={PLACEHOLDER}
                                        imageUrl={resolveMediaUrl((c as any).image) || undefined}
                                        style={styles.moreImage}
                                        resizeMode="cover"
                                    />
                                    <View style={styles.moreBody}>
                                        <Text style={styles.moreTitle} numberOfLines={1}>
                                            {c.title}
                                        </Text>
                                        <Text style={kit.rowMeta} numberOfLines={1}>
                                            {c.winnerName ? `Won by ${c.winnerName}` : "Winner not announced"}
                                        </Text>
                                        <Text style={styles.morePrize}>{formatCoins(c.prizePool)}</Text>
                                    </View>
                                </Pressable>
                            ))}
                        </ScrollView>
                    </Section>
                )}
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    winner: {
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        marginHorizontal: 16,
        marginTop: 12,
        padding: 14,
        borderRadius: radius.md,
        backgroundColor: colors.card,
    },
    winnerRing: { padding: 2, borderRadius: 32, borderWidth: 2, borderColor: MEDAL[0] },
    winnerTag: { flexDirection: "row", alignItems: "center", gap: 4 },
    winnerTagText: { color: MEDAL[0], fontSize: 12, fontFamily: "Inter_600SemiBold" },
    winnerName: { color: colors.text, fontSize: 17, marginTop: 2, fontFamily: "Inter_700Bold" },

    moreList: { paddingHorizontal: 16, gap: 12 },
    moreCard: { borderRadius: radius.md, backgroundColor: colors.card, overflow: "hidden" },
    moreImage: { width: "100%", aspectRatio: 16 / 9 },
    moreBody: { padding: 12 },
    moreTitle: { color: colors.text, fontSize: 15, fontFamily: "Inter_700Bold" },
    morePrize: { color: colors.accent, fontSize: 14, marginTop: 6, fontFamily: "Inter_600SemiBold" },
});
