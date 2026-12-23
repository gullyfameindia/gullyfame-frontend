import { useState, useEffect, useRef, useCallback } from "react"; // add useMemo back with the categories section
import { Ionicons } from "@expo/vector-icons";
// import { MaterialCommunityIcons } from "@expo/vector-icons"; // used by the hidden categories section
// import { TALENT_CATEGORIES } from "@/constants/talentCategories"; // used by the hidden categories section
import { getHomeScreen, getCachedHomeScreen, type HomeScreenData } from "@/api/services/homeService";
import KeyboardAvoidingScreen from "@/components/KeyboardAvoidingScreen";
import {
  View,
  StyleSheet,
  TextInput,
  FlatList,
  Image,
  TouchableOpacity,
  Text,
  ScrollView,
  Keyboard,
  useWindowDimensions,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BottomNav from "@components/layout/BottomNav";
import DrawerMenu from "@components/layout/DrawerMenu";
import UserAvatar from "@/components/UserAvatar";
import { HomeIconSVG, ReelIconSVG, SearchIconSVG, UserIconSVG } from "@/icons";
import { formatCount } from "@/utils/mediaUrl";
import { useRouter } from "expo-router";
import { safeBack } from "@/utils/safeBack";
import {
  searchAll,
  searchUsersPage,
  searchCompetitionsPage,
  searchReelsPage,
  normalizeCompetitionStatus,
  SearchPage,
} from "@/api/services/searchService";
import { toggleFollowUser } from "@/api/services/userService";
import { followUpdateEmitter } from "@/utils/followEmitter";
import { getErrorMessage } from "@/api/client";
import { openUserProfile } from "@/utils/openProfile";
import { openCompetition } from "@/utils/openCompetition";
import { toastError } from "@/components/ui/Toast";
import { Skeleton, SkeletonList, SkeletonRoot } from "@/components/Skeleton/Skeleton";
import { convertToFormattedPrize } from "@/utils/convertToFormattedPrize";
import { colors } from "@/theme/tokens";
import { joinedLabel } from "@/utils/joinedLabel";
import { useBottomNavSpace } from "@components/layout/bottomNavMetrics";
import { GestureDetector } from "react-native-gesture-handler";
import { useTabSwipe } from "@components/layout/tabNavigation";

const ACCENT = colors.accent;
const GRID_SIDE = 16;
const GRID_GAP = 6;

type SearchType = "all" | "users" | "competitions" | "reels";
const SEARCH_TABS: { id: SearchType; label: string }[] = [
  { id: "all", label: "All" },
  { id: "users", label: "Stars" },
  { id: "competitions", label: "Competitions" },
  { id: "reels", label: "Reels" },
];

type RecentItem =
  | { type: "query"; text: string }
  | { type: "user"; id: string; username: string; name?: string; avatar?: string; followers?: number };

const HISTORY_KEY = "searchHistory";
const HISTORY_LIMIT = 20;
const RECENT_COLLAPSED = 8;

const recentKey = (item: RecentItem) =>
  item.type === "user" ? `user:${item.id}` : `query:${item.text.trim().toLowerCase()}`;

// Older builds stored plain strings, one per keystroke ("A", "Adm", "Admi", "Admin").
// Keep each legacy string only if no other entry extends it.
const normalizeHistory = (raw: any): RecentItem[] => {
  if (!Array.isArray(raw)) return [];
  const items: RecentItem[] = raw
    .map((entry: any): RecentItem | null => {
      if (typeof entry === "string") return entry.trim() ? { type: "query", text: entry.trim() } : null;
      if (entry?.type === "query" && typeof entry.text === "string" && entry.text.trim()) return entry;
      if (entry?.type === "user" && entry.id && entry.username) return entry;
      return null;
    })
    .filter(Boolean) as RecentItem[];
  const queries = items.filter((i) => i.type === "query").map((i) => (i as any).text.toLowerCase());
  const seen = new Set<string>();
  return items
    .filter((i) => {
      if (i.type === "query") {
        const t = i.text.toLowerCase();
        if (queries.some((q) => q !== t && q.startsWith(t))) return false;
      }
      const k = recentKey(i);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, HISTORY_LIMIT);
};

const EMPTY_RESULTS = {
  top_users: [],
  top_competitions: [],
  top_reels: [],
  results: [],
  hasMore: false,
  page: 1,
};

const fetchTypedPage = (type: string, q: string, page: number): Promise<SearchPage<any>> =>
  type === "users"
    ? searchUsersPage(q, page)
    : type === "competitions"
      ? searchCompetitionsPage(q, page)
      : searchReelsPage(q, page);

const STATUS_LABEL = { LIVE: "Live", UPCOMING: "Upcoming", ENDED: "Ended", CANCELLED: "Cancelled" } as const;

const safeImageSource = (uri: any) => {
  if (!uri || typeof uri !== "string" || uri.endsWith(".mp4")) {
    return require("@assets/images/media-placeholder.png");
  }
  return { uri };
};



export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("Search");
  // Home data (categories and trending reels) shown on the empty search screen.
  const [home, setHome] = useState<HomeScreenData | null>(null);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const openDrawer = useCallback(() => setDrawerVisible(true), []);
  const tabSwipe = useTabSwipe("Search", { onNeedLogin: openDrawer });
  const [activeSearchType, setActiveSearchType] = useState<SearchType>("all");
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Only the newest search may write results; an older slow response is dropped.
  const searchRequestRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const [searchHistory, setSearchHistory] = useState<RecentItem[]>([]);
  const [showAllRecent, setShowAllRecent] = useState(false);
  // Recent searches are shown only while the search field is focused.
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchInputRef = useRef<TextInput>(null);
  const [searchResults, setSearchResults] = useState<any>(EMPTY_RESULTS);
  const [searchError, setSearchError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);

  const loadMoreResults = useCallback(async () => {
    // The ref is a synchronous lock: state would not update before a second
    // onEndReached event fired in the same frame.
    if (loadingMoreRef.current || loadingMore || !searchResults.hasMore || activeSearchType === "all") return;
    loadingMoreRef.current = true;
    const requestId = searchRequestRef.current;
    setLoadingMore(true);
    try {
      const next = (searchResults.page || 1) + 1;
      const page = await fetchTypedPage(activeSearchType, searchQuery.trim(), next);
      // The query or tab changed while this page was loading: drop it.
      if (requestId !== searchRequestRef.current) return;
      setSearchResults((prev: any) => ({
        ...prev,
        results: [...prev.results, ...page.results],
        hasMore: page.hasMore,
        page: next,
      }));
    } catch (error) {
      if (requestId === searchRequestRef.current) toastError(getErrorMessage(error));
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [loadingMore, searchResults.hasMore, searchResults.page, activeSearchType, searchQuery]);

  // Load search history on mount
  useEffect(() => {
    const loadSearchHistory = async () => {
      try {
        const history = await AsyncStorage.getItem(HISTORY_KEY);
        if (history) {
          const cleaned = normalizeHistory(JSON.parse(history));
          setSearchHistory(cleaned);
          AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(cleaned)).catch(() => undefined);
        }
      } catch { /* intentionally ignored */
      }
    };
    loadSearchHistory();
  }, []);

  // Show the cached home data at once, then refresh it (no request when Home loaded it in the last minute).
  useEffect(() => {
    let active = true;
    getCachedHomeScreen().then((cached) => {
      if (active && cached) setHome(cached);
    });
    getHomeScreen({ reuseRecent: true })
      .then((data) => {
        if (active) setHome(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const persistHistory = useCallback((updated: RecentItem[]) => {
    AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated)).catch(() => undefined);
  }, []);

  // Saved only on a committed search (keyboard submit, or opening a result), never per keystroke.
  const addToSearchHistory = useCallback((item: RecentItem) => {
    if (item.type === "query" && !item.text.trim()) return;
    setSearchHistory((prev) => {
      const key = recentKey(item);
      const updated = [item, ...prev.filter((p) => recentKey(p) !== key)].slice(0, HISTORY_LIMIT);
      persistHistory(updated);
      return updated;
    });
  }, [persistHistory]);

  const addQueryToHistory = useCallback(() => {
    const q = searchQuery.trim();
    if (q) addToSearchHistory({ type: "query", text: q });
  }, [searchQuery, addToSearchHistory]);

  const openUserFromSearch = useCallback((user: any) => {
    addToSearchHistory({
      type: "user",
      id: user._id,
      username: user.username,
      name: [user.first_name, user.last_name].filter(Boolean).join(" ") || undefined,
      avatar: user.profile_picture_url,
      followers: typeof user.followers_count === "number" ? user.followers_count : undefined,
    });
    openUserProfile({
      id: user._id,
      firstName: user.first_name,
      lastName: user.last_name,
      username: user.username,
      avatar: user.profile_picture_url,
    });
  }, [addToSearchHistory]);

  const removeRecent = useCallback((item: RecentItem) => {
    setSearchHistory((prev) => {
      const updated = prev.filter((p) => recentKey(p) !== recentKey(item));
      persistHistory(updated);
      return updated;
    });
  }, [persistHistory]);

  // Clears the query and keeps the field focused so the user can keep typing.
  const clearSearchQuery = useCallback(() => {
    setSearchQuery("");
    searchInputRef.current?.focus();
  }, []);

  // Android's back button closes the keyboard without blurring the field; blur it so the recent list
  // (which depends on focus) hides when the keyboard goes away.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidHide", () => searchInputRef.current?.blur());
    return () => sub.remove();
  }, []);

  const clearRecent = useCallback(() => {
    setSearchHistory([]);
    setShowAllRecent(false);
    persistHistory([]);
  }, [persistHistory]);

  // Room for the bottom nav under every list.
  const bottomNavHeight = useBottomNavSpace();
  const { width: screenWidth } = useWindowDimensions();
  const gridTile = Math.floor((screenWidth - GRID_SIDE * 2 - GRID_GAP * 2) / 3);

  // Follow state changed from this screen, by user id (the search response is not refetched).
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  const followBusy = useRef(new Set<string>());
  const [ownId, setOwnId] = useState<string | null>(null);
  useEffect(() => {
    AsyncStorage.getItem("userId").then(setOwnId).catch(() => undefined);
  }, []);
  const isFollowed = (user: any) => followed[user._id] ?? Boolean(user.is_followed_by_me);
  const onFollow = useCallback(async (user: any) => {
    const id = user._id;
    if (!id || followBusy.current.has(id)) return;
    followBusy.current.add(id);
    const previous = followed[id] ?? Boolean(user.is_followed_by_me);
    setFollowed((m) => ({ ...m, [id]: !previous }));
    const result = await toggleFollowUser(id);
    followBusy.current.delete(id);
    if (result.success) {
      const next = result.data ? result.data.following : !previous;
      setFollowed((m) => ({ ...m, [id]: next }));
      followUpdateEmitter.emit({ type: next ? "follow" : "unfollow", userId: id });
    } else {
      setFollowed((m) => ({ ...m, [id]: previous }));
      toastError(result.error || "Couldn't update follow. Try again.");
    }
  }, [followed]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Debounced search handler
  useEffect(() => {
    // Clear previous timeout
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // If query is empty, clear results immediately
    if (!searchQuery.trim()) {
      searchRequestRef.current++;
      setSearchResults(EMPTY_RESULTS);
      setSearchError("");
      setIsLoading(false);
      return;
    }

    // Set loading state immediately
    setIsLoading(true);

    // Debounce API call by 400ms. GET /search?q&type (typed searches are paginated).
    const requestId = ++searchRequestRef.current;
    debounceTimerRef.current = setTimeout(async () => {
      const q = searchQuery.trim();
      setSearchError("");
      try {
        if (activeSearchType === "all") {
          const data = await searchAll(q);
          if (requestId !== searchRequestRef.current) return;
          setSearchResults({ ...EMPTY_RESULTS, ...data });
        } else {
          const page = await fetchTypedPage(activeSearchType, q, 1);
          if (requestId !== searchRequestRef.current) return;
          setSearchResults({ ...EMPTY_RESULTS, results: page.results, hasMore: page.hasMore, page: 1 });
        }
      } catch (error) {
        if (requestId !== searchRequestRef.current) return;
        setSearchResults(EMPTY_RESULTS);
        setSearchError(getErrorMessage(error));
      } finally {
        if (requestId === searchRequestRef.current) setIsLoading(false);
      }
    }, 400);
  }, [searchQuery, activeSearchType]);

  // Categories are hidden on this screen for now (see the commented-out section below).
  // // The 12 talent categories, linked to the backend id when a name matches (same rule as the home carousel).
  // const suggestedCategories = useMemo(
  //   () =>
  //     TALENT_CATEGORIES.map((c) => {
  //       const match = (home?.categories || []).find((b) => {
  //         const n = String(b.name || "").trim().toLowerCase();
  //         return n === c.name.toLowerCase() || n === c.key;
  //       });
  //       return { key: c.key, id: match?.id ?? c.key, name: c.name, tagline: c.tagline, icon: c.icon };
  //     }),
  //   [home]
  // );

  const tabs = [
    { name: "Home", icon: HomeIconSVG, label: "" },
    { name: "Reel", icon: ReelIconSVG, label: "GullyReel" },
    { name: "Upload", icon: null, label: "UPLOAD" },
    { name: "Search", icon: SearchIconSVG, label: "" },
    { name: "MyFame", icon: UserIconSVG, label: "" },
  ];

  const hasQuery = searchQuery.trim() !== "";
  const allEmpty =
    searchResults.top_users.length === 0 &&
    searchResults.top_competitions.length === 0 &&
    searchResults.top_reels.length === 0;

  const openReelFromSearch = (id: string) => {
    if (hasQuery) addQueryToHistory();
    router.push({ pathname: "/(main)/reel", params: { startReelId: id } } as any);
  };

  const sectionHeader = (title: string, onSeeAll?: () => void) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {onSeeAll ? (
        <TouchableOpacity onPress={onSeeAll} hitSlop={10} style={styles.seeAll} accessibilityRole="button">
          <Text style={styles.seeAllText}>Show all</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );

  const renderUser = (user: any) => {
    const following = isFollowed(user);
    const subtitle = [
      [user.first_name, user.last_name].filter(Boolean).join(" "),
      typeof user.followers_count === "number" ? `${formatCount(user.followers_count)} followers` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <TouchableOpacity
        key={user._id}
        style={styles.row}
        activeOpacity={0.7}
        onPress={() => openUserFromSearch(user)}
      >
        <UserAvatar uri={user.profile_picture_url} name={user.username} style={styles.avatar} />
        <View style={styles.rowText}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {user.username}
          </Text>
          {subtitle ? (
            <Text style={styles.rowSub} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {user._id !== ownId ? (
          <TouchableOpacity
            style={[styles.follow, following && styles.following]}
            onPress={() => onFollow(user)}
            accessibilityRole="button"
            accessibilityLabel={following ? `Unfollow ${user.username}` : `Follow ${user.username}`}
          >
            <Text style={[styles.followText, following && styles.followingText]}>
              {following ? "Following" : "Follow"}
            </Text>
          </TouchableOpacity>
        ) : null}
      </TouchableOpacity>
    );
  };

  const renderCompetition = (comp: any) => {
    const status = normalizeCompetitionStatus(comp.status);
    const prize = typeof comp.prize === "number" && comp.prize > 0 ? convertToFormattedPrize(comp.prize) : "";
    const joined = typeof comp.participants === "number" ? joinedLabel(comp.participants, { ended: status === "ENDED" }) : "";
    return (
      <TouchableOpacity
        key={comp._id}
        style={styles.row}
        activeOpacity={0.7}
        onPress={() => {
          addQueryToHistory();
          openCompetition(comp._id, comp.status);
        }}
      >
        <Image source={safeImageSource(comp.image || comp.image_url)} style={styles.compThumb} />
        <View style={styles.rowText}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {comp.title}
          </Text>
          <View style={styles.compMeta}>
            <Text style={[styles.status, status === "LIVE" && styles.statusLive]}>{STATUS_LABEL[status]}</Text>
            {[prize, joined].filter(Boolean).map((t) => (
              <Text key={t} style={styles.rowSub}>
                {" · "}
                {t}
              </Text>
            ))}
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </TouchableOpacity>
    );
  };

  const renderTile = (id: string, image: any, views?: number) => (
    <TouchableOpacity
      key={id}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel="Open reel"
      style={[styles.tile, { width: gridTile, height: gridTile * 1.6 }]}
      onPress={() => openReelFromSearch(id)}
    >
      <Image source={safeImageSource(image)} style={styles.tileImage} />
      {typeof views === "number" && views > 0 ? (
        <View style={styles.tileViews}>
          <Ionicons name="play" size={11} color="#fff" />
          <Text style={styles.tileViewsText}>{formatCount(views)}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );

  const emptyText = (title: string, body: string) => (
    <View style={styles.emptyBox}>
      <Ionicons name="search" size={28} color={colors.textMuted} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
    </View>
  );

  const listFooter = loadingMore ? <SkeletonList rows={2} style={{ paddingHorizontal: 16 }} /> : null;
  const noResults = searchError
    ? emptyText("Search failed", searchError)
    : emptyText(`No results for "${searchQuery.trim()}"`, "Check the spelling or try another word.");

  return (
    // BottomNav sits outside KeyboardAvoidingScreen so the keyboard never pushes it up; it stays
    // anchored to the bottom of the screen (see BottomNav for the keyboard handling).
    <GestureDetector gesture={tabSwipe}>
    <View style={styles.container}>
      <KeyboardAvoidingScreen>
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <View style={styles.topRow}>
            <TouchableOpacity
              onPress={() => (router.canGoBack() ? safeBack("/(main)/home") : router.replace("/(main)" as any))}
              style={styles.back}
              hitSlop={{ top: 6, bottom: 6, left: 8, right: 4 }}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Ionicons name="chevron-back" size={26} color={colors.text} />
            </TouchableOpacity>
            <View style={[styles.field, isSearchFocused && styles.fieldFocused]}>
              <Ionicons name="search" size={18} color={colors.textMuted} />
              <TextInput
                ref={searchInputRef}
                style={styles.input}
                placeholder="Search stars, competitions, reels"
                testID="search-input"
                placeholderTextColor={colors.placeholder}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setIsSearchFocused(false)}
                returnKeyType="search"
                onSubmitEditing={addQueryToHistory}
                autoCorrect={false}
                autoCapitalize="none"
                numberOfLines={1}
              />
              {searchQuery.length > 0 ? (
                <TouchableOpacity
                  onPress={clearSearchQuery}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  testID="search-clear"
                >
                  <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {hasQuery ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.tabs}
              accessibilityRole="tablist"
            >
              {SEARCH_TABS.map((tab) => {
                const selected = activeSearchType === tab.id;
                return (
                  <TouchableOpacity
                    key={tab.id}
                    style={[styles.tab, selected && styles.tabOn]}
                    onPress={() => setActiveSearchType(tab.id)}
                    testID={`search-type-${tab.id}`}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.tabText, selected && styles.tabTextOn]}>{tab.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}
        </View>

        {isLoading ? (
          <SkeletonList rows={8} style={{ flex: 1, padding: 16 }} />
        ) : !hasQuery ? (
          // No query: recent searches (while typing), then categories and trending reels.
          <ScrollView
            style={styles.flex}
            contentContainerStyle={{ paddingBottom: bottomNavHeight }}
            showsVerticalScrollIndicator={false}
            // Taps on the recent list must reach their buttons instead of first dismissing the keyboard
            // (which would blur the field and hide the list before the tap lands).
            keyboardShouldPersistTaps="handled"
          >
            {isSearchFocused && searchHistory.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Recent</Text>
                  <TouchableOpacity
                    onPress={() =>
                      searchHistory.length > RECENT_COLLAPSED && !showAllRecent ? setShowAllRecent(true) : clearRecent()
                    }
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityRole="button"
                  >
                    <Text style={styles.seeAllText}>
                      {searchHistory.length > RECENT_COLLAPSED && !showAllRecent ? "See all" : "Clear all"}
                    </Text>
                  </TouchableOpacity>
                </View>
                {(showAllRecent ? searchHistory : searchHistory.slice(0, RECENT_COLLAPSED)).map((item) => {
                  const isUser = item.type === "user";
                  const title = isUser ? item.username : item.text;
                  const subtitle = isUser
                    ? [item.name, typeof item.followers === "number" ? `${formatCount(item.followers)} followers` : null]
                        .filter(Boolean)
                        .join(" · ")
                    : "";
                  return (
                    <TouchableOpacity
                      key={recentKey(item)}
                      activeOpacity={0.7}
                      style={styles.row}
                      accessibilityRole="button"
                      accessibilityLabel={isUser ? `Open ${title}` : `Search ${title}`}
                      onPress={() => {
                        if (item.type === "user") {
                          openUserFromSearch({
                            _id: item.id,
                            username: item.username,
                            first_name: item.name,
                            profile_picture_url: item.avatar,
                            followers_count: item.followers,
                          });
                        } else {
                          setSearchQuery(item.text);
                          addToSearchHistory(item);
                          Keyboard.dismiss();
                        }
                      }}
                    >
                      {isUser ? (
                        <UserAvatar uri={item.avatar} name={item.username} style={styles.avatar} />
                      ) : (
                        <View style={styles.recentIcon}>
                          <Ionicons name="time-outline" size={20} color={colors.textBody} />
                        </View>
                      )}
                      <View style={styles.rowText}>
                        <Text style={styles.rowTitle} numberOfLines={1}>
                          {title}
                        </Text>
                        {subtitle ? (
                          <Text style={styles.rowSub} numberOfLines={1}>
                            {subtitle}
                          </Text>
                        ) : null}
                      </View>
                      <TouchableOpacity
                        onPress={() => removeRecent(item)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        accessibilityLabel={`Remove ${title} from recent`}
                      >
                        <Ionicons name="close" size={18} color={colors.textMuted} />
                      </TouchableOpacity>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}

            {home === null ? (
              <SkeletonRoot style={{ paddingHorizontal: 16, gap: 14, marginTop: 16 }}>
                {/* Category placeholders, hidden with the categories section below.
                <Skeleton width={110} height={18} radius={5} />
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {[96, 80, 110, 70, 90, 100].map((w, i) => (
                    <Skeleton key={i} width={w} height={36} radius={18} />
                  ))}
                </View>
                */}
                <View style={{ flexDirection: "row", gap: GRID_GAP, marginHorizontal: -16 }}>
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} width={gridTile} height={gridTile * 1.6} radius={0} />
                  ))}
                </View>
              </SkeletonRoot>
            ) : (
              <>
                {/* Categories hidden for now; remove this comment to bring them back.
                <View style={styles.section}>
                  {sectionHeader("Browse categories")}
                  <View style={styles.chips}>
                    {suggestedCategories.map((cat) => (
                      <TouchableOpacity
                        key={cat.key}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel={cat.name}
                        style={styles.chip}
                        onPress={() => router.push(`/(main)/category/${cat.id}` as any)}
                      >
                        <MaterialCommunityIcons name={cat.icon} size={16} color={ACCENT} />
                        <Text style={styles.chipText}>{cat.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
                */}

                {(home?.trending?.length ?? 0) > 0 && (
                  <View style={styles.section}>
                    {sectionHeader("Trending")}
                    <View style={styles.grid}>
                      {home!.trending.map((reel) => renderTile(reel.id, reel.image, reel.views))}
                    </View>
                  </View>
                )}
              </>
            )}
          </ScrollView>
        ) : activeSearchType === "all" ? (
          allEmpty ? (
            noResults
          ) : (
            <ScrollView
              style={styles.flex}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={{ paddingBottom: bottomNavHeight, paddingTop: 8 }}
            >
              {searchResults.top_users.length > 0 && (
                <View style={styles.section}>
                  {sectionHeader("Stars", () => setActiveSearchType("users"))}
                  {searchResults.top_users.map(renderUser)}
                </View>
              )}
              {searchResults.top_competitions.length > 0 && (
                <View style={styles.section}>
                  {sectionHeader("Competitions", () => setActiveSearchType("competitions"))}
                  {searchResults.top_competitions.map(renderCompetition)}
                </View>
              )}
              {searchResults.top_reels.length > 0 && (
                <View style={styles.section}>
                  {sectionHeader("Reels", () => setActiveSearchType("reels"))}
                  <View style={styles.grid}>
                    {searchResults.top_reels.map((item: any) =>
                      renderTile(item._id, item.thumbnail_url, typeof item.views === "number" ? item.views : undefined)
                    )}
                  </View>
                </View>
              )}
            </ScrollView>
          )
        ) : activeSearchType === "reels" ? (
          <FlatList
            key="reels"
            style={styles.flex}
            data={searchResults.results}
            onEndReached={loadMoreResults}
            onEndReachedThreshold={0.5}
            ListFooterComponent={listFooter}
            ListEmptyComponent={noResults}
            numColumns={3}
            keyExtractor={(item) => item._id}
            keyboardDismissMode="on-drag"
            columnWrapperStyle={{ gap: GRID_GAP }}
            contentContainerStyle={{ paddingHorizontal: GRID_SIDE, paddingTop: 12, gap: GRID_GAP, paddingBottom: bottomNavHeight }}
            renderItem={({ item }) => renderTile(item._id, item.thumbnail_url)}
          />
        ) : (
          <FlatList
            key={activeSearchType}
            style={styles.flex}
            data={searchResults.results}
            onEndReached={loadMoreResults}
            onEndReachedThreshold={0.5}
            ListFooterComponent={listFooter}
            ListEmptyComponent={noResults}
            keyExtractor={(item) => item._id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{ paddingTop: 8, paddingBottom: bottomNavHeight }}
            renderItem={({ item }) => (activeSearchType === "users" ? renderUser(item) : renderCompetition(item))}
          />
        )}
      </KeyboardAvoidingScreen>

      <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} tabs={tabs} onOpenDrawer={() => setDrawerVisible(true)} />

      <DrawerMenu visible={drawerVisible} onClose={() => setDrawerVisible(false)} />
    </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  // Dark brand brown, the same as the profile posts section.
  container: { flex: 1, backgroundColor: colors.page },
  flex: { flex: 1 },

  // Tight on the left: the back arrow sits near the edge and the search box starts right after it.
  header: { paddingLeft: 4, paddingRight: 16, paddingBottom: 4 },
  topRow: { flexDirection: "row", alignItems: "center", gap: 2, marginBottom: 8 },
  back: { width: 36, height: 44, alignItems: "center", justifyContent: "center" },
  field: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 44,
    paddingLeft: 14,
    paddingRight: 14,
    borderRadius: 999,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "transparent",
  },
  fieldFocused: { borderColor: "rgba(242, 183, 74, 0.45)" },
  input: {
    flex: 1,
    alignSelf: "stretch",
    color: colors.text,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    padding: 0,
    // Keeps text and placeholder vertically centred on Android (no extra font padding) and iOS.
    textAlignVertical: "center",
    includeFontPadding: false,
  },

  // paddingLeft 16 = the 8 they had + the 8 the header no longer adds on the left.
  // Filter chips, the same style as the Home categories: the selected one is solid gold.
  tabs: { flexDirection: "row", gap: 8, paddingLeft: 16, paddingRight: 4, paddingTop: 4, paddingBottom: 6 },
  tab: { height: 34, paddingHorizontal: 14, borderRadius: 999, justifyContent: "center", backgroundColor: colors.field },
  tabOn: { backgroundColor: ACCENT },
  tabText: { color: colors.text, fontSize: 14, fontFamily: "Inter_500Medium" },
  tabTextOn: { color: colors.page, fontFamily: "Inter_600SemiBold" },

  section: { marginTop: 24 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  sectionTitle: { color: colors.text, fontSize: 20, letterSpacing: -0.3, fontFamily: "Inter_700Bold" },
  seeAll: { flexDirection: "row", alignItems: "center", gap: 2 },
  seeAllText: { color: colors.textMuted, fontSize: 13, fontFamily: "Inter_600SemiBold" },

  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8 },
  rowText: { flex: 1 },
  rowTitle: { color: colors.text, fontSize: 15, fontFamily: "Inter_600SemiBold" },
  rowSub: { color: colors.textMuted, fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  recentIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },

  follow: {
    minWidth: 88,
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: ACCENT,
    alignItems: "center",
    justifyContent: "center",
  },
  following: { backgroundColor: colors.field },
  followText: { color: colors.page, fontSize: 13, fontFamily: "Inter_600SemiBold" },
  followingText: { color: colors.text },

  compThumb: { width: 56, height: 56, borderRadius: 8, backgroundColor: colors.card },
  compMeta: { flexDirection: "row", alignItems: "center", flexWrap: "wrap" },
  status: { color: colors.textBody, fontSize: 13, fontFamily: "Inter_600SemiBold", marginTop: 2 },
  statusLive: { color: "#FF4D4D" },

  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: colors.card,
  },
  chipText: { color: colors.text, fontSize: 13, fontFamily: "Inter_500Medium" },

  grid: { flexDirection: "row", flexWrap: "wrap", gap: GRID_GAP, paddingHorizontal: GRID_SIDE },
  tile: { overflow: "hidden", borderRadius: 8, backgroundColor: colors.field },
  tileImage: { width: "100%", height: "100%", resizeMode: "cover" },
  tileViews: { position: "absolute", left: 6, bottom: 6, flexDirection: "row", alignItems: "center", gap: 3 },
  tileViewsText: {
    color: "#fff",
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },

  emptyBox: { alignItems: "center", paddingHorizontal: 32, paddingTop: 64, gap: 6 },
  emptyTitle: { color: colors.text, fontSize: 16, fontFamily: "Inter_600SemiBold", textAlign: "center", marginTop: 6 },
  emptyBody: { color: colors.textMuted, fontSize: 13, lineHeight: 18, fontFamily: "Inter_400Regular", textAlign: "center" },
});
