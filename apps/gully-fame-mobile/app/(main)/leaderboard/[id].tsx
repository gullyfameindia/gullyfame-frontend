import { useState, useEffect, useCallback } from "react";
import { View, Text, FlatList, StatusBar, StyleSheet, ActivityIndicator } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { safeIdParam } from "@/utils/routeParams";
import { getLeaderboard, type LeaderboardRow } from "@/api/services/competitionService";
import { getErrorMessage } from "@/api/client";
import { toastError } from "@/components/ui/Toast";
import {
    DetailHeader,
    LoadState,
    RankRow,
    Screen,
    kit,
    type RankEntry,
} from "@/components/competition/CompetitionKit";
import { colors, radius } from "@/theme/tokens";
import EmptyState from "@/components/ui/EmptyState";

/** Full ranking of one competition: GET /competitions/:id/leaderboard?page&limit, 20 per page. */

const toEntry = (r: LeaderboardRow): RankEntry => ({
    id: r.id,
    rank: r.rank,
    name: r.name || "Participant",
    photo: r.profilePictureUrl,
    votes: r.points ?? r.votes ?? 0,
    isMe: !!r.isCurrentUser,
});

export default function LeaderboardScreen() {
    const params = useLocalSearchParams();
    const competitionId = safeIdParam(params.id);
    const insets = useSafeAreaInsets();

    const [rows, setRows] = useState<RankEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);

    const loadPage = useCallback(
        async (next: number) => {
            const res = await getLeaderboard(competitionId, next, 20);
            const mapped = res.leaderboard.map(toEntry);
            setRows((prev) => (next === 1 ? mapped : [...prev, ...mapped]));
            setPage(next);
            setHasMore(res.hasMore);
        },
        [competitionId]
    );

    const initialLoad = useCallback(async () => {
        if (!competitionId) {
            setLoading(false);
            setLoadError("This leaderboard can't be found.");
            return;
        }
        setLoading(true);
        setLoadError("");
        try {
            await loadPage(1);
        } catch (error) {
            setLoadError(getErrorMessage(error));
        } finally {
            setLoading(false);
        }
    }, [competitionId, loadPage]);

    useEffect(() => {
        initialLoad();
    }, [initialLoad]);

    const loadMore = async () => {
        if (loadingMore || !hasMore) return;
        setLoadingMore(true);
        try {
            await loadPage(page + 1);
        } catch (error) {
            toastError(getErrorMessage(error));
        } finally {
            setLoadingMore(false);
        }
    };

    const header = (
        <DetailHeader
            title="Leaderboard"
            action={{ icon: "gift-outline", label: "Invite friends", onPress: () => router.push("/(main)/invite-friend" as any) }}
        />
    );

    if (loading || loadError) {
        return (
            <Screen>
                <StatusBar barStyle="light-content" backgroundColor={colors.page} />
                {header}
                <LoadState loading={loading} error={loadError} onRetry={initialLoad} />
            </Screen>
        );
    }

    return (
        <Screen>
            <StatusBar barStyle="light-content" backgroundColor={colors.page} />
            {header}
            <FlatList
                data={rows}
                keyExtractor={(r) => `${r.rank}-${r.id}`}
                contentContainerStyle={{ paddingTop: 4, paddingBottom: insets.bottom + 24 }}
                ListHeaderComponent={<Text style={styles.caption}>Ranked by votes. Updates as people vote.</Text>}
                ListEmptyComponent={<EmptyState icon="trophy-outline" title="No rankings yet" text="Entries show up here once people start voting." />}
                renderItem={({ item, index }) => (
                    <View
                        style={[
                            styles.cell,
                            index === 0 && styles.first,
                            index === rows.length - 1 && styles.last,
                        ]}
                    >
                        <RankRow row={item} last={index === rows.length - 1} />
                    </View>
                )}
                onEndReached={loadMore}
                onEndReachedThreshold={0.4}
                ListFooterComponent={
                    loadingMore ? <ActivityIndicator color={colors.accent} style={{ marginTop: 16 }} /> : null
                }
            />
        </Screen>
    );
}

const styles = StyleSheet.create({
    caption: { ...StyleSheet.flatten(kit.sectionHint), paddingHorizontal: 16, marginBottom: 10 },
    cell: { marginHorizontal: 16, backgroundColor: colors.card, overflow: "hidden" },
    first: { borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
    last: { borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md },
});
