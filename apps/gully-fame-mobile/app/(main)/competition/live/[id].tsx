import { useState, useEffect, useCallback } from "react";
import { View, Text, ScrollView, StatusBar, StyleSheet } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { safeIdParam } from "@/utils/routeParams";
import { useUserRole } from "@/contexts/UserRoleContext";
import { getCompetitionDetails, getLeaderboard, joinCompetition, type LiveCompetitionDetails } from "@/api/services/competitionService";
import { getErrorMessage, type ApiError } from "@/api/client";
import CompetitionEntrySheet from "@/components/competition/CompetitionEntrySheet";
import { validateKycBeforeCompetition } from "@/utils/kycValidation";
import {
    classificationOf,
    getCompetitionEntry,
    saveCompetitionEntry,
    type CompetitionEntrySelection,
} from "@/utils/competitionEntry";
import { openCompetition } from "@/utils/openCompetition";
import {
    AboutRules,
    ActionButton,
    Banner,
    BOTTOM_BAR_SPACE,
    BottomBar,
    DetailHeader,
    EmptyCard,
    LoadState,
    RankList,
    Screen,
    Section,
    Stats,
    TitleBlock,
    compact,
    dateRange,
    shareCompetition,
    timeUntil,
    type RankEntry,
} from "@/components/competition/CompetitionKit";
import { colors } from "@/theme/tokens";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { formatCoins } from "@/utils/convertToFormattedPrize";

/**
 * A live competition (GET /competitions/:id, LIVE shape, plus the first leaderboard page):
 * time left, key numbers, the live top 10, rules, and Vote / Enter at the bottom.
 */

type Live = LiveCompetitionDetails & {
    image?: string;
    rules?: string;
    category?: string;
    sponsorId?: { name?: string } | string;
};

export default function LiveCompetitionScreen() {
    const params = useLocalSearchParams();
    const competitionId = safeIdParam(params.id);
    const { role, isLoading } = useUserRole();

    const [data, setData] = useState<Live | null>(null);
    const [board, setBoard] = useState<RankEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [entrySheetVisible, setEntrySheetVisible] = useState(false);
    const [entry, setEntry] = useState<CompetitionEntrySelection | null>(null);
    // Read once per visit for the "time gone" bar.
    const [openedAt] = useState(() => Date.now());

    // `quiet`: the live refresh below; keeps the screen as is and ignores errors.
    const fetchData = useCallback(async (quiet?: unknown) => {
        if (!competitionId) return;
        const isQuiet = quiet === true;
        if (!isQuiet) {
            setLoading(true);
            setLoadError("");
        }
        try {
            const [details, page] = await Promise.all([
                getCompetitionDetails(competitionId),
                getLeaderboard(competitionId, 1, 10),
            ]);
            if (details.status !== "LIVE") {
                // It has ended or not started yet: show the right screen.
                openCompetition(competitionId, details.status);
                return;
            }
            setData(details as Live);
            setBoard(
                page.leaderboard.slice(0, 10).map((r) => ({
                    id: r.id,
                    rank: r.rank,
                    name: r.name || "Participant",
                    photo: r.profilePictureUrl,
                    votes: r.points ?? r.votes ?? 0,
                    isMe: !!r.isCurrentUser,
                }))
            );
        } catch (err) {
            if (!isQuiet) setLoadError(getErrorMessage(err));
        } finally {
            if (!isQuiet) setLoading(false);
        }
    }, [competitionId]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Leaderboard and entries update while the screen is open.
    useLiveRefresh(useCallback(() => fetchData(true), [fetchData]), undefined, !!data);

    // The entries of this competition, in the reel player.
    const watchAndVote = () => router.push({ pathname: "/(main)/reel", params: { competitionId } } as any);

    // Entering needs a Category (required): the sheet checks it,
    // joins, and remembers it so the reel posted from the camera is linked automatically.
    const startEntry = async () => {
        if (!(await validateKycBeforeCompetition())) return;
        setEntry(await getCompetitionEntry(competitionId));
        setEntrySheetVisible(true);
    };

    const joinAndRecord = async ({ selection }: { selection: CompetitionEntrySelection }) => {
        try {
            await joinCompetition(competitionId);
        } catch (error) {
            if ((error as ApiError)?.key !== "already_joined") throw error;
        }
        await saveCompetitionEntry(competitionId, selection);
        setEntrySheetVisible(false);
        router.push({
            pathname: "/(main)/camera",
            params: { competitionId, competitionName: data?.title || "" },
        } as any);
    };

    if (loading || !data) {
        return (
            <Screen>
                <StatusBar barStyle="light-content" backgroundColor={colors.page} />
                <DetailHeader title="Live competition" />
                <LoadState loading={loading} error={loadError} onRetry={fetchData} />
            </Screen>
        );
    }

    const sponsor = typeof data.sponsorId === "object" ? data.sponsorId?.name : undefined;
    const meta = [data.category || data.subtitle, sponsor ? `Presented by ${sponsor}` : "", dateRange(data.startDate, data.endDate)]
        .filter(Boolean)
        .join(" · ");
    const left = timeUntil(data.endDate);
    const startMs = data.startDate ? new Date(data.startDate).getTime() : 0;
    const endMs = data.endDate ? new Date(data.endDate).getTime() : 0;
    const elapsed =
        startMs && endMs && endMs > startMs ? Math.min(1, Math.max(0, (openedAt - startMs) / (endMs - startMs))) : 0;

    return (
        <Screen>
            <StatusBar barStyle="light-content" backgroundColor={colors.page} />
            <DetailHeader title="Live competition" onShare={() => shareCompetition(competitionId, data.title, "Vote in")} />

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: BOTTOM_BAR_SPACE + 24 }}>
                <Banner image={data.image} tone="live" />
                <TitleBlock title={data.title} meta={meta} />

                <View style={styles.timeCard}>
                    <View style={styles.timeRow}>
                        <Text style={styles.timeLabel}>{left ? "Voting closes in" : "Voting is closing"}</Text>
                        {!!left && <Text style={styles.timeValue}>{left}</Text>}
                    </View>
                    <View style={styles.track}>
                        <View style={[styles.trackFill, { width: `${Math.round(elapsed * 100)}%` }]} />
                    </View>
                </View>

                <Stats
                    items={[
                        { value: formatCoins(data.prizePool), label: "Prize pool", accent: true },
                        { value: "Free", label: "Entry fee" },
                        { value: compact(data.totalEntries), label: data.totalEntries === 1 ? "Entry" : "Entries" },
                    ]}
                />

                <Section
                    title="Leaderboard"
                    hint={board.length ? "Show all" : undefined}
                    onHint={() => router.push(`/(main)/leaderboard/${competitionId}` as any)}
                >
                    {board.length ? <RankList rows={board} /> : <EmptyCard title="No entries yet" text="Votes show up here as they come in." />}
                </Section>

                <AboutRules description={data.description} rules={data.rules} />
            </ScrollView>

            {!isLoading && (
                <BottomBar>
                    {role === "fan" ? (
                        <ActionButton label="Watch & vote" icon="play" onPress={watchAndVote} />
                    ) : data.is_current_user_entered ? (
                        <>
                            <ActionButton label="Voting locked" kind="disabled" icon="lock-closed-outline" />
                            <ActionButton label="View entries" icon="play" onPress={watchAndVote} />
                        </>
                    ) : (
                        <>
                            <ActionButton label="Vote" kind="secondary" icon="heart-outline" onPress={watchAndVote} />
                            <ActionButton label="Enter" icon="videocam" onPress={startEntry} />
                        </>
                    )}
                </BottomBar>
            )}

            <CompetitionEntrySheet
                visible={entrySheetVisible}
                onClose={() => setEntrySheetVisible(false)}
                competition={{ id: competitionId, title: data.title || "", classification: classificationOf(data) }}
                initialSelection={entry}
                onConfirm={joinAndRecord}
            />
        </Screen>
    );
}

const styles = StyleSheet.create({
    timeCard: { marginHorizontal: 16, marginTop: 16, padding: 14, borderRadius: 12, backgroundColor: colors.card },
    timeRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
    timeLabel: { color: colors.textBody, fontSize: 14, fontFamily: "Inter_400Regular" },
    timeValue: { color: colors.text, fontSize: 16, fontFamily: "Inter_600SemiBold" },
    track: { height: 4, borderRadius: 2, backgroundColor: colors.line, marginTop: 10, overflow: "hidden" },
    trackFill: { height: 4, borderRadius: 2, backgroundColor: colors.accent },
});
