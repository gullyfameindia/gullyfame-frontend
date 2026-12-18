import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { displayCaption } from "@api/services/reelsService";
import { Bell, MessageCircle, Trophy } from "lucide-react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  Animated,
  Alert,
  AppState,
  Image,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import AsyncStorage from "@react-native-async-storage/async-storage";
import BottomNav from "@components/layout/BottomNav";
import DrawerMenu from "@components/layout/DrawerMenu";
import RoleBasedBanner from "@/components/home/RoleBasedBanner/RoleBasedBanner";
import { getUnreadNotificationCount } from "@/api/services/notificationIntegrationService";
import { getUnreadChatSummary } from "@/api/services/chatService";
import { socketChatService } from "@/api/services/socketChatService";
import { HomeIconSVG, ReelIconSVG, SearchIconSVG, UserIconSVG } from "@/icons";
import SafeImage from "@/components/SafeImage";
import HeroBannerCarousel from "@/components/home/HeroBannerCarousel/HeroBannerCarousel";
import { Skeleton, SkeletonList, SkeletonRoot } from "@/components/Skeleton/Skeleton";
import CategoriesCarousel from "@/components/home/CategoriesCarousel/CategoriesCarousel";
import { getAuthToken, getErrorMessage } from "@/api/client";
import { getCachedHomeScreen, getHomeScreen, HomeScreenData } from "@/api/services/homeService";
import { listReels, FeedReel, type ReelsPage } from "@/api/services/reelsService";
import { createFreshness } from "@/utils/freshness";
import type { Progress } from "@/api/services/userService";
import { resolveMediaUrl } from "@/utils/mediaUrl";
import { categoryIconKey } from "@/utils/categoryDisplay";
import { convertToFormattedString } from "@/utils/convertToFormattedString";
import { convertToFormattedPrize } from "@/utils/convertToFormattedPrize";
import { convertDateToDaysLeft } from "@/utils/convertDateToDaysLeft";
import { XP_AND_MISSIONS_ENABLED } from "@/config/features";
import { colors } from "@/theme/tokens";
import { BRAND_LOGO_RATIO } from "@/constants/brand";
import { useBrandLogo } from "@/contexts/BrandingContext";
import { joinedLabel } from "@/utils/joinedLabel";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { getMyCompetitions } from "@/api/services/competitionService";
import { useBottomNavSpace } from "@components/layout/bottomNavMetrics";
import { GestureDetector, ScrollView as GHScrollView } from "react-native-gesture-handler";
import { useTabSwipe } from "@components/layout/tabNavigation";
import { useAppText } from "@/hooks/useAppText";

const PLACEHOLDER = require("@assets/images/media-placeholder.png");
const HEADER_HEIGHT = 52;
const ACCENT = colors.accent;
const LIVE_RED = "#FF3B30";

/** "1 day left" / "5 days left"; non-numeric values pass through unchanged. */
const daysLeftLabel = (endDate: unknown) => {
  const days = convertDateToDaysLeft(endDate ? String(endDate) : "");
  return typeof days === "number" ? `${days} ${days === 1 ? "day" : "days"} left` : String(days ?? "");
};

type FeedTab = "trending" | "for-you" | "popular" | "saved";

const FEED_TABS: { id: FeedTab; label: string }[] = [
  { id: "trending", label: "Trending" },
  { id: "for-you", label: "For you" },
  { id: "popular", label: "Popular" },
  { id: "saved", label: "Saved" },
];

interface FeedCard {
  id: string;
  title: string;
  image: string;
  /** Not shown; the Popular tab sorts by it. */
  votes: number;
}

const reelToCard = (reel: FeedReel): FeedCard => ({
  id: reel._id,
  title: displayCaption(reel.caption) || reel.author?.username || "",
  image: reel.thumbnail_url || "",
  votes: reel.stats?.votes || 0,
});

/** Section title on the left, optional "See all" on the right. */
function SectionHeader({
  title,
  live,
  onSeeAll,
  testID,
}: {
  title: string;
  live?: boolean;
  onSeeAll?: () => void;
  testID?: string;
}) {
  return (
    <View style={s.sectionHeader}>
      <View style={s.sectionTitleRow}>
        {live ? <View style={s.liveDot} /> : null}
        <Text style={s.sectionTitle}>{title}</Text>
      </View>
      {onSeeAll ? (
        <TouchableOpacity onPress={onSeeAll} hitSlop={10} style={s.seeAll} testID={testID}>
          <Text style={s.seeAllText}>See all</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/** Competition card: 16:9 image with a status tag, title, one meta line and an action word. */
function CompetitionCard({
  image,
  title,
  tag,
  tagTone,
  prize,
  meta,
  action,
  onPress,
}: {
  image?: string;
  title: string;
  tag: string;
  tagTone: "live" | "plain";
  prize?: string;
  meta: string;
  action: string;
  onPress: () => void;
}) {
  const imageUrl = resolveMediaUrl(image) || undefined;
  // Remember which URL failed, so a new banner URL is tried again.
  const [failedUrl, setFailedUrl] = useState<string>();
  const showImage = Boolean(imageUrl) && failedUrl !== imageUrl;

  return (
    <TouchableOpacity style={s.compCard} activeOpacity={0.85} onPress={onPress} accessibilityRole="button">
      <View style={s.compImageWrap}>
        {showImage ? (
          <SafeImage
            style={s.compImage}
            imageUrl={imageUrl}
            defaultImage={PLACEHOLDER}
            resizeMode="cover"
            onError={() => setFailedUrl(imageUrl)}
          />
        ) : (
          // No banner (or it failed to load): a branded fallback instead of the brown placeholder,
          // which is the same colour as the page and made the card disappear.
          <View style={s.compFallback}>
            <Trophy size={34} color={ACCENT} strokeWidth={1.6} />
          </View>
        )}
        <View style={[s.tag, tagTone === "live" && s.tagLive]}>
          {tagTone === "live" ? <View style={s.tagDot} /> : null}
          <Text style={s.tagText}>{tag}</Text>
        </View>
        {prize ? (
          <View style={s.prize}>
            <Text style={s.prizeText}>{prize}</Text>
          </View>
        ) : null}
      </View>
      <View style={s.compBody}>
        <Text style={s.compTitle} numberOfLines={1}>
          {title}
        </Text>
        <View style={s.compFooter}>
          <Text style={s.compMeta} numberOfLines={1}>
            {meta}
          </Text>
          <Text style={s.compAction}>{action}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

// The last feed page Home loaded. Kept outside the component so coming back to Home (even after
// it was unmounted) reuses it for a minute instead of fetching 30 reels again; any change the app
// sends to the server (vote, save, post...) makes it stale at once. See utils/freshness.
const feedFreshness = createFreshness();
let lastFeedPage: ReelsPage | null = null;

export default function GullyFameHome() {
  const t = useAppText();
  const brandLogo = useBrandLogo();
  const [activeTab, setActiveTab] = useState("Home");
  const [unreadCount, setUnreadCount] = useState(0);
  // Conversations with unread messages: lights the message icon.
  const [unreadChats, setUnreadChats] = useState(0);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const openDrawer = useCallback(() => setDrawerVisible(true), []);
  const tabSwipe = useTabSwipe("Home", { onNeedLogin: openDrawer });
  const insets = useSafeAreaInsets();
  const bottomNavSpace = useBottomNavSpace();

  const [feedTab, setFeedTab] = useState<FeedTab>("trending");
  const [feedLoading, setFeedLoading] = useState(false);
  // Spinner only before the first feed load; later focuses refresh silently.
  const feedLoadedRef = useRef(false);

  const [categories, setCategories] = useState<any[]>([]);
  const [banners, setBanners] = useState<any[]>([]);
  const [trendingData, setTrendingData] = useState<FeedCard[]>([]);
  const [forYouData, setForYouData] = useState<FeedCard[]>([]);
  const [popularData, setPopularData] = useState<FeedCard[]>([]);
  const [savedData, setSavedData] = useState<FeedCard[]>([]);
  const [liveCompetitions, setLiveCompetitions] = useState<any[]>([]);
  const [pastCompetitions, setPastCompetitions] = useState<any[]>([]);
  const [upcomingCompetitions, setUpcomingCompetitions] = useState<any[]>([]);
  const [topCompetitors, setTopCompetitors] = useState<any[]>([]);

  // The header gets a solid background once the page has scrolled a little.
  const [scrollY] = useState(() => new Animated.Value(0));
  const headerFade = scrollY.interpolate({ inputRange: [0, 40], outputRange: [0, 1], extrapolate: "clamp" });

  const [homeError, setHomeError] = useState("");
  // False until the first home data (saved copy or server) arrives; sections show skeletons meanwhile.
  const [homeReady, setHomeReady] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [dailyMission, setDailyMission] = useState<{ target: number; current: number; completed: boolean } | null>(null);
  const [feedError, setFeedError] = useState("");

  const applyHome = useCallback((data: HomeScreenData) => {
    setCategories(
      data.categories.map((c) => ({ id: c.id, name: c.name, imageUrl: c.icon, icon: categoryIconKey(c.name) }))
    );
    setBanners(Array.isArray(data.banners) ? data.banners : []);
    setTrendingData(data.trending.map((t) => ({ id: t.id, title: t.title, image: t.image, votes: t.views })));
    setLiveCompetitions(data.liveCompetitions);
    setPastCompetitions(data.pastCompetitions);
    setUpcomingCompetitions(data.upcomingCompetitions);
    setTopCompetitors(data.topCompetitors);
    // Level card and daily mission are hidden while XP and missions are switched off.
    setProgress(XP_AND_MISSIONS_ENABLED ? data.progress : null);
    setDailyMission(XP_AND_MISSIONS_ENABLED ? data.dailyMission : null);
    setHomeReady(true);
  }, []);

  // The last home screen saved on this device shows first; the server copy replaces it.
  const homeLoadedRef = useRef(false);
  useEffect(() => {
    getCachedHomeScreen().then((cached) => {
      if (cached && !homeLoadedRef.current) applyHome(cached);
    });
  }, [applyHome]);

  // GET /user/homeScreen feeds every section of this screen in one call.
  const loadHome = useCallback(async () => {
    setHomeError("");
    try {
      const data = await getHomeScreen({ reuseRecent: true });
      homeLoadedRef.current = true;
      applyHome(data);
    } catch (error) {
      setHomeError(getErrorMessage(error));
      setHomeReady(true);
    }
  }, [applyHome]);

  // Feed tabs come from GET /reels: For You = newest, Popular = most voted of the
  // latest reels, Saved = the ones the user saved (is_saved).
  const loadFeed = useCallback(async () => {
    const reuse = lastFeedPage && feedFreshness.isFresh() ? lastFeedPage : null;
    if (!feedLoadedRef.current && !reuse) setFeedLoading(true);
    setFeedError("");
    try {
      let page: ReelsPage;
      if (reuse) {
        page = reuse;
      } else {
        const startedAt = feedFreshness.start();
        page = await listReels(null, 30);
        lastFeedPage = page;
        feedFreshness.loaded(startedAt);
      }
      const cards = page.reels.map(reelToCard);
      setForYouData(cards.slice(0, 10));
      setPopularData([...cards].sort((a, b) => b.votes - a.votes).slice(0, 10));
      setSavedData(page.reels.filter((r) => r.user_interactions?.is_saved).map(reelToCard));
    } catch (error) {
      setFeedError(getErrorMessage(error));
    } finally {
      feedLoadedRef.current = true;
      setFeedLoading(false);
    }
  }, []);

  const refreshUnreadChats = useCallback(async () => {
    try {
      if (!(await getAuthToken())) {
        setUnreadChats(0);
        return;
      }
      const summary = await getUnreadChatSummary();
      setUnreadChats(summary.chats);
    } catch {
      // Offline or an older server without the count: keep what is shown.
    }
  }, []);

  // Bell and message icon badges, refreshed together.
  const refreshUnreadCount = useCallback(async () => {
    refreshUnreadChats();
    const result = await getUnreadNotificationCount();
    if (result.success && result.data) setUnreadCount(result.data.count);
  }, [refreshUnreadChats]);

  // A message arriving over the live chat connection lights the icon at once (no 30 s wait).
  // The count itself comes from the server, so muted and archived chats stay dark.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = socketChatService.onMessage(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(refreshUnreadChats, 600);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [refreshUnreadChats]);

  // Competitions this account joined, so a count that is only you reads "Only you so far"
  // (the home data has counts, not who joined). Guests and errors leave it empty.
  const [myCompetitionIds, setMyCompetitionIds] = useState<Set<string>>(() => new Set());
  const loadMyCompetitions = useCallback(async () => {
    try {
      const mine = await getMyCompetitions(1, 50);
      const ids = new Set((mine.competitions || []).filter((c) => c.status !== "ENDED").map((c) => String(c._id)));
      setMyCompetitionIds((prev) => (prev.size === ids.size && [...ids].every((id) => prev.has(id)) ? prev : ids));
    } catch {
      // Not signed in or offline: counts show without the "you" part.
    }
  }, []);

  // Joined counts change as other people join: re-read them while Home is on show. Only the
  // competition rows are replaced, so banners and carousels don't jump.
  useLiveRefresh(
    useCallback(async () => {
      const [data] = await Promise.all([getHomeScreen(), loadMyCompetitions()]);
      setLiveCompetitions(data.liveCompetitions);
      setUpcomingCompetitions(data.upcomingCompetitions);
      setPastCompetitions(data.pastCompetitions);
    }, [loadMyCompetitions]),
    30000
  );

  useFocusEffect(
    useCallback(() => {
      loadHome();
      loadMyCompetitions();
      loadFeed();
      refreshUnreadCount();
    }, [loadHome, loadMyCompetitions, loadFeed, refreshUnreadCount])
  );

  // Poll the unread badge only while this screen is focused AND the app is in the foreground.
  useFocusEffect(
    useCallback(() => {
      let pollInterval: ReturnType<typeof setInterval> | null = null;
      const start = () => {
        if (!pollInterval) pollInterval = setInterval(refreshUnreadCount, 30000);
      };
      const stop = () => {
        if (pollInterval) {
          clearInterval(pollInterval);
          pollInterval = null;
        }
      };
      if (AppState.currentState === "active") start();
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") {
          refreshUnreadCount();
          start();
        } else {
          stop();
        }
      });
      return () => {
        stop();
        subscription.remove();
      };
    }, [refreshUnreadCount])
  );

  const openReel = (reelId: string) =>
    router.push({ pathname: "/(main)/reel", params: { startReelId: reelId } } as any);

  const feedData = useMemo(
    () =>
      feedTab === "trending"
        ? trendingData
        : feedTab === "for-you"
          ? forYouData
          : feedTab === "popular"
            ? popularData
            : savedData,
    [feedTab, trendingData, forYouData, popularData, savedData]
  );

  const tabs = [
    { name: "Home", icon: HomeIconSVG, label: "" },
    { name: "Reel", icon: ReelIconSVG, label: "GullyReel" },
    { name: "Upload", icon: null, label: "UPLOAD" },
    { name: "Search", icon: SearchIconSVG, label: "" },
    { name: "MyFame", icon: UserIconSVG, label: "" },
  ];

  const checkAuthAndNavigate = async (route: string, requiresParticipant: boolean = false) => {
    try {
      if (!(await getAuthToken())) {
        setDrawerVisible(true);
        return;
      }
      if (requiresParticipant) {
        const role = await AsyncStorage.getItem("userRole");
        if (role !== "participant" && role !== "participants") {
          Alert.alert(
            "Participants only",
            "Switch your account role to participant to submit entries. Fans can still follow and vote!"
          );
          return;
        }
      }
      router.push(route as any);
    } catch {
      setDrawerVisible(true);
    }
  };

  const homeSections = [
    { id: "hero" },
    { id: "progress" },
    { id: "categories" },
    { id: "feed" },
    { id: "live" },
    { id: "upcoming" },
    { id: "past" },
    { id: "top_competitors" },
    { id: "role_banner" },
  ];

  const renderFeed = () => {
    if (feedLoading || !homeReady) {
      return (
        <SkeletonRoot style={s.reelRow}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={s.reelCard}>
              <Skeleton width={REEL_W} height={REEL_H} radius={12} />
              <Skeleton width="80%" height={12} radius={4} style={{ marginTop: 8 }} />
            </View>
          ))}
        </SkeletonRoot>
      );
    }
    if (feedTab !== "trending" && feedError) {
      return (
        <TouchableOpacity onPress={loadFeed} style={s.retry}>
          <Text style={s.muted}>{feedError}</Text>
          <Text style={s.accentText}>Tap to retry</Text>
        </TouchableOpacity>
      );
    }
    if (!feedData.length) {
      const saved = feedTab === "saved";
      return (
        <View style={s.empty} testID="home-feed-empty">
          <Text style={s.emptyTitle}>{saved ? t("home.saved.emptyTitle") : t("home.feed.emptyTitle")}</Text>
          <Text style={s.emptyText}>
            {saved ? t("home.saved.emptyText") : t("home.feed.emptyText")}
          </Text>
          <TouchableOpacity
            style={s.emptyButton}
            onPress={() => (saved ? router.push("/(main)/reel" as any) : checkAuthAndNavigate("/(main)/camera"))}
            activeOpacity={0.8}
            testID="home-feed-empty-action"
          >
            <Text style={s.emptyButtonText}>{saved ? "Watch reels" : "Upload a reel"}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <GHScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.reelRow} nestedScrollEnabled>
        {feedData.map((reel, index) => (
          <TouchableOpacity
            key={reel.id || index}
            style={s.reelCard}
            onPress={() => openReel(reel.id)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={reel.title || "Open reel"}
          >
            <View style={s.reelThumb}>
              <SafeImage
                style={StyleSheet.absoluteFill}
                imageUrl={resolveMediaUrl(reel.image) || undefined}
                defaultImage={PLACEHOLDER}
                resizeMode="cover"
              />
            </View>
            <Text style={s.reelTitle} numberOfLines={2}>
              {reel.title}
            </Text>
          </TouchableOpacity>
        ))}
      </GHScrollView>
    );
  };

  const competitionSkeleton = (
    <View style={s.section}>
      <SkeletonRoot style={{ paddingHorizontal: 16, gap: 12 }}>
        <Skeleton width={160} height={18} radius={5} />
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Skeleton width={COMP_W} height={COMP_IMG_H} radius={12} />
          <Skeleton width={COMP_W} height={COMP_IMG_H} radius={12} />
        </View>
      </SkeletonRoot>
    </View>
  );

  const renderSection = ({ item }: { item: { id: string } }) => {
    if (!homeReady) {
      switch (item.id) {
        case "categories":
          return (
            <SkeletonRoot style={{ paddingHorizontal: 16, marginBottom: 28, gap: 12 }}>
              <Skeleton width={110} height={18} radius={5} />
              <View style={{ flexDirection: "row", gap: 14 }}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <View key={i} style={{ alignItems: "center", gap: 6 }}>
                    <Skeleton width={60} height={60} radius={30} />
                    <Skeleton width={48} height={10} radius={4} />
                  </View>
                ))}
              </View>
            </SkeletonRoot>
          );
        case "live":
        case "upcoming":
        case "past":
          return item.id === "live" ? competitionSkeleton : null;
        case "top_competitors":
          return (
            <View style={[s.section, { paddingHorizontal: 16 }]}>
              <Skeleton width={130} height={18} radius={5} />
              <SkeletonList rows={3} />
            </View>
          );
        default:
          break;
      }
    }

    switch (item.id) {
      case "hero":
        return homeReady ? (
          <HeroBannerCarousel categories={categories} banners={banners} />
        ) : (
          <SkeletonRoot style={{ paddingHorizontal: 16, marginBottom: 24 }}>
            <Skeleton height={196} radius={16} />
          </SkeletonRoot>
        );

      case "categories":
        return <CategoriesCarousel categories={categories} />;

      case "feed":
        return (
          <View style={s.section}>
            <View style={s.feedHeader}>
              <Text style={s.sectionTitle}>{t("home.reels.title")}</Text>
              <View style={s.tabs} accessibilityRole="tablist">
                {FEED_TABS.map((tab) => {
                  const selected = feedTab === tab.id;
                  return (
                    <TouchableOpacity
                      key={tab.id}
                      onPress={() => setFeedTab(tab.id)}
                      testID={`home-feed-tab-${tab.id}`}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      hitSlop={{ top: 8, bottom: 8 }}
                      style={s.tab}
                    >
                      <Text style={[s.tabText, selected && s.tabTextOn]}>{tab.label}</Text>
                      <View style={[s.tabLine, selected && s.tabLineOn]} />
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
            {renderFeed()}
          </View>
        );

      case "live":
        if (!liveCompetitions.length) return null;
        return (
          <View style={s.section}>
            <SectionHeader
              title={t("home.live.title")}
              live
              onSeeAll={() => checkAuthAndNavigate("/(main)/competitions/live")}
              testID="home-live-view-all"
            />
            <GHScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.hRow} nestedScrollEnabled>
              {liveCompetitions.map((comp) => (
                <CompetitionCard
                  key={`live-${comp.id}`}
                  image={comp.image}
                  title={comp.title}
                  tag="LIVE"
                  tagTone="live"
                  prize={convertToFormattedPrize(comp.prize)}
                  meta={`${daysLeftLabel(comp.endDate)} · ${joinedLabel(Number(comp.participants ?? 0), { joinedByMe: myCompetitionIds.has(String(comp.id)) })}`}
                  action="Vote"
                  onPress={() => router.push(`/(main)/competition/live/${comp.id}` as any)}
                />
              ))}
            </GHScrollView>
          </View>
        );

      case "upcoming":
        // Always shown; with nothing scheduled it says so instead of disappearing.
        return (
          <View style={s.section}>
            <SectionHeader
              title={t("home.upcoming.title")}
              onSeeAll={upcomingCompetitions.length ? () => checkAuthAndNavigate("/(main)/competitions/upcoming") : undefined}
              testID="home-upcoming-view-all"
            />
            {!upcomingCompetitions.length ? (
              <View style={s.empty} testID="home-upcoming-coming-soon">
                <Text style={s.emptyTitle}>{t("home.upcoming.emptyTitle")}</Text>
                <Text style={s.emptyText}>{t("home.upcoming.emptyText")}</Text>
              </View>
            ) : (
              <GHScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.hRow} nestedScrollEnabled>
                {upcomingCompetitions.map((comp) => (
                  <CompetitionCard
                    key={`upcoming-${comp.id}`}
                    image={comp.image}
                    title={comp.title}
                    tag="Soon"
                    tagTone="plain"
                    prize={comp.prize ? convertToFormattedPrize(comp.prize) : undefined}
                    meta={`${daysLeftLabel(comp.endDate)} · ${joinedLabel(Number(comp.participants ?? 0), { joinedByMe: myCompetitionIds.has(String(comp.id)) })}`}
                    action="Join"
                    onPress={() => router.push(`/(main)/competition/upcoming/${comp.id}` as any)}
                  />
                ))}
              </GHScrollView>
            )}
          </View>
        );

      case "past":
        if (!pastCompetitions.length) return null;
        return (
          <View style={s.section}>
            <SectionHeader
              title={t("home.results.title")}
              onSeeAll={() => checkAuthAndNavigate("/(main)/competitions/past")}
              testID="home-past-view-all"
            />
            <GHScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.hRow} nestedScrollEnabled>
              {pastCompetitions.map((comp) => (
                <CompetitionCard
                  key={`past-${comp.id}`}
                  image={comp.image}
                  title={comp.title}
                  tag="Ended"
                  tagTone="plain"
                  meta={
                    comp.winner
                      ? `Won by ${comp.winner}`
                      : `${convertToFormattedString(Number(comp.views ?? 0))} views`
                  }
                  action="Results"
                  onPress={() => router.push(`/(main)/competition/past/${comp.id}` as any)}
                />
              ))}
            </GHScrollView>
          </View>
        );

      case "progress":
        if (homeError) {
          return (
            <TouchableOpacity onPress={loadHome} style={[s.card, s.retry]}>
              <Text style={s.muted}>{homeError}</Text>
              <Text style={s.accentText}>Tap to retry</Text>
            </TouchableOpacity>
          );
        }
        if (!progress && !dailyMission) return null;
        return (
          <View style={s.card}>
            {progress ? (
              <>
                <View style={s.cardRow}>
                  <Text style={s.cardTitle}>
                    {progress.levelTitle} · Level {progress.level}
                  </Text>
                  <Text style={s.accentText}>{progress.streakCount}-day streak</Text>
                </View>
                <View style={s.track}>
                  <View
                    style={[
                      s.fill,
                      { width: `${Math.min(100, Math.round((progress.xpIntoLevel / progress.xpPerLevel) * 100))}%` },
                    ]}
                  />
                </View>
                <Text style={s.muted}>
                  {progress.xpToNextLevel} XP to Level {progress.level + 1}
                </Text>
              </>
            ) : null}
            {dailyMission
              ? (() => {
                  const done = Math.min(dailyMission.current, dailyMission.target);
                  const pct = dailyMission.target > 0 ? Math.round((done / dailyMission.target) * 100) : 0;
                  return (
                    <View style={progress ? s.missionSplit : undefined} testID="home-daily-mission">
                      <View style={s.cardRow}>
                        <Text style={s.cardTitle}>Vote on {dailyMission.target} videos today</Text>
                        <Text style={s.muted}>
                          {dailyMission.completed ? "Done" : `${done}/${dailyMission.target}`}
                        </Text>
                      </View>
                      <View style={s.track}>
                        <View style={[s.fill, { width: `${pct}%` }]} />
                      </View>
                    </View>
                  );
                })()
              : null}
          </View>
        );

      case "top_competitors":
        if (!topCompetitors.length) return null;
        return (
          <View style={s.section}>
            <SectionHeader title={t("home.hallOfFame.title")} />
            <Text style={s.sectionSub}>Most points across all Gully Fame competitions.</Text>
            <View style={s.board}>
              {topCompetitors.slice(0, 5).map((competitor, i) => (
                <View key={`top-${competitor.rank}`} style={[s.boardRow, i > 0 && s.boardRowLine]}>
                  <Text style={[s.boardRank, competitor.rank === 1 && { color: ACCENT }]}>{competitor.rank}</Text>
                  <SafeImage
                    style={s.boardAvatar}
                    imageUrl={resolveMediaUrl(competitor.image) || undefined}
                    defaultImage={PLACEHOLDER}
                  />
                  <Text style={s.boardName} numberOfLines={1}>
                    {competitor.name}
                  </Text>
                  <Text style={s.boardPoints}>
                    {convertToFormattedString(Number(competitor.points ?? 0))} pts
                  </Text>
                </View>
              ))}
            </View>
          </View>
        );

      case "role_banner":
        return (
          <View style={{ marginBottom: 40 }}>
            {homeReady ? (
              <RoleBasedBanner />
            ) : (
              <SkeletonRoot style={{ paddingHorizontal: 16 }}>
                <Skeleton height={76} radius={14} />
              </SkeletonRoot>
            )}
          </View>
        );

      default:
        return null;
    }
  };

  return (
    <GestureDetector gesture={tabSwipe}>
    <View style={s.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <View style={[s.header, { paddingTop: insets.top, height: insets.top + HEADER_HEIGHT }]} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: headerFade }]} pointerEvents="none">
          <LinearGradient
            colors={[colors.page, colors.page, "rgba(60, 38, 16, 0)"]}
            locations={[0, 0.85, 1]}
            style={[StyleSheet.absoluteFill, { bottom: -12 }]}
          />
        </Animated.View>
        <Image source={brandLogo} style={s.logo} resizeMode="contain" accessibilityLabel="Gully Fame" />
        <View style={s.headerIcons}>
          <TouchableOpacity
            style={s.headerIcon}
            onPress={() => checkAuthAndNavigate("/(main)/settings/notifications")}
            testID="home-sticky-notifications"
            accessibilityRole="button"
            accessibilityLabel={unreadCount > 0 ? "Notifications, unread" : "Notifications"}
            hitSlop={4}
          >
            <Bell size={23} color="#FFFFFF" strokeWidth={1.8} />
            {unreadCount > 0 && <View style={s.unreadDot} />}
          </TouchableOpacity>
          <TouchableOpacity
            style={s.headerIcon}
            onPress={() => checkAuthAndNavigate("/(main)/inbox")}
            testID="home-sticky-inbox"
            accessibilityRole="button"
            accessibilityLabel={unreadChats > 0 ? `Messages, ${unreadChats} unread` : "Messages"}
            hitSlop={4}
          >
            <MessageCircle size={23} color="#FFFFFF" strokeWidth={1.8} />
            {unreadChats > 0 && (
              <View style={s.countBadge} testID="home-inbox-unread">
                <Text style={s.countBadgeText}>{unreadChats > 9 ? "9+" : unreadChats}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <Animated.FlatList
        data={homeSections}
        keyExtractor={(item) => item.id}
        renderItem={renderSection}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + HEADER_HEIGHT + 4, paddingBottom: bottomNavSpace }}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: true,
        })}
      />

      <BottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        tabs={tabs}
        onOpenDrawer={() => setDrawerVisible(true)}
      />
      <DrawerMenu visible={drawerVisible} onClose={() => setDrawerVisible(false)} />
    </View>
    </GestureDetector>
  );
}

const REEL_W = 120;
const REEL_H = 213;
const COMP_W = 264;
const COMP_IMG_H = 148;

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.page },

  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  logo: { width: 36 * BRAND_LOGO_RATIO, height: 36 },
  headerIcons: { flexDirection: "row", alignItems: "center", gap: 4 },
  headerIcon: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  unreadDot: {
    position: "absolute",
    top: 8,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: LIVE_RED,
    borderWidth: 1.5,
    borderColor: colors.page,
  },

  countBadge: {
    position: "absolute",
    top: 3,
    right: 1,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: LIVE_RED,
    borderWidth: 1.5,
    borderColor: colors.page,
    alignItems: "center",
    justifyContent: "center",
  },
  countBadgeText: { color: "#FFFFFF", fontSize: 10, lineHeight: 12, fontFamily: "Inter_700Bold" },

  section: { marginBottom: 28 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sectionTitle: { color: colors.text, fontSize: 17, fontFamily: "Inter_600SemiBold" },
  sectionSub: {
    color: colors.textMuted,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    paddingHorizontal: 16,
    marginTop: -6,
    marginBottom: 12,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: LIVE_RED },
  seeAll: { flexDirection: "row", alignItems: "center", gap: 2 },
  seeAllText: { color: colors.textMuted, fontSize: 13, fontFamily: "Inter_500Medium" },
  hRow: { paddingHorizontal: 16, gap: 12, flexDirection: "row" },
  // Reels sit closer together than the wider competition and category cards.
  reelRow: { paddingHorizontal: 16, gap: 6, flexDirection: "row" },

  feedHeader: { paddingHorizontal: 16, marginBottom: 12 },
  tabs: { flexDirection: "row", gap: 20, marginTop: 10 },
  tab: { alignItems: "center" },
  tabText: { color: colors.textMuted, fontSize: 14, fontFamily: "Inter_500Medium", paddingBottom: 6 },
  tabTextOn: { color: colors.text, fontFamily: "Inter_600SemiBold" },
  tabLine: { height: 2, borderRadius: 1, alignSelf: "stretch", backgroundColor: "transparent" },
  tabLineOn: { backgroundColor: ACCENT },

  reelCard: { width: REEL_W },
  reelThumb: {
    width: REEL_W,
    height: REEL_H,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: colors.card,
  },
  reelTitle: { color: colors.textBody, fontSize: 12, lineHeight: 16, fontFamily: "Inter_500Medium", marginTop: 6 },

  // Framed card (near-black with a faint gold edge) so it stands out from the brown page.
  compCard: {
    width: COMP_W,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  compImageWrap: {
    width: "100%",
    height: COMP_IMG_H,
    overflow: "hidden",
    backgroundColor: colors.field,
  },
  compImage: { width: "100%", height: "100%" },
  compFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.field,
  },
  compBody: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 },
  tag: {
    position: "absolute",
    top: 8,
    left: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    height: 20,
    borderRadius: 4,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  tagLive: { backgroundColor: LIVE_RED },
  tagDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: "#FFFFFF" },
  tagText: { color: "#FFFFFF", fontSize: 10, fontFamily: "Inter_700Bold", letterSpacing: 0.4 },
  prize: {
    position: "absolute",
    right: 8,
    bottom: 8,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 11,
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.65)",
  },
  prizeText: { color: ACCENT, fontSize: 12, fontFamily: "Inter_600SemiBold" },
  compTitle: { color: colors.text, fontSize: 14, fontFamily: "Inter_600SemiBold" },
  compFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 4 },
  compMeta: { flex: 1, color: colors.textMuted, fontSize: 12, fontFamily: "Inter_400Regular" },
  compAction: { color: ACCENT, fontSize: 13, fontFamily: "Inter_600SemiBold" },

  board: { marginHorizontal: 16, borderRadius: 14, backgroundColor: colors.card, paddingHorizontal: 14 },
  boardRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  boardRowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.08)" },
  boardRank: { width: 18, color: colors.textMuted, fontSize: 14, fontFamily: "Inter_700Bold", textAlign: "center" },
  boardAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.field },
  boardName: { flex: 1, color: colors.text, fontSize: 14, fontFamily: "Inter_500Medium" },
  boardPoints: { color: colors.textBody, fontSize: 13, fontFamily: "Inter_600SemiBold" },

  empty: { marginHorizontal: 16, padding: 16, borderRadius: 14, backgroundColor: colors.card },
  emptyTitle: { color: colors.text, fontSize: 15, fontFamily: "Inter_600SemiBold" },
  emptyText: { color: colors.textMuted, fontSize: 13, lineHeight: 18, marginTop: 2, fontFamily: "Inter_400Regular" },
  emptyButton: {
    alignSelf: "flex-start",
    marginTop: 12,
    paddingHorizontal: 14,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    backgroundColor: ACCENT,
  },
  emptyButtonText: { color: "#1A1A1A", fontSize: 13, fontFamily: "Inter_600SemiBold" },

  card: { marginHorizontal: 16, marginBottom: 24, padding: 16, borderRadius: 14, backgroundColor: colors.card },
  cardRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  cardTitle: { color: colors.text, fontSize: 14, fontFamily: "Inter_600SemiBold" },
  track: { height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.1)", overflow: "hidden", marginBottom: 6 },
  fill: { height: 6, borderRadius: 3, backgroundColor: ACCENT },
  missionSplit: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.08)",
  },
  retry: { alignItems: "center", paddingVertical: 24, gap: 6 },
  muted: { color: colors.textMuted, fontSize: 13, fontFamily: "Inter_400Regular" },
  accentText: { color: ACCENT, fontSize: 13, fontFamily: "Inter_500Medium" },
});
