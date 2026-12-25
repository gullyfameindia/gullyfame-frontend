import { useState, useEffect, useCallback } from "react";
import { View, Text, ScrollView, StatusBar, StyleSheet } from "react-native";
import { useLocalSearchParams } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { safeIdParam } from "@/utils/routeParams";
import { getCompetitionDetails, joinCompetition, type UpcomingCompetitionDetails } from "@/api/services/competitionService";
import { getErrorMessage } from "@/api/client";
import { openCompetition } from "@/utils/openCompetition";
import { validateKycBeforeCompetition } from "@/utils/kycValidation";
import { toastSuccess } from "@/components/ui/Toast";
import CompetitionEntrySheet from "@/components/competition/CompetitionEntrySheet";
import {
    classificationOf,
    getCompetitionEntry,
    saveCompetitionEntry,
    selectionLabel,
    type CompetitionEntrySelection,
} from "@/utils/competitionEntry";
import {
    AboutRules,
    ActionButton,
    Banner,
    BOTTOM_BAR_SPACE,
    BottomBar,
    DetailHeader,
    LoadState,
    Screen,
    Stats,
    TitleBlock,
    compact,
    dateRange,
    shareCompetition,
} from "@/components/competition/CompetitionKit";
import { colors, radius } from "@/theme/tokens";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { formatCoins } from "@/utils/convertToFormattedPrize";

/**
 * An upcoming competition (GET /competitions/:id, UPCOMING shape): countdown to the start,
 * key numbers, rules, and Register at the bottom (POST /competitions/:id/join).
 */

type Upcoming = UpcomingCompetitionDetails & { image?: string; rules?: string; category?: string };

function Countdown({ target }: { target: string }) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(t);
    }, []);
    const diff = Math.max(0, new Date(target).getTime() - now);
    const parts = [
        { v: Math.floor(diff / 86_400_000), l: "days" },
        { v: Math.floor((diff % 86_400_000) / 3_600_000), l: "hours" },
        { v: Math.floor((diff % 3_600_000) / 60_000), l: "min" },
        { v: Math.floor((diff % 60_000) / 1000), l: "sec" },
    ];
    return (
        <View style={styles.countCard}>
            <Text style={styles.countTitle}>Starts in</Text>
            <View style={styles.countRow}>
                {parts.map((p) => (
                    <View key={p.l} style={styles.countCell}>
                        <Text style={styles.countValue}>{String(p.v).padStart(2, "0")}</Text>
                        <Text style={styles.countLabel}>{p.l}</Text>
                    </View>
                ))}
            </View>
        </View>
    );
}

/** "Registered", saying when the viewer is the one (or one of those) counted. */
const registeredLabel = (count: number, mine: boolean) =>
    !count ? "Registered · be first" : mine ? (count === 1 ? "Registered · only you" : "Registered · incl. you") : "Registered";

export default function UpcomingCompetitionScreen() {
    const params = useLocalSearchParams();
    const competitionId = safeIdParam(params.id);

    const [data, setData] = useState<Upcoming | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [joining, setJoining] = useState(false);
    const [entrySheetVisible, setEntrySheetVisible] = useState(false);
    const [entry, setEntry] = useState<CompetitionEntrySelection | null>(null);
    // Competitions are for Participant accounts only; fans see a notice instead of Register.
    const [isFan, setIsFan] = useState(false);

    useEffect(() => {
        AsyncStorage.getItem("userRole")
            .then((role) => setIsFan(role === "fan"))
            .catch(() => undefined);
    }, []);

    useEffect(() => {
        if (competitionId) getCompetitionEntry(competitionId).then(setEntry);
    }, [competitionId]);

    // `quiet`: the live refresh below; keeps the screen as is and ignores errors.
    const fetchData = useCallback(async (quiet?: unknown) => {
        if (!competitionId) return;
        const isQuiet = quiet === true;
        if (!isQuiet) {
            setLoading(true);
            setLoadError("");
        }
        try {
            const details = await getCompetitionDetails(competitionId);
            if (details.status !== "UPCOMING") {
                openCompetition(competitionId, details.status);
                return;
            }
            setData(details as Upcoming);
        } catch (err) {
            if (!isQuiet) setLoadError(getErrorMessage(err));
        } finally {
            if (!isQuiet) setLoading(false);
        }
    }, [competitionId]);

    // Registered count updates while the screen is open (other people registering).
    useLiveRefresh(useCallback(() => fetchData(true), [fetchData]), undefined, !!data);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const register = async () => {
        if (joining) return;
        if (!(await validateKycBeforeCompetition())) return;
        setEntrySheetVisible(true);
    };

    // POST /competitions/:id/join registers the user (no payment is taken by the backend).
    // Runs after the sheet has checked the category; errors show in the sheet.
    const joinWithEntry = async ({ selection }: { selection: CompetitionEntrySelection }) => {
        setJoining(true);
        try {
            const result = await joinCompetition(competitionId);
            await saveCompetitionEntry(competitionId, selection);
            setEntry(selection);
            setData((prev) =>
                prev ? { ...prev, is_current_user_joined: true, totalParticipantsJoined: result.participantsCount } : prev
            );
            setEntrySheetVisible(false);
            toastSuccess("You're registered! We'll remind you when it goes live.");
        } finally {
            setJoining(false);
        }
    };

    if (loading || !data) {
        return (
            <Screen>
                <StatusBar barStyle="light-content" backgroundColor={colors.page} />
                <DetailHeader title="Upcoming" />
                <LoadState loading={loading} error={loadError} onRetry={fetchData} />
            </Screen>
        );
    }

    const meta = [data.category || data.subtitle, dateRange(data.startDate, data.endDate)].filter(Boolean).join(" · ");

    return (
        <Screen>
            <StatusBar barStyle="light-content" backgroundColor={colors.page} />
            <DetailHeader title="Upcoming" onShare={() => shareCompetition(competitionId, data.title, "Join me in")} />

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: BOTTOM_BAR_SPACE + 24 }}>
                <Banner image={data.image} tone="upcoming" />
                <TitleBlock title={data.title} meta={meta} />

                {!!data.startDate && <Countdown target={data.startDate} />}

                <Stats
                    items={[
                        { value: formatCoins(data.prizePool), label: "Prize pool", accent: true },
                        { value: "Free", label: "Entry fee" },
                        {
                            value: compact(data.totalParticipantsJoined),
                            label: registeredLabel(data.totalParticipantsJoined, data.is_current_user_joined),
                        },
                    ]}
                />

                <AboutRules description={data.description} rules={data.rules} />
            </ScrollView>

            <BottomBar>
                {data.is_current_user_joined ? (
                    <ActionButton
                        label={entry ? `Registered · ${selectionLabel(entry)}` : "You're registered"}
                        kind="disabled"
                        icon="checkmark-circle"
                    />
                ) : isFan ? (
                    <ActionButton label="Participant accounts only" kind="disabled" icon="lock-closed-outline" />
                ) : (
                    <ActionButton label="Register" icon="add-circle-outline" onPress={register} busy={joining} />
                )}
            </BottomBar>

            <CompetitionEntrySheet
                visible={entrySheetVisible}
                onClose={() => setEntrySheetVisible(false)}
                competition={{ id: competitionId, title: data.title, classification: classificationOf(data) }}
                initialSelection={entry}
                onConfirm={joinWithEntry}
            />
        </Screen>
    );
}

const styles = StyleSheet.create({
    countCard: { marginHorizontal: 16, marginTop: 16, padding: 14, borderRadius: radius.md, backgroundColor: colors.card },
    countTitle: { color: colors.textBody, fontSize: 14, fontFamily: "Inter_400Regular" },
    countRow: { flexDirection: "row", marginTop: 8 },
    countCell: { flex: 1, alignItems: "center" },
    countValue: { color: colors.text, fontSize: 24, fontFamily: "Inter_700Bold", fontVariant: ["tabular-nums"] },
    countLabel: { color: colors.textMuted, fontSize: 12, marginTop: 2, fontFamily: "Inter_400Regular" },
});
