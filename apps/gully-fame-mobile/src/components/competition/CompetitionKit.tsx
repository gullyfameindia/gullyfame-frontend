import { useState, type ReactNode } from "react";
import {
    View,
    Text,
    Image,
    Pressable,
    Share,
    StyleSheet,
    LayoutAnimation,
    ActivityIndicator,
    type ImageSourcePropType,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { safeBack } from "@/utils/safeBack";
import { openOwnProfile } from "@/utils/openProfile";
import { resolveMediaUrl } from "@/utils/mediaUrl";
import { SkeletonDetail } from "@/components/Skeleton/Skeleton";
import { colors, radius } from "@/theme/tokens";

/**
 * Shared pieces for the competition screens (live, upcoming, results and the see-all lists),
 * so they read as one product: plain cards, one accent, sentence-case labels, no glows.
 */

export const PLACEHOLDER = require("@assets/images/media-placeholder.png");
const AVATAR = require("@assets/images/default-avatar.png");
export const MEDAL = ["#F5C542", "#C9CED6", "#D08A4E"];
export const LIVE_RED = "#FF4D4D";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/* ---------- formatting ---------- */

export const shortDate = (s?: string | null) => {
    if (!s) return "";
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? "" : `${MONTHS[d.getMonth()]} ${d.getDate()}`;
};

export const dateRange = (start?: string | null, end?: string | null) => {
    const a = shortDate(start);
    const b = shortDate(end);
    if (!a && !b) return "";
    const year = end ? new Date(end).getFullYear() : NaN;
    return `${a}${a && b ? " – " : ""}${b}${Number.isNaN(year) ? "" : `, ${year}`}`;
};

export const compact = (n?: number) => {
    const v = n || 0;
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
    if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
    return String(v);
};

export const rupees = (n?: number) => `₹${(n || 0).toLocaleString("en-IN")}`;
export const votesLabel = (n = 0) => `${compact(n)} ${n === 1 ? "vote" : "votes"}`;
export const entryLabel = (fee?: number) => (fee ? rupees(fee) : "Free");

/** "3 days", "5 hrs", "12 mins", or "" once the date has passed. */
export const timeUntil = (date?: string | null) => {
    if (!date) return "";
    const diff = new Date(date).getTime() - Date.now();
    if (!(diff > 0)) return "";
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(mins / 60);
    const days = Math.floor(hours / 24);
    if (days > 0) return `${days} ${days === 1 ? "day" : "days"}`;
    if (hours > 0) return `${hours} ${hours === 1 ? "hr" : "hrs"}`;
    return `${Math.max(1, mins)} ${mins === 1 ? "min" : "mins"}`;
};

/* ---------- actions ---------- */

export const openProfile = (id?: string) => {
    if (!id) return;
    router.push({ pathname: "/(main)/profile/[id]", params: { id, userId: id } });
};

export const shareCompetition = async (id: string, title?: string, verb = "Check out") => {
    try {
        await Share.share({
            message: `${verb} "${title || "this competition"}" on Gully Fame: https://gullyfame.com/competition/${id}`,
        });
    } catch {
        // sheet closed
    }
};

/* ---------- building blocks ---------- */

export function Screen({ children }: { children: ReactNode }) {
    return <View style={kit.container}>{children}</View>;
}

export function DetailHeader({
    title,
    onShare,
    action,
}: {
    title: string;
    onShare?: () => void;
    /** Right-side icon instead of Share. */
    action?: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void };
}) {
    const insets = useSafeAreaInsets();
    return (
        <View style={[kit.header, { paddingTop: insets.top }]}>
            <Pressable
                onPress={() => safeBack("/(main)/home")}
                hitSlop={10}
                style={kit.headerBtn}
                accessibilityRole="button"
                accessibilityLabel="Go back"
            >
                <Ionicons name="arrow-back" size={24} color={colors.text} />
            </Pressable>
            <Text style={kit.headerTitle} numberOfLines={1}>
                {title}
            </Text>
            {action ? (
                <Pressable onPress={action.onPress} hitSlop={10} style={kit.headerBtn} accessibilityRole="button" accessibilityLabel={action.label}>
                    <Ionicons name={action.icon} size={22} color={colors.text} />
                </Pressable>
            ) : onShare ? (
                <Pressable onPress={onShare} hitSlop={10} style={kit.headerBtn} accessibilityRole="button" accessibilityLabel="Share">
                    <Ionicons name="share-social-outline" size={22} color={colors.text} />
                </Pressable>
            ) : (
                <View style={kit.headerBtn} />
            )}
        </View>
    );
}

/** Loading skeleton, or the error with a retry button. */
export function LoadState({ loading, error, onRetry }: { loading: boolean; error: string; onRetry: () => void }) {
    return (
        <View style={kit.center}>
            {loading ? (
                <SkeletonDetail style={{ alignSelf: "stretch" }} />
            ) : (
                <>
                    <Text style={kit.emptyText}>{error || "Competition not found."}</Text>
                    <Pressable onPress={onRetry} style={kit.retry} accessibilityRole="button">
                        <Text style={kit.retryText}>Try again</Text>
                    </Pressable>
                </>
            )}
        </View>
    );
}

export type Tone = "live" | "upcoming" | "ended";

export function StatusTag({ tone, label }: { tone: Tone; label?: string }) {
    const text = label ?? (tone === "live" ? "Live" : tone === "upcoming" ? "Upcoming" : "Ended");
    return (
        <View style={kit.tag}>
            {tone === "live" && <View style={kit.tagDot} />}
            <Text style={kit.tagText}>{text}</Text>
        </View>
    );
}

export function Banner({ image, tone }: { image?: string | null; tone: Tone }) {
    const uri = resolveMediaUrl(image || "");
    return (
        <View style={kit.bannerWrap}>
            <Image source={uri ? { uri } : PLACEHOLDER} defaultSource={PLACEHOLDER} style={kit.fill} resizeMode="cover" />
            <LinearGradient colors={["rgba(20,13,8,0)", "rgba(20,13,8,0.55)"]} style={kit.bannerShade} />
            <View style={kit.bannerTag}>
                <StatusTag tone={tone} />
            </View>
        </View>
    );
}

export function TitleBlock({ title, meta }: { title: string; meta?: string }) {
    return (
        <View style={kit.titleBlock}>
            <Text style={kit.title}>{title}</Text>
            {!!meta && <Text style={kit.subtitle}>{meta}</Text>}
        </View>
    );
}

export function Stats({ items }: { items: { value: string; label: string; accent?: boolean }[] }) {
    return (
        <View style={kit.stats}>
            {items.map((it, i) => (
                <View key={it.label} style={kit.statWrap}>
                    {i > 0 && <View style={kit.statDivider} />}
                    <View style={kit.stat}>
                        <Text style={[kit.statValue, it.accent && { color: colors.accent }]} numberOfLines={1}>
                            {it.value}
                        </Text>
                        <Text style={kit.statLabel}>{it.label}</Text>
                    </View>
                </View>
            ))}
        </View>
    );
}

export function Section({ title, hint, onHint, children }: { title: string; hint?: string; onHint?: () => void; children: ReactNode }) {
    return (
        <View style={kit.section}>
            <View style={kit.sectionHead}>
                <Text style={kit.sectionTitle}>{title}</Text>
                {!!hint &&
                    (onHint ? (
                        <Pressable onPress={onHint} hitSlop={8} style={kit.hintRow} accessibilityRole="button">
                            <Text style={kit.hintLink}>{hint}</Text>
                        </Pressable>
                    ) : (
                        <Text style={kit.sectionHint}>{hint}</Text>
                    ))}
            </View>
            {children}
        </View>
    );
}

const AVATAR_TINTS = [
    { bg: "#3F2C12", fg: "#F5C46A" },
    { bg: "#45281D", fg: "#F0A88C" },
];

/** Photo when there is one; otherwise the person's initials on a warm tint (or the default picture with no name). */
export function Avatar({ uri, size, name, index = 0 }: { uri?: string; size: number; name?: string; index?: number }) {
    const [failed, setFailed] = useState(false);
    const initials = (name || "")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? "")
        .join("");
    if ((!uri || failed) && initials) {
        const tint = AVATAR_TINTS[index % AVATAR_TINTS.length];
        return (
            <View
                style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tint.bg, alignItems: "center", justifyContent: "center" }}
            >
                <Text style={{ color: tint.fg, fontSize: Math.round(size * 0.35), fontFamily: "Inter_700Bold" }}>{initials}</Text>
            </View>
        );
    }
    const src: ImageSourcePropType = uri && !failed ? { uri } : AVATAR;
    return (
        <Image
            source={src}
            defaultSource={AVATAR}
            onError={() => setFailed(true)}
            style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.field }}
        />
    );
}

export interface RankEntry {
    id: string;
    rank: number;
    name: string;
    photo?: string;
    votes?: number;
    prize?: number;
    isMe?: boolean;
}

/** One ranked person: number (gold/silver/bronze for the top three), photo, name, votes, prize. */
export function RankRow({ row, last }: { row: RankEntry; last?: boolean }) {
    const medal = row.rank <= 3 ? MEDAL[row.rank - 1] : undefined;
    return (
        <Pressable
            onPress={() => (row.isMe ? openOwnProfile() : openProfile(row.id))}
            style={({ pressed }) => [kit.row, !last && kit.rowDivider, row.isMe && kit.rowMe, pressed && kit.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Rank ${row.rank}, ${row.name}, ${votesLabel(row.votes)}`}
        >
            <Text style={[kit.rank, medal ? { color: medal } : null]}>{row.rank}</Text>
            <Avatar uri={resolveMediaUrl(row.photo || "") || undefined} size={40} name={row.name} index={row.rank - 1} />
            <View style={kit.rowBody}>
                <Text style={kit.rowName} numberOfLines={1}>
                    {row.name || "Participant"}
                    {row.isMe ? <Text style={kit.meTag}>  You</Text> : null}
                </Text>
                <Text style={kit.rowMeta}>{votesLabel(row.votes)}</Text>
            </View>
            {!!row.prize && <Text style={kit.rowPrize}>{rupees(row.prize)}</Text>}
        </Pressable>
    );
}

export function RankList({ rows }: { rows: RankEntry[] }) {
    return (
        <View style={kit.card}>
            {rows.map((row, i) => (
                <RankRow key={`${row.rank}-${row.id}`} row={row} last={i === rows.length - 1} />
            ))}
        </View>
    );
}

export function EmptyCard({ text }: { text: string }) {
    return (
        <View style={[kit.card, kit.emptyCard]}>
            <Text style={kit.emptyText}>{text}</Text>
        </View>
    );
}

/** Folding "About & rules": the description, one numbered rule per line, and the rules page link. */
export function AboutRules({ description, rules }: { description?: string; rules?: string }) {
    const [open, setOpen] = useState(false);
    const lines = (rules || "")
        .split("\n")
        .map((r) => r.trim())
        .filter(Boolean);
    const toggle = () => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setOpen((o) => !o);
    };
    return (
        <View style={kit.section}>
            <Pressable
                onPress={toggle}
                style={({ pressed }) => [kit.card, kit.detailsHead, pressed && kit.pressed]}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
            >
                <Text style={kit.detailsTitle}>About & rules</Text>
                <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} />
            </Pressable>
            {open && (
                <View style={kit.detailsBody}>
                    {!!description && <Text style={kit.bodyText}>{description}</Text>}
                    {lines.length > 0 && (
                        <View style={{ marginTop: description ? 14 : 0, gap: 8 }}>
                            {lines.map((rule, i) => (
                                <View key={i} style={kit.ruleRow}>
                                    <Text style={kit.ruleNum}>{i + 1}.</Text>
                                    <Text style={[kit.bodyText, { flex: 1 }]}>{rule}</Text>
                                </View>
                            ))}
                        </View>
                    )}
                    <Pressable
                        onPress={() => router.push("/(main)/competition-rules" as any)}
                        style={kit.rulesLink}
                        accessibilityRole="link"
                        accessibilityLabel="Read the competition rules"
                    >
                        <Text style={kit.rulesLinkText}>Read the full competition rules</Text>
                        <Ionicons name="chevron-forward" size={14} color={colors.accent} />
                    </Pressable>
                </View>
            )}
        </View>
    );
}

/** Fixed bottom bar for the page's main actions. */
export function BottomBar({ children }: { children: ReactNode }) {
    const insets = useSafeAreaInsets();
    return <View style={[kit.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>{children}</View>;
}

export const BOTTOM_BAR_SPACE = 96;

type ButtonKind = "primary" | "secondary" | "disabled";

export function ActionButton({
    label,
    onPress,
    kind = "primary",
    busy,
    icon,
}: {
    label: string;
    onPress?: () => void;
    kind?: ButtonKind;
    busy?: boolean;
    icon?: keyof typeof Ionicons.glyphMap;
}) {
    const disabled = kind === "disabled" || busy || !onPress;
    const fg = kind === "primary" ? colors.page : kind === "secondary" ? colors.text : colors.textMuted;
    return (
        <Pressable
            onPress={onPress}
            disabled={disabled}
            style={({ pressed }) => [kit.btn, kit[`btn_${kind}`], pressed && !disabled && kit.pressed]}
            accessibilityRole="button"
            accessibilityState={{ disabled, busy }}
        >
            {busy ? (
                <ActivityIndicator color={fg} />
            ) : (
                <>
                    {icon && <Ionicons name={icon} size={18} color={fg} />}
                    <Text style={[kit.btnText, { color: fg }]} numberOfLines={1}>
                        {label}
                    </Text>
                </>
            )}
        </Pressable>
    );
}

/* ---------- styles ---------- */

export const kit = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.page },
    center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
    fill: { width: "100%", height: "100%" },
    pressed: { opacity: 0.7 },

    header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, backgroundColor: colors.page },
    headerBtn: { width: 44, height: 52, alignItems: "center", justifyContent: "center" },
    headerTitle: { flex: 1, textAlign: "center", color: colors.text, fontSize: 17, fontFamily: "Inter_600SemiBold" },

    tag: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        alignSelf: "flex-start",
        backgroundColor: "rgba(0,0,0,0.72)",
        borderRadius: radius.pill,
        paddingHorizontal: 10,
        height: 24,
    },
    tagDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: LIVE_RED },
    tagText: { color: colors.text, fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase", fontFamily: "Inter_700Bold" },

    bannerWrap: {
        marginHorizontal: 16,
        marginTop: 4,
        borderRadius: radius.md,
        overflow: "hidden",
        aspectRatio: 16 / 9,
        backgroundColor: colors.card,
    },
    bannerShade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "45%" },
    bannerTag: { position: "absolute", left: 12, bottom: 12 },

    titleBlock: { paddingHorizontal: 16, paddingTop: 16 },
    title: { color: colors.text, fontSize: 24, lineHeight: 30, letterSpacing: -0.4, fontFamily: "Inter_700Bold" },
    subtitle: { color: colors.textMuted, fontSize: 13, marginTop: 4, fontFamily: "Inter_400Regular" },

    stats: { flexDirection: "row", marginHorizontal: 16, marginTop: 16, paddingVertical: 14, borderRadius: radius.md, backgroundColor: colors.card },
    statWrap: { flex: 1, flexDirection: "row" },
    stat: { flex: 1, alignItems: "center", paddingHorizontal: 4 },
    statDivider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginVertical: 2 },
    statValue: { color: colors.text, fontSize: 18, fontFamily: "Inter_700Bold" },
    statLabel: { color: colors.textMuted, fontSize: 12, marginTop: 2, fontFamily: "Inter_400Regular" },

    section: { marginTop: 24 },
    sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, marginBottom: 10 },
    sectionTitle: { color: colors.text, fontSize: 20, letterSpacing: -0.3, fontFamily: "Inter_700Bold" },
    sectionHint: { color: colors.textMuted, fontSize: 13, fontFamily: "Inter_400Regular" },
    hintRow: { flexDirection: "row", alignItems: "center", gap: 2 },
    hintLink: { color: colors.textMuted, fontSize: 13, fontFamily: "Inter_600SemiBold" },
    card: { marginHorizontal: 16, borderRadius: radius.md, backgroundColor: colors.card, overflow: "hidden" },

    row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
    rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
    rowMe: { backgroundColor: colors.accentSoft },
    rank: { width: 22, textAlign: "center", color: colors.textMuted, fontSize: 15, fontFamily: "Inter_700Bold" },
    rowBody: { flex: 1, minWidth: 0 },
    rowName: { color: colors.text, fontSize: 15, fontFamily: "Inter_600SemiBold" },
    meTag: { color: colors.accent, fontSize: 13, fontFamily: "Inter_600SemiBold" },
    rowMeta: { color: colors.textMuted, fontSize: 13, marginTop: 2, fontFamily: "Inter_400Regular" },
    rowPrize: { color: colors.accent, fontSize: 14, fontFamily: "Inter_600SemiBold" },

    emptyCard: { padding: 20, alignItems: "center" },
    emptyText: { color: colors.textBody, fontSize: 14, textAlign: "center", fontFamily: "Inter_400Regular" },
    retry: { marginTop: 16, paddingHorizontal: 20, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
    retryText: { color: colors.accent, fontSize: 15, fontFamily: "Inter_600SemiBold" },

    detailsHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 14 },
    detailsTitle: { color: colors.text, fontSize: 15, fontFamily: "Inter_500Medium" },
    detailsBody: { paddingHorizontal: 18, paddingTop: 12 },
    bodyText: { color: colors.textBody, fontSize: 14, lineHeight: 21, fontFamily: "Inter_400Regular" },
    ruleRow: { flexDirection: "row", gap: 8 },
    ruleNum: { color: colors.textMuted, fontSize: 14, lineHeight: 21, minWidth: 18, fontFamily: "Inter_500Medium" },
    rulesLink: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 14, alignSelf: "flex-start" },
    rulesLinkText: { color: colors.accent, fontSize: 14, fontFamily: "Inter_600SemiBold" },

    bottomBar: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        flexDirection: "row",
        gap: 10,
        paddingHorizontal: 16,
        paddingTop: 12,
        backgroundColor: colors.page,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.cardBorder,
    },
    btn: { flex: 1, height: 50, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 12 },
    btn_primary: { backgroundColor: colors.accent },
    btn_secondary: { backgroundColor: colors.field },
    btn_disabled: { backgroundColor: colors.card },
    btnText: { fontSize: 16, fontFamily: "Inter_700Bold" },
});
