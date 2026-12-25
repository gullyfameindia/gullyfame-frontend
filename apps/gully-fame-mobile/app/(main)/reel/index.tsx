import React, { useState, useRef, useEffect, useCallback, useMemo, type ComponentProps } from "react";
import * as FileSystem from "expo-file-system/legacy";
import * as MediaLibrary from "expo-media-library/legacy";
import { Asset } from "expo-asset";
import { router, useLocalSearchParams, useFocusEffect } from "expo-router";
import { safeBack } from "@/utils/safeBack";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
  StatusBar,
  Platform,
  Modal,
  Animated,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  Linking,
  AppState,
  Alert,
  ViewToken,
  Share,
} from "react-native";

import { H264_ENCODE, runFFmpeg } from "@modules/video-editor/camera-module/utils/ffmpeg";

import { SafeAreaView } from "react-native-safe-area-context";
import { VideoView, useVideoPlayer } from "expo-video";
import { Image as ExpoImage } from "expo-image";
import Svg, { Path } from "react-native-svg";
import BottomNav from "@components/layout/BottomNav";
import DrawerMenu from "@components/layout/DrawerMenu";
import SupportModal from "@/components/modals/SupportModal/SupportModal";
import { TIPPING_ENABLED, XP_AND_MISSIONS_ENABLED } from "@/config/features";
import { useFeature } from "@/hooks/useRemoteConfig";
import ReportReelModal from "@/components/modals/ReportReelModal/ReportReelModal";
import { scale, getFontSize, wp, spacing } from "@utils/responsive";
import { toggleFollow } from "@api/services/userService";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { resolveMediaUrl } from "@/utils/mediaUrl";
import { followUpdateEmitter } from "@utils/followEmitter";
import { listUiReels, toggleReelAction, toUiReel } from "@api/services/reelsService";
import { getCompetitionReels } from "@api/services/competitionService";
import { deletePost } from "@/api/services/profileExtrasService";
import {
  addComment,
  listComments,
  likeComment,
  deleteComment,
  commentAuthorName,
  ReelComment,
  COMMENT_MAX_LENGTH,
} from "@api/services/commentService";
import { apiGet, getErrorMessage } from "@api/client";
import { sendMessage } from "@api/services/chatService";
import { showToast, toastError, toastSuccess } from "@/components/ui/Toast";
import InfoPopup from "@/components/ui/InfoPopup";
import { blockUser, getBlockedUserIds, reportContent } from "@/utils/moderation";
import {
  HomeIconSVG,
  ReelIconSVG,
  SearchIconSVG,
  UserIconSVG,
  StarIcon,
  BlockIcon,
  FlagIcon,
  HeartIcon,
} from "@/icons";
import { showPermissionSettingsAlert } from "@/utils/permissionSettings";
import { openCompetition } from "@/utils/openCompetition";
import {
  Bookmark,
  HandHeart,
  Download,
  EllipsisVertical,
  Heart,
  Lock,
  MapPin,
  MessageCircle,
  Music2,
  Pause,
  Play,
  Send,
  Sparkles,
  Star,
  Trophy,
} from "lucide-react-native";
import { Ionicons } from "@expo/vector-icons";
import { saveDownload } from "@/services/downloadsStore";
import { saveToGallery } from "@/utils/saveToGallery";
import UserAvatar from "@/components/UserAvatar";
import { LinearGradient } from "expo-linear-gradient";
import { convertToFormattedString } from "@/utils/convertToFormattedString";
import { reelRules } from "@/utils/postSettings";
import { Skeleton, SkeletonList, SkeletonReel } from "@/components/Skeleton/Skeleton";
import { useBottomNavHeight } from "@components/layout/bottomNavMetrics";
import { GestureDetector } from "react-native-gesture-handler";
import { useTabSwipe } from "@components/layout/tabNavigation";
import EmptyState from "@/components/ui/EmptyState";

/** Count under a side button: "1.2K" style, and nothing at all for zero. */
const countLabel = (n?: number) => (n && n > 0 ? String(convertToFormattedString(n)) : "");

// Turns the backend's flat comment list into top-level comments with replies.
function groupComments(list: ReelComment[], blockedIds: Set<string> = new Set()) {
  const toUi = (c: ReelComment, idx: number) => ({
    id: parseInt(c._id.slice(-8), 16) || idx + 1,
    _backendId: c._id,
    authorId: typeof c.author === "object" && c.author ? c.author._id : String(c.author || ""),
    username: commentAuthorName(c.author),
    avatar: typeof c.author === "object" ? c.author.profileImage || undefined : undefined,
    level: undefined,
    comment: c.text,
    likes: Math.max(0, c.likesCount || 0),
    isLiked: !!c.isLiked,
    createdAt: c.createdAt,
    parentId: c.parentComment,
    replies: [] as any[],
  });
  // Comments from blocked users are hidden.
  const all = list
    .filter((c) => !(typeof c.author === "object" && c.author && blockedIds.has(c.author._id)))
    .map(toUi);
  const byId = new Map(all.map((c) => [c._backendId, c]));
  const top: typeof all = [];
  for (const c of all) {
    const parent = c.parentId ? byId.get(c.parentId) : undefined;
    if (parent) parent.replies.push(c);
    else top.push(c);
  }
  return top;
}

const { width, height } = Dimensions.get("window");
/** Extra feed pages (10 reels each) loaded to find a reel opened by id before giving up. */
const MAX_PAGES_TO_FIND_START = 10;
/** Comments fetched per page in the comment sheet. */
const COMMENTS_PAGE_SIZE = 50;

/** Thumbnail shown in place of a video that has not drawn its first frame (or is not mounted yet). */
function ReelPoster({ uri }: { uri: string }) {
  return (
    <ExpoImage
      source={{ uri }}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      cachePolicy="memory-disk"
      pointerEvents="none"
    />
  );
}

interface ReelVideoPlayerProps {
  reel: any;
  isVisible: boolean;
  videoRefs: React.MutableRefObject<Map<number, ReturnType<typeof useVideoPlayer>>>;
}

function ReelVideoPlayer({ reel, isVisible, videoRefs }: ReelVideoPlayerProps) {
  const player = useVideoPlayer(reel.video, (player) => {
    player.loop = true;
    player.muted = false;
  });

  // A video that cannot be loaded (for example the server answers 403/404) used to leave a plain
  // black screen. Track the player status so the user sees why, and can retry.
  const [playbackFailed, setPlaybackFailed] = React.useState(false);
  // The poster covers the player until the first frame is drawn, so the reel never shows a
  // blank black screen while the video downloads.
  const [firstFrameShown, setFirstFrameShown] = React.useState(false);
  React.useEffect(() => {
    const sub = player.addListener("statusChange", ({ status }) => {
      if (status === "error") setPlaybackFailed(true);
      else if (status === "readyToPlay") setPlaybackFailed(false);
    });
    return () => sub.remove();
  }, [player]);

  const retryPlayback = React.useCallback(() => {
    setPlaybackFailed(false);
    setFirstFrameShown(false);
    player.replace(reel.video);
    player.play();
  }, [player, reel.video]);

  const poster = resolveMediaUrl(reel.thumbnail);

  React.useEffect(() => {
    const registry = videoRefs.current;
    registry.set(reel.id, player);
    return () => {
      registry.delete(reel.id);
    };
  }, [player, reel.id, videoRefs]);

  React.useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    if (isVisible && AppState.currentState === "active") {
      timeoutId = setTimeout(() => {
        if (AppState.currentState === "active") {
          player.play();
        }
      }, 100);
    } else {
      player.pause();
    }

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [isVisible, player]);

  
  return (
    <>
      <VideoView
        style={styles.reelImage}
        player={player}
        contentFit="cover"
        nativeControls={false} // 🛠️ FIX 2: Default video player controls ko hide karega
        onFirstFrameRender={() => setFirstFrameShown(true)}
      />
      {!firstFrameShown && poster ? (
        <ReelPoster uri={poster} />
      ) : null}
      {/* Until the first frame draws, a shimmer stands in for the video (no spinner). */}
      {isVisible && !playbackFailed && !firstFrameShown && !poster ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="reel-buffering">
          <Skeleton radius={0} style={StyleSheet.absoluteFill} />
        </View>
      ) : null}
      {playbackFailed ? (
        <View style={styles.playbackFailed} testID="reel-playback-error">
          <Text style={styles.playbackFailedTitle}>This video can&apos;t be played right now</Text>
          <Text style={styles.playbackFailedText}>The video file could not be loaded. Check your connection and try again.</Text>
          <TouchableOpacity style={styles.playbackFailedButton} onPress={retryPlayback} testID="reel-playback-retry">
            <Text style={styles.playbackFailedButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </>
  );
}


type VoteBlockedPopup = { icon: NonNullable<ComponentProps<typeof InfoPopup>["icon"]>; title: string; message: string };

const OWN_REEL_VOTE_POPUP: VoteBlockedPopup = {
  icon: "star-outline",
  title: "You can't vote for your own reel",
  message: "Votes have to come from other people. Share your reel so friends and fans can vote for it.",
};

export default function GullyReelScreen() {
  const params = useLocalSearchParams();
  // Tipping can be paused from the admin panel (Settings).
  const tippingOn = useFeature("tippingEnabled", TIPPING_ENABLED);
  const [isFocused, setIsFocused] = useState(false);
  const [activeTab, setActiveTab] = useState("Reel");
  const [drawerVisible, setDrawerVisible] = useState(false);
  const openDrawer = useCallback(() => setDrawerVisible(true), []);
  const tabSwipe = useTabSwipe("Reel", { onNeedLogin: openDrawer });
  const [showVotePopup, setShowVotePopup] = useState<number | null>(null);
  const [votePopupAnim] = useState(() => new Animated.Value(0));
  const [reels, setReels] = useState<any[]>([]);
  const [isLoadingReels, setIsLoadingReels] = useState(true);
  const [reelsError, setReelsError] = useState("");
  const [currentCursor, setCurrentCursor] = useState<string | undefined>(undefined);
  const [hasMoreReels, setHasMoreReels] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const flatListRef = useRef<FlatList<any>>(null);
  const [showMoreShareOptions, setShowMoreShareOptions] = useState(false);
  const [currentVisibleIndex, setCurrentVisibleIndex] = useState<number | null>(null);
  const videoRefs = useRef<Map<number, ReturnType<typeof useVideoPlayer>>>(new Map());
  const [showStarAnimation, setShowStarAnimation] = useState<number | null>(null);
  const [showThreeDotsMenu, setShowThreeDotsMenu] = useState(false);
  const [currentReelForMenu, setCurrentReelForMenu] = useState<number | null>(null);
  const [expandedCaptions, setExpandedCaptions] = useState<Set<number>>(new Set());
  const starAnimations = useRef<Map<number, { scale: Animated.Value; opacity: Animated.Value }>>(
    new Map()
  );
  const lastTap = useRef<{ time: number; id: number | null }>({
    time: 0,
    id: null,
  });

  const [threeDotsSlideAnim] = useState(() => new Animated.Value(height));
  const [tipModalVisible, setTipModalVisible] = useState(false);
  const [downloadModalVisible, setDownloadModalVisible] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [selectedReelForDownload, setSelectedReelForDownload] = useState<any>(null);
  const [currentTipReelId, setCurrentTipReelId] = useState<number | null>(null);
  const [currentTipCreatorId, setCurrentTipCreatorId] = useState<string | undefined>(undefined);
  const [showPlayPauseIcon, setShowPlayPauseIcon] = useState<{
    reelId: number;
    isPlaying: boolean;
  } | null>(null);
  const playPauseIconTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const videoPlayingStates = useRef<Map<number, boolean>>(new Map());
  const [playPauseIconOpacity] = useState(() => new Animated.Value(0));
  const THEME_COLOR = "#EC9A15";

  // The signed-in user, to show their real profile photo and hide Follow on their own reels.
  const [myUserId, setMyUserId] = useState("");
  const [myAvatar, setMyAvatar] = useState<string | null>(null);
  const [myName, setMyName] = useState("");
  useEffect(() => {
    AsyncStorage.multiGet(["userId", "userProfileImage", "userFirstName"])
      .then(([[, id], [, img], [, first]]) => {
        setMyUserId(id || "");
        setMyAvatar(resolveMediaUrl(img));
        setMyName(first || "");
      })
      .catch(() => {});
  }, []);
  const [followingStates, setFollowingStates] = useState<{ [key: string]: boolean }>({});
  
  const [shareModalFollowers, setShareModalFollowers] = useState<any[]>([]);
  const [isLoadingShareFollowers, setIsLoadingShareFollowers] = useState(false);

  const [commentModalVisible, setCommentModalVisible] = useState(false);
  const [shareModalVisible, setShareModalVisible] = useState(false);
  const [currentReelBackendId, setCurrentReelBackendId] = useState<string | null>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  // Flat list of every comment loaded so far (all pages); `comments` is it grouped for display.
  const rawCommentsRef = useRef<ReelComment[]>([]);
  const commentsPageRef = useRef(1);
  const [commentsHasMore, setCommentsHasMore] = useState(false);
  const [loadingMoreComments, setLoadingMoreComments] = useState(false);

  // Caption and actions sit just above the bottom bar (its height includes the safe area).
  const BOTTOM_NAV_HEIGHT = useBottomNavHeight();

  const memoizedReels = useMemo(() => reels, [reels]);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, [])
  );

  // GET /reels (cursor), or GET /competitions/:id/reels for a competition's entries.
  // From a profile (params.userId) only that author's reels are kept; there is no
  // per-user reels endpoint, so the feed is filtered on the device.
  const fetchPage = useCallback(
    async (cursor: string | null | undefined) => {
      // Reels from users the viewer has blocked are never shown.
      const blocked = await getBlockedUserIds();
      const hideBlocked = <T extends { userId?: string }>(items: T[]) =>
        blocked.size === 0 ? items : items.filter((r) => !r.userId || !blocked.has(r.userId));
      if (params.competitionId) {
        const res = await getCompetitionReels(String(params.competitionId), cursor, 10);
        return { reels: hideBlocked(res.reels.map(toUiReel)), nextCursor: res.nextCursor, hasMore: res.hasMore };
      }
      const page = await listUiReels(cursor, 10);
      return { ...page, reels: hideBlocked(page.reels) };
    },
    [params.competitionId]
  );

  const loadFeed = useCallback(
    async (mode: "initial" | "refresh") => {
      if (mode === "initial") setIsLoadingReels(true);
      setReelsError("");
      try {
        let page = await fetchPage(null);
        let list = params.userId ? page.reels.filter((r) => r.userId === params.userId) : page.reels;
        // A reel opened from elsewhere (e.g. Home's Trending) may be older than the first page:
        // keep paging until it is loaded, so it opens instead of the newest reel.
        const startId = params.startReelId ? String(params.startReelId) : null;
        for (let extra = 0; startId && extra < MAX_PAGES_TO_FIND_START && page.hasMore && page.nextCursor; extra++) {
          if (list.some((r) => r._backendId === startId)) break;
          page = await fetchPage(page.nextCursor);
          const more = params.userId ? page.reels.filter((r) => r.userId === params.userId) : page.reels;
          list = [...list, ...more];
        }
        setReels(list);
        setCurrentCursor(page.nextCursor || undefined);
        setHasMoreReels(page.hasMore);
      } catch (error) {
        if (mode === "initial") {
          setReels([]);
          setHasMoreReels(false);
        }
        setReelsError(getErrorMessage(error));
      } finally {
        setIsLoadingReels(false);
      }
    },
    [params.userId, params.startReelId, fetchPage]
  );

  useFocusEffect(
    useCallback(() => {
      loadFeed(reels.length ? "refresh" : "initial");
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loadFeed])
  );

  // GET /reels/:id/comments returns a flat list; replies carry parentComment.
  useEffect(() => {
    if (!commentModalVisible || !currentReelBackendId) return;
    let active = true;
    (async () => {
      setIsLoadingComments(true);
      try {
        const page = await listComments(currentReelBackendId, 1, COMMENTS_PAGE_SIZE);
        if (!active) return;
        rawCommentsRef.current = page.comments;
        commentsPageRef.current = 1;
        setCommentsHasMore(!!page.hasMore);
        setComments(groupComments(page.comments, await getBlockedUserIds()));
        setCommentLikes(new Map());
      } catch (error) {
        if (active) {
          setComments([]);
          toastError(getErrorMessage(error));
        }
      } finally {
        if (active) setIsLoadingComments(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [commentModalVisible, currentReelBackendId]);

  useEffect(() => {
    setCommentLikes(new Map());
  }, []);

  // "Send to": your followers (GET user/followers); tapping one sends the reel link in chat.
  const [sentShareTo, setSentShareTo] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!shareModalVisible) return;
    let active = true;
    setSentShareTo(new Set());
    setIsLoadingShareFollowers(true);
    (async () => {
      try {
        const [page, blocked] = await Promise.all([
          apiGet<{ users: { _id: string; firstName?: string; lastName?: string; username?: string; profileImage?: string }[] }>(
            "user/followers",
            { params: { page: 1, limit: 30 } }
          ),
          getBlockedUserIds(),
        ]);
        if (!active) return;
        const users = Array.isArray(page?.users) ? page.users : [];
        setShareModalFollowers(
          users
            .filter((u) => u && u._id && !blocked.has(u._id))
            .map((u) => ({
              id: u._id,
              name: `${u.firstName || ""} ${u.lastName || ""}`.trim() || u.username || "User",
              avatar: u.profileImage || "",
            }))
        );
      } catch {
        if (active) setShareModalFollowers([]);
      } finally {
        if (active) setIsLoadingShareFollowers(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [shareModalVisible]);

  const sendReelToFollower = async (friend: { id: string; name: string }) => {
    if (sentShareTo.has(friend.id)) return;
    const backendId = reels.find((r) => r.id === currentReelId)?._backendId || String(currentReelId);
    setSentShareTo((prev) => new Set(prev).add(friend.id));
    try {
      await sendMessage(friend.id, `Check out this reel on Gully Fame! https://gullyfame.com/reel/${backendId}`);
      toastSuccess(`Sent to ${friend.name}`);
    } catch (error) {
      setSentShareTo((prev) => {
        const next = new Set(prev);
        next.delete(friend.id);
        return next;
      });
      toastError(getErrorMessage(error));
    }
  };

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextAppState) => {
      if (nextAppState !== "active") {
        videoRefs.current.forEach((videoRef) => {
          if (videoRef) {
            videoRef.pause();
          }
        });
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  // Position the feed ONCE per "feed identity" (start target + first reel). Appending the next
  // page must not move the list or reset the active index: that made the video the user was
  // watching stop playing, and re-scrolled back to the start reel on every page load.
  const positionedFeedKeyRef = useRef<string | null>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    },
    []
  );

  useEffect(() => {
    if (reels.length === 0) {
      positionedFeedKeyRef.current = null;
      return;
    }
    const startReelId = params.startReelId ? String(params.startReelId) : "";
    const feedKey = `${startReelId}|${reels[0]?._backendId ?? ""}`;
    if (positionedFeedKeyRef.current === feedKey) return;

    if (startReelId) {
      const reelIndex = reels.findIndex((r) => r._backendId === startReelId);
      // The target is not loaded yet: wait for a later page instead of resetting to 0.
      if (reelIndex < 0 || !flatListRef.current) return;
      positionedFeedKeyRef.current = feedKey;
      setCurrentVisibleIndex(reelIndex);
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = setTimeout(() => {
        flatListRef.current?.scrollToIndex({ index: reelIndex, animated: false });
        const videoRef = videoRefs.current.get(reels[reelIndex]?.id);
        if (videoRef && AppState.currentState === "active") {
          videoRef.play();
        }
      }, 50);
      return;
    }

    positionedFeedKeyRef.current = feedKey;
    setCurrentVisibleIndex(0);
  }, [params.startReelId, reels]);

  useFocusEffect(
    useCallback(() => {
      return () => {
        videoRefs.current.forEach((videoRef) => {
          if (videoRef) {
            videoRef.pause();
          }
        });
        starAnimations.current.clear();
      };
    }, [])
  );

  // Changing the visible reel re-renders the feed, plays/pauses players and mounts the
  // next reel's video view. Doing that the moment a reel is 50% on screen put all of it in
  // the middle of the swipe animation and dropped frames, so while a swipe is in progress
  // the change waits until the list settles on a page.
  const isSwipingRef = useRef(false);
  const pendingVisibleIndexRef = useRef<number | null>(null);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reelCountRef = useRef(0);
  useEffect(() => {
    reelCountRef.current = memoizedReels.length;
  }, [memoizedReels.length]);

  const settleVisibleIndex = useCallback((index: number | null) => {
    isSwipingRef.current = false;
    if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    settleTimerRef.current = null;
    const next = index ?? pendingVisibleIndexRef.current;
    pendingVisibleIndexRef.current = null;
    if (next === null || reelCountRef.current === 0) return;
    setCurrentVisibleIndex(Math.min(Math.max(next, 0), reelCountRef.current - 1));
  }, []);

  useEffect(() => () => {
    if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
  }, []);

  const onViewableItemsChangedRef = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    if (
      viewableItems.length > 0 &&
      viewableItems[0].index !== null &&
      viewableItems[0].index !== undefined
    ) {
      if (isSwipingRef.current) pendingVisibleIndexRef.current = viewableItems[0].index;
      else setCurrentVisibleIndex(viewableItems[0].index);
    }
  });

  const onReelScrollBeginDrag = useCallback(() => {
    isSwipingRef.current = true;
    if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    settleTimerRef.current = null;
  }, []);

  // A release with no fling may not produce momentum events; settle shortly after instead.
  const onReelScrollEndDrag = useCallback(() => {
    if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    settleTimerRef.current = setTimeout(() => settleVisibleIndex(null), 300);
  }, [settleVisibleIndex]);

  const onReelMomentumScrollBegin = useCallback(() => {
    if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    settleTimerRef.current = null;
  }, []);

  const onReelMomentumScrollEnd = useCallback(
    (e: { nativeEvent: { contentOffset: { y: number } } }) => {
      settleVisibleIndex(Math.round(e.nativeEvent.contentOffset.y / height));
    },
    [settleVisibleIndex]
  );

  const handleBackPress = () => {
    router.push("/(main)" as any);
  };

  const [currentReelId, setCurrentReelId] = useState<number | null>(null);
  const [commentText, setCommentText] = useState("");
  const [replyingToComment, setReplyingToComment] = useState<number | null>(null);
  const [expandedReplies, setExpandedReplies] = useState<Set<number>>(new Set());
  const [commentLikes, setCommentLikes] = useState<
    Map<number, { likes: number; isLiked: boolean }>
  >(new Map());
  const [slideAnim] = useState(() => new Animated.Value(height));
  const shareScrollViewRef = useRef<ScrollView>(null);

  const executeDownloadWithWatermark = async (reelData: any) => {
    if (Platform.OS === "web") {
      // Web: no gallery, file system or ffmpeg (no watermark), so it is a plain browser download.
      const remoteUri: string = reelData.video?.uri || "";
      setIsDownloading(true);
      try {
        if (!remoteUri) throw new Error("No video to download");
        await saveToGallery(remoteUri);
        toastSuccess("Download started");
      } catch {
        // Fetch is blocked when the video host sends no CORS headers: open the file instead.
        if (remoteUri) window.open(remoteUri, "_blank", "noopener");
        else Alert.alert("Error", "Something went wrong during download.");
      } finally {
        setIsDownloading(false);
        setDownloadModalVisible(false);
        setSelectedReelForDownload(null);
      }
      return;
    }
    setIsDownloading(true);
    // Temp files are removed in `finally`, so a failed download does not leave them behind.
    let videoUri = "";
    let outputUri = "";
    try {
      // Write-only access: saving needs no read permission, so the app does not have to request
      // READ_MEDIA_IMAGES / READ_MEDIA_VIDEO (restricted by Google Play policy).
      const { status, canAskAgain } = await MediaLibrary.requestPermissionsAsync(true);
      if (status !== "granted" && !canAskAgain) {
        showPermissionSettingsAlert("Photo library access");
        setIsDownloading(false);
        return;
      }
      if (status !== "granted") {
        Alert.alert("Permission Denied", "We need access to save the video.");
        setIsDownloading(false);
        setDownloadModalVisible(false);
        return;
      }

      const remoteUri: string = reelData.video?.uri || "";
      if (!remoteUri) throw new Error("No video to download");
      videoUri = `${FileSystem.cacheDirectory}gully_reel_${Date.now()}.mp4`;
      await FileSystem.downloadAsync(remoteUri, videoUri);

      const watermarkAsset = Asset.fromModule(require("../../../assets/images/brand/watermark.png"));
      await watermarkAsset.downloadAsync();
      const watermarkUri = watermarkAsset.localUri || watermarkAsset.uri;

      outputUri = `${FileSystem.cacheDirectory}gully_watermarked_${Date.now()}.mp4`;

      // Gully Fame wordmark watermark, bottom right. Audio is re-encoded to AAC: some phones record AMR, which MP4 cannot hold.
      const ffmpegCommand = `-i ${videoUri} -i ${watermarkUri} -filter_complex "[1:v]scale=120:-1,format=rgba,colorchannelmixer=aa=0.6[wm];[0:v][wm]overlay=W-w-20:H-h-20" ${H264_ENCODE} -c:a aac -b:a 128k ${outputUri}`;

      await runFFmpeg(ffmpegCommand, "watermark reel");
      const asset = await MediaLibrary.createAssetAsync(outputUri);
      // Grouping into a "GullyFame" album needs read access to the library. It is best-effort:
      // without read access the video is still saved to the gallery.
      try {
        const existingAlbum = await MediaLibrary.getAlbumAsync("GullyFame");
        if (existingAlbum) {
          await MediaLibrary.addAssetsToAlbumAsync([asset], existingAlbum, false);
        } else {
          await MediaLibrary.createAlbumAsync("GullyFame", asset, false);
        }
      } catch {
        // Album grouping is optional.
      }

      // Keep a copy in the app's Downloads (listed on the Downloads screen).
      await saveDownload({
        title: reelData.caption || reelData.username || "Gully Fame reel",
        thumbnail: reelData.thumbnail || "",
        sourceUri: outputUri,
      });

      toastSuccess("Saved to your gallery and Downloads");
    } catch {
      Alert.alert("Error", "Something went wrong during download.");
    } finally {
      if (outputUri) await FileSystem.deleteAsync(outputUri, { idempotent: true }).catch(() => {});
      if (videoUri) await FileSystem.deleteAsync(videoUri, { idempotent: true }).catch(() => {});
      setIsDownloading(false);
      setDownloadModalVisible(false);
      setSelectedReelForDownload(null);
    }
  };

  // Opens the app, else a web link, else the system share sheet.
  const openApp = async (appUrl: string, webUrl: string | null, text: string) => {
    try {
      await Linking.openURL(appUrl);
      return;
    } catch {
      // App not installed (or its scheme is not allowed to be opened).
    }
    if (webUrl) {
      await Linking.openURL(webUrl);
    } else {
      await Share.share({ message: text });
    }
  };

  const handleShare = async (option: string) => {
    const backendId = reels.find((r) => r.id === currentReelId)?._backendId || String(currentReelId);
    const reelUrl = `https://gullyfame.com/reel/${backendId}`;
    const reelText = `Check out this amazing reel on Gully Fame! ${reelUrl}`;

    try {
      switch (option) {
        case "copy":
          await Clipboard.setStringAsync(reelUrl);
          toastSuccess("Link copied");
          break;
        case "whatsapp":
        case "whatsappstatus":
          await openApp(`whatsapp://send?text=${encodeURIComponent(reelText)}`, `https://wa.me/?text=${encodeURIComponent(reelText)}`, reelText);
          break;
        case "instagram":
          await openApp("instagram://share", null, reelText);
          break;
        case "snapchat":
          await openApp("snapchat://", null, reelText);
          break;
        case "download": {
          const target = reels.find((r) => r.id === currentReelId);
          if (target) {
            setSelectedReelForDownload(target);
            setDownloadModalVisible(true);
          }
          break;
        }
        case "facebook":
          await openApp(`fb://share?text=${encodeURIComponent(reelText)}`, `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(reelUrl)}`, reelText);
          break;
        case "twitter":
          await openApp(`twitter://post?message=${encodeURIComponent(reelText)}`, `https://twitter.com/intent/tweet?text=${encodeURIComponent(reelText)}`, reelText);
          break;
      }
      
      Animated.timing(slideAnim, {
        toValue: height,
        duration: 300,
        useNativeDriver: true,
      }).start(() => {
        setShareModalVisible(false);
        setShowMoreShareOptions(false);
      });
    } catch {
      Alert.alert("Error", "Unable to share. Please try again.");
    }
  };

  // Competition entries are voted on; every other reel is liked. Opening a competition's
  // entries (params.competitionId) also counts, for servers that don't send `competition` yet.
  const isEntry = useCallback(
    (r: any) => !!r?.competition || !!params.competitionId,
    [params.competitionId]
  );
  /** "open" while the competition is LIVE, otherwise why the vote button is disabled. */
  const votingState = (r: any): "open" | "soon" | "closed" => {
    const status = String(r?.competition?.status || "LIVE").toUpperCase();
    if (status === "LIVE") return "open";
    if (status === "UPCOMING") return "soon";
    return "closed";
  };

  // Heart button on normal reels: POST /reels/:id/action { action_type: "like" } (a toggle).
  const likeInFlight = useRef<Set<number>>(new Set());
  const handleLikeReel = useCallback(
    async (id: number) => {
      const targetReel = reels.find((r) => r.id === id);
      if (!targetReel || !targetReel._backendId || likeInFlight.current.has(id)) return;
      likeInFlight.current.add(id);
      setReels((prev) =>
        prev.map((reel) =>
          reel.id === id
            ? { ...reel, isLiked: !reel.isLiked, likes: Math.max(0, (reel.likes || 0) + (reel.isLiked ? -1 : 1)) }
            : reel
        )
      );
      try {
        const result = await toggleReelAction(targetReel._backendId, "like");
        setReels((prev) =>
          prev.map((reel) =>
            reel.id === id
              ? { ...reel, isLiked: result.user_interactions.is_liked, likes: result.updated_stats.likes }
              : reel
          )
        );
      } catch (error) {
        setReels((prev) => prev.map((reel) => (reel.id === id ? targetReel : reel)));
        toastError(getErrorMessage(error));
      } finally {
        likeInFlight.current.delete(id);
      }
    },
    [reels]
  );

  // The star button is "Vote": POST /reels/:id/action { action_type: "vote" }.
  // The backend only accepts votes on entries in a LIVE competition.
  const voteInFlight = useRef<Set<number>>(new Set());
  // Popup shown when a vote isn't allowed (own reel, or the account is too new).
  const [voteBlocked, setVoteBlocked] = useState<VoteBlockedPopup | null>(null);
  const handleLike = useCallback(
    async (id: number) => {
      const targetReel = reels.find((r) => r.id === id);
      if (!targetReel || !targetReel._backendId || voteInFlight.current.has(id)) return;
      if (myUserId && targetReel.userId === myUserId) {
        setVoteBlocked(OWN_REEL_VOTE_POPUP);
        return;
      }
      // The backend action is a toggle: tapping the star again removes the vote (while voting is open).
      voteInFlight.current.add(id);
      if (!targetReel.hasVoted) {
        setShowVotePopup(id);
        votePopupAnim.setValue(0);
        Animated.timing(votePopupAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }).start(() => setShowVotePopup(null));
      }
      setReels((prev) =>
        prev.map((reel) =>
          reel.id === id
            ? { ...reel, hasVoted: !reel.hasVoted, votes: reel.hasVoted ? reel.votes - 1 : reel.votes + 1 }
            : reel
        )
      );
      try {
        const result = await toggleReelAction(targetReel._backendId, "vote");
        setReels((prev) =>
          prev.map((reel) =>
            reel.id === id
              ? {
                  ...reel,
                  hasVoted: result.user_interactions.has_voted,
                  votes: result.updated_stats.votes,
                  isSaved: result.user_interactions.is_saved,
                }
              : reel
          )
        );
      } catch (error) {
        setReels((prev) => prev.map((reel) => (reel.id === id ? targetReel : reel)));
        setShowVotePopup(null);
        const message = getErrorMessage(error);
        if (/own (reel|entry|post|video)|vote for yourself|yourself/i.test(message)) {
          setVoteBlocked(OWN_REEL_VOTE_POPUP);
        } else if (/new account|account.*(days|old|new)|days.*vote/i.test(message)) {
          setVoteBlocked({ icon: "time-outline", title: "Voting unlocks soon", message });
        } else {
          toastError(message);
        }
      } finally {
        voteInFlight.current.delete(id);
      }
    },
    [reels, votePopupAnim, myUserId]
  );

  const handleSave = useCallback(
    async (id: number) => {
      const targetReel = reels.find((r) => r.id === id);
      if (!targetReel || !targetReel._backendId) return;
      setReels((prev) =>
        prev.map((reel) =>
          reel.id === id
            ? {
                ...reel,
                isSaved: !reel.isSaved,
                saves: reel.isSaved ? Math.max(0, (reel.saves || 0) - 1) : (reel.saves || 0) + 1,
              }
            : reel
        )
      );
      try {
        const result = await toggleReelAction(targetReel._backendId, "save");
        setReels((prev) =>
          prev.map((reel) =>
            reel.id === id ? { ...reel, isSaved: result.user_interactions.is_saved, saves: result.updated_stats.saves } : reel
          )
        );
        toastSuccess(result.user_interactions.is_saved ? "Saved" : "Removed from saved");
      } catch (error) {
        setReels((prev) => prev.map((reel) => (reel.id === id ? targetReel : reel)));
        toastError(getErrorMessage(error));
      }
    },
    [reels]
  );

  const handleVideoTap = useCallback((id: number) => {
    const videoRef = videoRefs.current.get(id);
    if (!videoRef) return;

    try {
      // 🛠️ FIX for expo-video: using 'playing' property directly instead of getStatusAsync()
      const isPlaying = videoRef.playing;
      videoPlayingStates.current.set(id, !isPlaying);

      if (isPlaying) {
        videoRef.pause();
        setShowPlayPauseIcon({ reelId: id, isPlaying: false });
      } else {
        if (AppState.currentState === "active") {
          videoRef.play();
          setShowPlayPauseIcon({ reelId: id, isPlaying: true });
        }
      }

      playPauseIconOpacity.setValue(0);
      Animated.timing(playPauseIconOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();

      if (playPauseIconTimeout.current) {
        clearTimeout(playPauseIconTimeout.current);
      }

      playPauseIconTimeout.current = setTimeout(() => {
        Animated.timing(playPauseIconOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }).start(() => {
          setShowPlayPauseIcon(null);
        });
      }, 1000);
    } catch { /* intentionally ignored */
    }
  }, [playPauseIconOpacity]);

  const handleDoubleTap = useCallback(
    (id: number) => {
      // Called by the tap handler once it has detected a double tap.
      {
        const targetReel = reels.find((r) => r.id === id);
        const entry = isEntry(targetReel);
        // Double tap votes on an open competition entry, and likes a normal reel. Never undoes.
        const shouldAct = !!targetReel && (entry ? !targetReel.hasVoted && votingState(targetReel) === "open" : !targetReel.isLiked);

        if (shouldAct) {
          if (!starAnimations.current.has(id)) {
            starAnimations.current.set(id, {
              scale: new Animated.Value(0),
              opacity: new Animated.Value(0),
            });
          }

          const anim = starAnimations.current.get(id)!;
          setShowStarAnimation(id);
          anim.scale.setValue(0);
          anim.opacity.setValue(1);

          Animated.parallel([
            Animated.spring(anim.scale, {
              toValue: 1.2,
              useNativeDriver: true,
              tension: 50,
              friction: 3,
            }),
            Animated.timing(anim.opacity, {
              toValue: 0,
              duration: 1000,
              useNativeDriver: true,
            }),
          ]).start(() => {
            setShowStarAnimation(null);
            anim.scale.setValue(0);
          });
        }

        if (shouldAct) {
          if (entry) handleLike(id);
          else handleLikeReel(id);
        }
      }
    },
    [reels, handleLike, handleLikeReel, isEntry]
  );

  // Synchronous lock: state alone would not stop two onEndReached events in the same frame.
  const isLoadingMoreRef = useRef(false);
  const handleEndReached = useCallback(() => {
    if (isLoadingMoreRef.current || isLoadingMore || !hasMoreReels || !currentCursor) {
      return;
    }
    isLoadingMoreRef.current = true;

    const fetchMoreReels = async () => {
      setIsLoadingMore(true);
      try {
        const page = await fetchPage(currentCursor);
        const list = params.userId ? page.reels.filter((r) => r.userId === params.userId) : page.reels;
        setReels((prev) => {
          const seen = new Set(prev.map((r) => r._backendId));
          return [...prev, ...list.filter((r) => !seen.has(r._backendId))];
        });
        setCurrentCursor(page.nextCursor || undefined);
        setHasMoreReels(page.hasMore);
      } catch (error) {
        toastError(getErrorMessage(error));
      } finally {
        isLoadingMoreRef.current = false;
        setIsLoadingMore(false);
      }
    };
    fetchMoreReels();
  }, [isLoadingMore, hasMoreReels, currentCursor, params.userId, fetchPage]);

  const [isPostingComment, setIsPostingComment] = useState(false);
  const handlePostComment = useCallback(async () => {
    const text = commentText.trim();
    if (!text || !currentReelBackendId || isPostingComment) return;
    if (text.length > COMMENT_MAX_LENGTH) {
      toastError(`Comments can be up to ${COMMENT_MAX_LENGTH} characters.`);
      return;
    }
    const parent = replyingToComment !== null ? comments.find((c) => c.id === replyingToComment) : null;
    setIsPostingComment(true);
    try {
      await addComment(currentReelBackendId, text, parent?._backendId);
      // Re-read so the new comment shows with its author populated.
      const page = await listComments(currentReelBackendId, 1, COMMENTS_PAGE_SIZE);
      rawCommentsRef.current = page.comments;
      commentsPageRef.current = 1;
      setCommentsHasMore(!!page.hasMore);
      setComments(groupComments(page.comments, await getBlockedUserIds()));
      setCommentLikes(new Map());
      setReels((prev) =>
        prev.map((r) => (r._backendId === currentReelBackendId ? { ...r, comments: (r.comments || 0) + 1 } : r))
      );
      if (parent) setExpandedReplies((prev) => new Set(prev).add(parent.id));
      setCommentText("");
      setReplyingToComment(null);
      toastSuccess("Comment posted");
    } catch (error) {
      toastError(getErrorMessage(error));
    } finally {
      setIsPostingComment(false);
    }
  }, [commentText, currentReelBackendId, comments, replyingToComment, isPostingComment]);

  // POST /reels/comments/:id/like. The star updates at once; the server's count replaces it.
  const commentLikeBusy = useRef<Set<string>>(new Set());
  const handleToggleCommentLike = useCallback(
    async (comment: any) => {
      const backendId: string | undefined = comment?._backendId;
      if (!backendId || commentLikeBusy.current.has(backendId)) return;
      const current = commentLikes.get(comment.id) || { likes: comment.likes || 0, isLiked: !!comment.isLiked };
      const next = !current.isLiked;
      commentLikeBusy.current.add(backendId);
      setCommentLikes((prev) =>
        new Map(prev).set(comment.id, { likes: Math.max(0, current.likes + (next ? 1 : -1)), isLiked: next })
      );
      try {
        const result = await likeComment(backendId, next);
        setCommentLikes((prev) => new Map(prev).set(comment.id, { likes: result.likesCount, isLiked: result.liked }));
      } catch (error) {
        setCommentLikes((prev) => new Map(prev).set(comment.id, current));
        toastError(getErrorMessage(error));
      } finally {
        commentLikeBusy.current.delete(backendId);
      }
    },
    [commentLikes]
  );

  // Next page of comments, merged into what is already shown.
  const loadMoreComments = useCallback(async () => {
    if (!currentReelBackendId || loadingMoreComments || !commentsHasMore) return;
    setLoadingMoreComments(true);
    try {
      const nextPage = commentsPageRef.current + 1;
      const page = await listComments(currentReelBackendId, nextPage, COMMENTS_PAGE_SIZE);
      const seen = new Set(rawCommentsRef.current.map((c) => c._id));
      rawCommentsRef.current = [...rawCommentsRef.current, ...page.comments.filter((c) => !seen.has(c._id))];
      commentsPageRef.current = nextPage;
      setCommentsHasMore(!!page.hasMore && page.comments.length > 0);
      setComments(groupComments(rawCommentsRef.current, await getBlockedUserIds()));
    } catch (error) {
      toastError(getErrorMessage(error));
    } finally {
      setLoadingMoreComments(false);
    }
  }, [currentReelBackendId, loadingMoreComments, commentsHasMore]);

  // DELETE /reels/comments/:id - only offered on your own comments.
  const handleDeleteComment = useCallback(
    (comment: any) => {
      const backendId: string | undefined = comment?._backendId;
      if (!backendId || !currentReelBackendId) return;
      Alert.alert("Delete comment?", "This can't be undone.", [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteComment(backendId);
              rawCommentsRef.current = rawCommentsRef.current.filter((c) => c._id !== backendId);
              setComments(groupComments(rawCommentsRef.current, await getBlockedUserIds()));
              setReels((prev) =>
                prev.map((r) =>
                  r._backendId === currentReelBackendId ? { ...r, comments: Math.max(0, (r.comments || 0) - 1) } : r
                )
              );
              toastSuccess("Comment deleted");
            } catch (error) {
              toastError(getErrorMessage(error));
            }
          },
        },
      ]);
    },
    [currentReelBackendId]
  );

  // POST /user/:userId/follow toggles; the response says the new state.
  // The comments sheet lives in a Modal, which the system does not resize for the keyboard
  // (edge-to-edge on Android), so lift the whole sheet by the keyboard's height as it opens.
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, (e) => setKeyboardHeight(e.endCoordinates?.height ?? 0));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Avatar and username open the reel author's profile (your own reels open your own profile tab).
  const openAuthorProfile = useCallback(
    (authorId?: string) => {
      if (!authorId) return;
      if (authorId === myUserId) {
        router.push("/(main)/profile" as any);
        return;
      }
      router.push({ pathname: "/(main)/profile/[id]", params: { id: authorId, userId: authorId } } as any);
    },
    [myUserId]
  );

  const handleToggleFollow = useCallback(async (userId: string, username: string, _reelId: number) => {
    if (!userId) return;
    try {
      const { following } = await toggleFollow(userId);
      setReels((prev) => prev.map((reel) => (reel.userId === userId ? { ...reel, isFollowed: following } : reel)));
      setFollowingStates((prev) => ({ ...prev, [userId]: following }));
      followUpdateEmitter.emit({ type: following ? "follow" : "unfollow", userId });
      toastSuccess(following ? `Now following ${username}` : `Unfollowed ${username}`);
    } catch (error) {
      toastError(getErrorMessage(error));
    }
  }, []);
  const handleFollowUser = handleToggleFollow;
  const handleUnfollowUser = handleToggleFollow;

  // The reel the three-dots menu was opened on; its owner gets "Delete" instead of "Report".
  const menuReel = reels.find((r) => r.id === currentReelForMenu);
  const menuReelIsMine = !!menuReel && !!myUserId && menuReel.userId === myUserId;

  // Report sheet: backend id of the reel being reported, or null when closed.
  const [reportReelId, setReportReelId] = useState<string | null>(null);
  const handleReelReported = (reelId: string, alreadyReported: boolean) => {
    setReportReelId(null);
    toastSuccess(alreadyReported ? "Report updated. Thanks for letting us know." : "Thanks for reporting. Our team will review this reel.");
    // Hide it from this list so the reporter doesn't keep seeing it.
    const remaining = reels.filter((r) => String(r._backendId || r.id) !== reelId);
    setReels(remaining);
    if (remaining.length === 0) safeBack("/(main)/home");
  };

  const confirmDeleteReel = (reel: any) => {
    if (!reel) return;
    Alert.alert("Delete this post?", "This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const result = await deletePost(String(reel._backendId || reel.id));
          if (!result.success) {
            toastError(result.message || "Couldn't delete this post.");
            return;
          }
          toastSuccess("Post deleted");
          const remaining = reels.filter((r) => r.id !== reel.id);
          setReels(remaining);
          if (remaining.length === 0) safeBack("/(main)/home");
        },
      },
    ]);
  };

  // Opens the support sheet right away; the sheet loads the balance and explains what to do
  // when it's too low (before, a zero balance only flashed a toast and nothing opened).
  const handleSupportPress = useCallback((reelId: number, creatorId: string | undefined) => {
    setCurrentTipReelId(reelId);
    setCurrentTipCreatorId(creatorId);
    setTipModalVisible(true);
  }, []);

  const tabs = [
    { name: "Home", icon: HomeIconSVG, label: "Home" },
    { name: "Reel", icon: ReelIconSVG, label: "GullyReel" },
    { name: "Upload", icon: null, label: "Upload" },
    { name: "Search", icon: SearchIconSVG, label: "Search" },
    { name: "MyFame", icon: UserIconSVG, label: "MyFame" },
  ];

  // The reel whose share sheet is open.
  const shareReel = reels.find((r) => r.id === currentReelId);
  const canDownloadShareReel =
    !!shareReel && reelRules(shareReel.settings, !!myUserId && shareReel.userId === myUserId).canSave;

  const renderReel = useCallback(
    ({ item: reel, index }: { item: any; index: number }) => {
      // The creator's choices: which buttons and counts this viewer gets.
      const rules = reelRules(reel.settings, !!myUserId && reel.userId === myUserId);
      const isVisible = currentVisibleIndex === index;
      const anim = starAnimations.current.get(reel.id);
      const showAnimation = showStarAnimation === reel.id && isVisible && anim;
      const shouldLoadVideo =
        isFocused && currentVisibleIndex !== null && Math.abs(currentVisibleIndex - index) <= 1;
      return (
        <View style={styles.reelContainer}>
          <TouchableOpacity accessibilityLabel={isEntry(reel) ? "Reel video. Tap to play or pause, double tap to vote" : "Reel video. Tap to play or pause, double tap to like"}
            activeOpacity={1}
            onPress={() => {
              const now = Date.now();
              const DOUBLE_TAP_DELAY = 300;

              if (now - lastTap.current.time < DOUBLE_TAP_DELAY && lastTap.current.id === reel.id) {
                handleDoubleTap(reel.id);
                lastTap.current = { time: 0, id: null };
              } else {
                handleVideoTap(reel.id);
                lastTap.current = { time: now, id: reel.id };
              }
            }}
            style={styles.videoTouchable}
          >
            {shouldLoadVideo ? (
              <ReelVideoPlayer 
                reel={reel}
                isVisible={isVisible}
                videoRefs={videoRefs}
              />
            ) : (
              <View style={[styles.reelImage, { backgroundColor: "#120C07" }]}>
                {resolveMediaUrl(reel.thumbnail) ? (
                  <ReelPoster uri={resolveMediaUrl(reel.thumbnail) as string} />
                ) : null}
              </View>
            )}

            {showAnimation && (
              <Animated.View
                style={[
                  styles.starAnimationContainer,
                  {
                    transform: [{ scale: anim.scale }],
                    opacity: anim.opacity,
                  },
                ]}
                pointerEvents="none"
              >
                {isEntry(reel) ? (
                  <Star size={92} color={THEME_COLOR} fill={THEME_COLOR} strokeWidth={1.5} />
                ) : (
                  <Heart size={92} color="#FF3040" fill="#FF3040" strokeWidth={1.5} />
                )}
              </Animated.View>
            )}
          </TouchableOpacity>

          <View style={styles.overlay} pointerEvents="box-none">
            {/* Warm shade behind the name, caption and buttons so they stay readable on bright videos. */}
            <LinearGradient
              colors={["rgba(15,10,6,0)", "rgba(15,10,6,0.35)", "rgba(15,10,6,0.75)"]}
              locations={[0, 0.45, 1]}
              style={styles.bottomShade}
              pointerEvents="none"
            />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="More options"
              style={styles.threeDotsButton}
              onPress={() => {
                setCurrentReelForMenu(reel.id);
                threeDotsSlideAnim.setValue(height);
                setShowThreeDotsMenu(true);
                Animated.spring(threeDotsSlideAnim, {
                  toValue: 0,
                  useNativeDriver: true,
                  tension: 50,
                  friction: 8,
                }).start();
              }}
            >
              <EllipsisVertical color="#fff" size={24} />
            </TouchableOpacity>

            <View style={styles.rightActionContainer}>
              {/* Competition entries get Vote (and Support, never on your own reel) instead of Like. */}
              {isEntry(reel) ? (
                <>
                  <View style={styles.rightActionButton}>
                    {showVotePopup === reel.id && (
                    <Animated.View
                      style={[
                        styles.floatingXP,
                        {
                          opacity: votePopupAnim.interpolate({
                            inputRange: [0, 0.2, 0.8, 1],
                            outputRange: [0, 1, 1, 0],
                          }),
                          transform: [
                            {
                              translateY: votePopupAnim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0, -40],
                              }),
                            },
                            {
                              scale: votePopupAnim.interpolate({
                                inputRange: [0, 0.2, 1],
                                outputRange: [0.5, 1.2, 1],
                              }),
                            },
                          ],
                        },
                      ]}
                      pointerEvents="none"
                    >
                      <Text style={styles.floatingXPText}>{XP_AND_MISSIONS_ENABLED ? "+5 XP" : "Voted"}</Text>
                    </Animated.View>
                  )}
                    <TouchableOpacity
                      style={styles.rightActionButton}
                      onPress={() => {
                        // The server takes votes (and vote removals) only while the competition is live.
                        if (votingState(reel) === "open") handleLike(reel.id);
                        else showToast(votingState(reel) === "soon" ? "Voting opens soon" : "Voting has closed", "info");
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={reel.hasVoted ? `Remove vote, ${reel.votes} votes` : `Vote, ${reel.votes} votes`}
                      testID="reel-vote"
                    >
                      <Star
                        size={30}
                        strokeWidth={1.8}
                        color={reel.hasVoted ? THEME_COLOR : votingState(reel) === "open" ? "#fff" : "rgba(255,255,255,0.45)"}
                        fill={reel.hasVoted ? THEME_COLOR : "transparent"}
                      />
                      {countLabel(reel.votes) ? <Text style={styles.actionIconCount}>{countLabel(reel.votes)}</Text> : null}
                    </TouchableOpacity>
                  </View>
                  {tippingOn && !(myUserId && reel.userId === myUserId) ? (
                    <TouchableOpacity
                      style={styles.rightActionButton}
                      onPress={() => handleSupportPress(reel.id, reel.userId)}
                      accessibilityRole="button"
                      accessibilityLabel={`Support @${reel.username} with coins`}
                      testID="reel-support"
                    >
                      <HandHeart color="#fff" size={29} strokeWidth={1.8} />
                      <Text style={styles.actionIconCount}>Support</Text>
                    </TouchableOpacity>
                  ) : null}
                </>
              ) : (
                <TouchableOpacity
                  style={styles.rightActionButton}
                  onPress={() => handleLikeReel(reel.id)}
                  accessibilityRole="button"
                  accessibilityLabel={reel.isLiked ? "Unlike" : "Like"}
                  testID="reel-like"
                >
                  <Heart
                    size={30}
                    strokeWidth={1.8}
                    color={reel.isLiked ? "#FF3040" : "#fff"}
                    fill={reel.isLiked ? "#FF3040" : "transparent"}
                  />
                  {rules.showLikes && countLabel(reel.likes) ? <Text style={styles.actionIconCount}>{countLabel(reel.likes)}</Text> : null}
                </TouchableOpacity>
              )}

              {rules.canComment ? (
              <TouchableOpacity
                style={styles.rightActionButton}
                accessibilityRole="button"
                accessibilityLabel="Comments"
                onPress={() => {
                  setCurrentReelId(reel.id);
                  setCurrentReelBackendId(reel._backendId || String(reel.id));
                  
                  slideAnim.setValue(height);
                  setCommentModalVisible(true);
                  
                  Animated.timing(slideAnim, {
                    toValue: 0,
                    duration: 300,
                    useNativeDriver: true,
                  }).start();
                }}
              >
                <MessageCircle color="#fff" size={30} strokeWidth={1.8} />
                {rules.showComments && countLabel(reel.comments) ? <Text style={styles.actionIconCount}>{countLabel(reel.comments)}</Text> : null}
              </TouchableOpacity>
              ) : null}

              {rules.canShare ? (
              <TouchableOpacity
                style={styles.rightActionButton}
                onPress={() => {
                  // The share sheet follows this reel's choices, so it must know which reel it is for.
                  setCurrentReelId(reel.id);
                  slideAnim.setValue(height);
                  setShareModalVisible(true);
                  Animated.timing(slideAnim, {
                    toValue: 0,
                    duration: 300,
                    useNativeDriver: true,
                  }).start();
                }}
              >
                <Send color="#fff" size={28} strokeWidth={1.8} />
                {rules.showShares && countLabel(reel.shares) ? <Text style={styles.actionIconCount}>{countLabel(reel.shares)}</Text> : null}
              </TouchableOpacity>
              ) : null}

              {rules.canSave ? (
              <>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Download"
                style={styles.rightActionButton}
                onPress={() => {
                  setSelectedReelForDownload(reel);
                  setDownloadModalVisible(true);
                }}
              >
                <Download color="#fff" size={28} strokeWidth={1.8} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.rightActionButton}
                onPress={() => handleSave(reel.id)}
                accessibilityRole="button"
                accessibilityLabel={reel.isSaved ? "Remove from saved" : "Save reel"}
              >
                <Bookmark
                  size={28}
                  strokeWidth={1.8}
                  color={reel.isSaved ? THEME_COLOR : "#fff"}
                  fill={reel.isSaved ? THEME_COLOR : "transparent"}
                />
                {rules.showSaves && countLabel(reel.saves) ? <Text style={styles.actionIconCount}>{countLabel(reel.saves)}</Text> : null}
              </TouchableOpacity>
              </>
              ) : null}
            </View>

            {showPlayPauseIcon && showPlayPauseIcon.reelId === reel.id && (
              <View style={styles.playPauseIconContainer} pointerEvents="none">
                <Animated.View
                  style={[styles.playPauseIconWrapper, { opacity: playPauseIconOpacity }]}
                >
                  {showPlayPauseIcon.isPlaying ? (
                    <Play size={26} color="#fff" fill="#fff" style={{ marginLeft: 3 }} />
                  ) : (
                    <Pause size={26} color="#fff" fill="#fff" />
                  )}
                </Animated.View>
              </View>
            )}

            <View
              style={[styles.bottomContent, { bottom: BOTTOM_NAV_HEIGHT + scale(16) }]}
              pointerEvents="box-none"
            >
              <View style={styles.bottomInfoContainer}>
                <View style={styles.profileRow}>
                  <TouchableOpacity
                    style={styles.profileImageContainer}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${reel.username}'s profile`}
                    onPress={() => openAuthorProfile(reel.userId)}
                  >
                    <UserAvatar
                      uri={reel.userId && reel.userId === myUserId && myAvatar ? myAvatar : resolveMediaUrl(reel.profileImage)}
                      name={reel.userId && reel.userId === myUserId && myName ? myName : reel.username}
                      style={styles.profileImage}
                    />
                    {reel.userId !== myUserId && (
                      <View style={styles.followButton}>
                        <Text style={styles.followButtonText}>+</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${reel.username}'s profile`}
                    onPress={() => openAuthorProfile(reel.userId)}
                  >
                    <Text style={styles.username}>{reel.username}</Text>
                  </TouchableOpacity>
                  {reel.userId !== myUserId && (
                  <TouchableOpacity style={styles.followButtonBox}
                    onPress={() => {
                      const userId = reel.userId || "";
                      const isFollowing = followingStates[userId];
                      if (isFollowing) {
                        handleUnfollowUser(userId, reel.username, reel.id);
                      } else {
                        handleFollowUser(userId, reel.username, reel.id);
                      }
                    }}
                  >
                    <Text style={styles.followButtonBoxText}>
                      {reel.isFollowed || followingStates[reel.userId || ""] ? "Following" : "Follow"}
                    </Text>
                  </TouchableOpacity>
                  )}
                </View>

                {reel.competition ? (
                  <TouchableOpacity
                    style={styles.competitionTag}
                    onPress={() => openCompetition(reel.competition.id, reel.competition.status)}
                    accessibilityRole="button"
                    accessibilityLabel={`Competition entry: ${reel.competition.title}`}
                  >
                    <Trophy size={13} color={THEME_COLOR} strokeWidth={2.2} />
                    <Text style={styles.competitionTagText} numberOfLines={1}>
                      {reel.competition.title || "Competition entry"}
                    </Text>
                  </TouchableOpacity>
                ) : null}

                {rules.audience || reel.place || reel.madeWithAi ? (
                  <View style={[styles.tagRow, !!reel.competition && { marginTop: 0 }]}>
                    {rules.audience ? (
                      <View style={[styles.competitionTag, styles.tagInRow]} accessible accessibilityLabel={`Who can see this reel: ${rules.audience}`}>
                        <Lock size={13} color="#fff" strokeWidth={2.2} />
                        <Text style={styles.competitionTagText}>{rules.audience}</Text>
                      </View>
                    ) : null}
                    {reel.place ? (
                      <View style={[styles.competitionTag, styles.tagInRow]} accessible accessibilityLabel={`Place: ${reel.place}`}>
                        <MapPin size={13} color="#fff" strokeWidth={2.2} />
                        <Text style={styles.competitionTagText} numberOfLines={1}>{reel.place}</Text>
                      </View>
                    ) : null}
                    {reel.madeWithAi ? (
                      <View style={[styles.competitionTag, styles.tagInRow]} accessible accessibilityLabel="Made with AI">
                        <Sparkles size={13} color="#fff" strokeWidth={2.2} />
                        <Text style={styles.competitionTagText}>Made with AI</Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {reel.ctaLink?.url ? (
                  <TouchableOpacity
                    style={styles.ctaButton}
                    onPress={() => Linking.openURL(reel.ctaLink.url).catch(() => toastError("Couldn't open this link"))}
                    accessibilityRole="link"
                    accessibilityLabel={`${reel.ctaLink.label}: ${reel.ctaLink.url}`}
                  >
                    <Ionicons name="link" size={14} color="#fff" />
                    <Text style={styles.ctaButtonText} numberOfLines={1}>{reel.ctaLink.label}</Text>
                    <Ionicons name="chevron-forward" size={14} color="#fff" />
                  </TouchableOpacity>
                ) : null}

                {reel.caption ? (
                <View style={styles.captionContainer}>
                  <Text
                    style={styles.caption}
                    numberOfLines={expandedCaptions.has(reel.id) ? undefined : 2}
                  >
                    {reel.caption}
                  </Text>
                  {reel.caption.length > 100 && (
                    <TouchableOpacity
                      onPress={() => {
                        setExpandedCaptions((prev) => {
                          const newSet = new Set(prev);
                          if (newSet.has(reel.id)) newSet.delete(reel.id);
                          else newSet.add(reel.id);
                          return newSet;
                        });
                      }}
                    >
                      <Text style={styles.showMoreText}>
                        {expandedCaptions.has(reel.id) ? "Show less" : "Show more"}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
                ) : null}

                <View style={styles.musicRow}>
                  <Music2 color="#fff" size={15} strokeWidth={2} />
                  <Text style={styles.musicName} numberOfLines={1}>
                    {reel.musicName}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </View>
      );
    },
    [
      currentVisibleIndex,
      showStarAnimation,
      showVotePopup,
      handleDoubleTap,
      handleLike,
      handleLikeReel,
      isEntry,
      handleSave,
      handleSupportPress,
      tippingOn,
      myUserId,
      myAvatar,
      myName,
      followingStates,
      BOTTOM_NAV_HEIGHT,
      expandedCaptions,
      handleFollowUser,
      handleUnfollowUser,
      handleVideoTap,
      isFocused,
      playPauseIconOpacity,
      showPlayPauseIcon,
      slideAnim,
      threeDotsSlideAnim,
      votePopupAnim,
    ]
  );

  return (
    <GestureDetector gesture={tabSwipe}>
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar barStyle="light-content" backgroundColor="#000" translucent />

      <View style={styles.backButtonContainer}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" hitSlop={10} style={styles.backButton} onPress={handleBackPress}>
          <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
            <Path
              d="M19 12H5M12 19l-7-7 7-7"
              stroke="#fff"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </TouchableOpacity>
      </View>

      {isLoadingReels && reels.length === 0 ? (
        <SkeletonReel style={StyleSheet.absoluteFill} />
      ) : reels.length === 0 ? (
        <View style={feedStateStyles.center}>
          <EmptyState
            icon={reelsError ? "cloud-offline-outline" : "film-outline"}
            title={reelsError ? "Couldn't load reels" : params.competitionId ? "No entries yet" : "No reels yet"}
            text={reelsError || (params.competitionId ? "Entries in this competition will show up here." : "New reels will show up here.")}
            actionLabel={reelsError ? "Try again" : "Refresh"}
            onAction={() => loadFeed("initial")}
          />
        </View>
      ) : null}
      <FlatList
        ref={flatListRef}
        data={memoizedReels}
        renderItem={renderReel}
        keyExtractor={(item) => item.id.toString()}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.5}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={height}
        snapToAlignment="start"
        decelerationRate="fast"
        contentContainerStyle={styles.flatListContent}
        getItemLayout={(data: any, index: number) => ({
          length: height,
          offset: height * index,
          index,
        })}
        onViewableItemsChanged={onViewableItemsChangedRef.current}
        onScrollBeginDrag={onReelScrollBeginDrag}
        onScrollEndDrag={onReelScrollEndDrag}
        onMomentumScrollBegin={onReelMomentumScrollBegin}
        onMomentumScrollEnd={onReelMomentumScrollEnd}
        viewabilityConfig={{
          itemVisiblePercentThreshold: 50,
        }}
        // Keep one reel above and below mounted so their players start buffering before the
        // swipe (renderReel only creates players within ±1 of the visible reel).
        windowSize={3}
        maxToRenderPerBatch={2}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews={true}
        initialNumToRender={2}
        maintainVisibleContentPosition={null}
        onScrollToIndexFailed={(info) => {
          const wait = new Promise((resolve) => setTimeout(resolve, 500));
          wait.then(() => {
            flatListRef.current?.scrollToIndex({
              index: info.index,
              animated: false,
            });
          });
        }}
      />

      <Modal
        visible={commentModalVisible}
        transparent={true}
        animationType="none"
        onRequestClose={() => {
          Animated.timing(slideAnim, {
            toValue: height,
            duration: 300,
            useNativeDriver: true,
          }).start(() => setCommentModalVisible(false));
        }}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => {
            Animated.timing(slideAnim, {
              toValue: height,
              duration: 300,
              useNativeDriver: true,
            }).start(() => setCommentModalVisible(false));
          }}
        >
          <Animated.View
            style={[
              styles.gamifiedModal,
              { marginBottom: keyboardHeight, maxHeight: height - keyboardHeight - scale(48), transform: [{ translateY: slideAnim }] },
            ]}
          >
            <TouchableOpacity
              activeOpacity={1}
              onPress={(e) => e.stopPropagation()}
              style={{ flex: 1 }}
            >
              <View style={styles.handleBar} />

              <View style={styles.commentHeader}>
                <Text style={styles.commandPanelTitle}>COMMENTS</Text>
                <TouchableOpacity
                  onPress={() => {
                    Animated.timing(slideAnim, {
                      toValue: height,
                      duration: 300,
                      useNativeDriver: true,
                    }).start(() => setCommentModalVisible(false));
                  }}
                >
                  <Text style={styles.closeButton}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={{ flex: 1 }}>
                <KeyboardAvoidingView style={{ flex: 1 }}>
                  <ScrollView
                    style={styles.commentsList}
                    contentContainerStyle={{
                      flexGrow: 1,
                      paddingBottom: 20,
                    }}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                  >
                    {isLoadingComments ? (
                      <SkeletonList rows={6} avatarSize={36} />
                    ) : comments.length === 0 ? (
<<<<<<< HEAD
                      <EmptyState fill compact icon="chatbubble-outline" title="No comments yet" text="Be the first to say something." />
=======
                      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
                        <Text style={{ color: "#BBAA96", fontSize: 14 }}>No comments yet</Text>
                      </View>
>>>>>>> 63c4ea3e561070ced4ae8dfe0fa6cf9c5588236e
                    ) : (
                      <>
                      {comments.map((comment) => {
                      const commentLikeData = commentLikes.get(comment.id) || {
                        likes: comment.likes,
                        isLiked: comment.isLiked,
                      };
                      return (
                        <View key={comment.id} style={styles.cleanCommentRow}>
                          <View style={styles.commentItemInner}>
                            <UserAvatar uri={resolveMediaUrl(comment.avatar)} name={comment.username} style={styles.commentAvatar} />
                            <View style={styles.commentContent}>
                              <View style={styles.usernameRow}>
                                <Text style={styles.commentUsername}>{comment.username}</Text>
                                {XP_AND_MISSIONS_ENABLED && comment.level != null ? (
                                  <Text style={styles.levelText}>
                                    Lv.
                                    {comment.level}
                                  </Text>
                                ) : null}
                              </View>
                              <Text style={styles.commentText}>{comment.comment}</Text>

                              <View style={styles.commentActions}>
                                <TouchableOpacity
                                  onPress={() => {
                                    if (replyingToComment === comment.id) {
                                      setReplyingToComment(null);
                                      setCommentText("");
                                    } else {
                                      setReplyingToComment(comment.id);
                                      setCommentText(`@${comment.username} `);
                                    }
                                  }}
                                >
                                  <Text style={styles.commentReply}>
                                    {replyingToComment === comment.id ? "Cancel" : "Reply"}
                                  </Text>
                                </TouchableOpacity>
                                {comment.authorId && comment.authorId === myUserId ? (
                                  <TouchableOpacity onPress={() => handleDeleteComment(comment)} accessibilityLabel="Delete comment">
                                    <Text style={styles.commentReply}>Delete</Text>
                                  </TouchableOpacity>
                                ) : comment._backendId ? (
                                  <TouchableOpacity
                                    onPress={() => reportContent("comment", comment._backendId)}
                                    accessibilityLabel="Report comment"
                                  >
                                    <Text style={styles.commentReply}>Report</Text>
                                  </TouchableOpacity>
                                ) : null}
                              </View>

                              {comment.replies && comment.replies.length > 0 && (
                                <TouchableOpacity
                                  onPress={() => {
                                    setExpandedReplies((prev) => {
                                      const newSet = new Set(prev);
                                      if (newSet.has(comment.id)) newSet.delete(comment.id);
                                      else newSet.add(comment.id);
                                      return newSet;
                                    });
                                  }}
                                  style={styles.viewRepliesButton}
                                >
                                  <Text style={styles.viewRepliesText}>
                                    {expandedReplies.has(comment.id)
                                      ? `—  Hide ${comment.replies.length} ${comment.replies.length === 1 ? "reply" : "replies"}`
                                      : `—  View ${comment.replies.length} ${comment.replies.length === 1 ? "reply" : "replies"}`}
                                  </Text>
                                </TouchableOpacity>
                              )}
                            </View>

                            <TouchableOpacity
                              style={styles.commentLikeButton}
                              onPress={() => handleToggleCommentLike(comment)}
                            >
                              <StarIcon
                                filled={commentLikeData.isLiked}
                                color="#95836F"
                                size={16}
                                themeColor={THEME_COLOR}
                              />
                              <Text
                                style={[
                                  styles.commentLikeCount,
                                  commentLikeData.isLiked && {
                                    color: THEME_COLOR,
                                  },
                                ]}
                              >
                                {commentLikeData.likes}
                              </Text>
                            </TouchableOpacity>
                          </View>

                          {expandedReplies.has(comment.id) &&
                            comment.replies &&
                            comment.replies.length > 0 && (
                              <View style={styles.repliesContainer}>
                                {comment.replies.map((reply: { id: number; _backendId?: string; authorId?: string; likes: number; isLiked: boolean; avatar?: string; username: string; level: number; comment: string }) => {
                                  const replyLikeData = commentLikes.get(reply.id) || {
                                    likes: reply.likes,
                                    isLiked: reply.isLiked,
                                  };
                                  return (
                                    <View key={reply.id} style={styles.cleanReplyRow}>
                                      <UserAvatar uri={resolveMediaUrl(reply.avatar)} name={reply.username} style={styles.replyAvatar} />
                                      <View style={styles.replyContent}>
                                        <View style={styles.usernameRow}>
                                          <Text style={styles.replyUsername}>{reply.username}</Text>
                                          {XP_AND_MISSIONS_ENABLED && reply.level != null ? (
                                            <Text style={styles.levelTextSub}>
                                              Lv.
                                              {reply.level}
                                            </Text>
                                          ) : null}
                                        </View>
                                        <Text style={styles.replyText}>{reply.comment}</Text>
                                        {reply.authorId && reply.authorId === myUserId ? (
                                          <TouchableOpacity onPress={() => handleDeleteComment(reply)} accessibilityLabel="Delete reply">
                                            <Text style={[styles.commentReply, { marginTop: 4 }]}>Delete</Text>
                                          </TouchableOpacity>
                                        ) : reply._backendId ? (
                                          <TouchableOpacity
                                            onPress={() => reportContent("comment", reply._backendId as string)}
                                            accessibilityLabel="Report reply"
                                          >
                                            <Text style={[styles.commentReply, { marginTop: 4 }]}>Report</Text>
                                          </TouchableOpacity>
                                        ) : null}
                                      </View>
                                      <TouchableOpacity
                                        style={styles.commentLikeButton}
                                        onPress={() => handleToggleCommentLike(reply)}
                                      >
                                        <StarIcon
                                          filled={replyLikeData.isLiked}
                                          color="#95836F"
                                          size={14}
                                          themeColor={THEME_COLOR}
                                        />
                                        <Text
                                          style={[
                                            styles.commentLikeCount,
                                            replyLikeData.isLiked && {
                                              color: THEME_COLOR,
                                            },
                                          ]}
                                        >
                                          {replyLikeData.likes}
                                        </Text>
                                      </TouchableOpacity>
                                    </View>
                                  );
                                })}
                              </View>
                            )}
                        </View>
                      );
                    })}
                      {commentsHasMore ? (
                        <TouchableOpacity
                          onPress={loadMoreComments}
                          disabled={loadingMoreComments}
                          style={{ alignItems: "center", paddingVertical: 14 }}
                          accessibilityLabel="Load more comments"
                        >
                          {loadingMoreComments ? (
                            <ActivityIndicator size="small" color={THEME_COLOR} />
                          ) : (
                            <Text style={[styles.commentReply, { color: THEME_COLOR }]}>Load more comments</Text>
                          )}
                        </TouchableOpacity>
                      ) : null}
                      </>
                    )}
                  </ScrollView>

                  <View style={styles.gamifiedInputWrapper}>
                    <View style={styles.gamifiedInputContainer}>
                      <UserAvatar uri={myAvatar} name={myName} style={styles.commentInputAvatar} />
                      <TextInput
                        style={styles.commentInput}
                        placeholder="Add a comment..."
                        placeholderTextColor="#BBAA96"
                        autoFocus
                        value={commentText}
                        onChangeText={setCommentText}
                        multiline
                        maxLength={500}
                      />
                      <TouchableOpacity
                        style={styles.sendCommentButton}
                        onPress={handlePostComment}
                        disabled={!commentText.trim()}
                      >
                        <Text style={styles.sendCommentText}>Send</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </KeyboardAvoidingView>
              </View>
            </TouchableOpacity>
          </Animated.View>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={shareModalVisible}
        transparent={true}
        animationType="none"
        onRequestClose={() => {
          Animated.timing(slideAnim, {
            toValue: height,
            duration: 300,
            useNativeDriver: true,
          }).start(() => {
            setShareModalVisible(false);
            setShowMoreShareOptions(false);
          });
        }}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => {
            Animated.timing(slideAnim, {
              toValue: height,
              duration: 300,
              useNativeDriver: true,
            }).start(() => {
              setShareModalVisible(false);
              setShowMoreShareOptions(false);
            });
          }}
        >
          <Animated.View
            style={[
              styles.shareModal,
              {
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            <TouchableOpacity activeOpacity={1} onPress={(e) => e.stopPropagation()}>
              <View style={styles.handleBar} />

              <View style={styles.shareHeader}>
                <Text style={styles.shareHeaderTitle}>Share</Text>
                <TouchableOpacity
                  onPress={() => {
                    Animated.timing(slideAnim, {
                      toValue: height,
                      duration: 300,
                      useNativeDriver: true,
                    }).start(() => {
                      setShareModalVisible(false);
                      setShowMoreShareOptions(false);
                    });
                  }}
                >
                  <Text style={styles.closeButton}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.friendsSection}>
                <Text style={styles.sectionTitle}>Send to</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.friendsList}
                >
                  {isLoadingShareFollowers ? (
                    <ActivityIndicator
                      size="small"
                      color="#EC9A15"
                      style={{ marginHorizontal: spacing.lg }}
                    />
                  ) : shareModalFollowers.length > 0 ? (
                    shareModalFollowers.map((friend) => (
                      <TouchableOpacity
                        key={friend.id}
                        style={styles.friendItem}
                        onPress={() => sendReelToFollower(friend)}
                        disabled={sentShareTo.has(friend.id)}
                        accessibilityLabel={`Send to ${friend.name}`}
                      >
                        <UserAvatar uri={resolveMediaUrl(friend.avatar)} name={friend.name} style={styles.friendAvatar} />
                        <Text style={styles.friendName} numberOfLines={1}>
                          {sentShareTo.has(friend.id) ? "Sent" : friend.name}
                        </Text>
                      </TouchableOpacity>
                    ))
                  ) : (
                    <Text
                      style={[
                        styles.friendName,
                        { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
                      ]}
                    >
                      No followers yet
                    </Text>
                  )}
                </ScrollView>
              </View>

              <View style={styles.shareOptionsSection}>
                <Text style={styles.sectionTitle}>Share to</Text>
                <ScrollView
                  ref={shareScrollViewRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.shareOptionsList}
                >
                  <TouchableOpacity style={styles.shareOption} onPress={() => handleShare("copy")}>
                    <View style={[styles.shareOptionIconCircle, { backgroundColor: "#FFFFFF26" }]}>
                      <MaterialCommunityIcons name="link-variant" size={scale(26)} color="#fff" />
                    </View>
                    <Text style={styles.shareOptionName} numberOfLines={1}>
                      Copy Link
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.shareOption}
                    onPress={() => handleShare("whatsapp")}
                  >
                    <View
                      style={[
                        styles.shareOptionIconCircle,
                        {
                          backgroundColor: "#25D36620",
                        },
                      ]}
                    >
                      <MaterialCommunityIcons name="whatsapp" size={scale(26)} color="#25D366" />
                    </View>
                    <Text style={styles.shareOptionName} numberOfLines={1}>
                      WhatsApp
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.shareOption}
                    onPress={() => handleShare("whatsappstatus")}
                  >
                    <View
                      style={[
                        styles.shareOptionIconCircle,
                        {
                          backgroundColor: "#25D36620",
                        },
                      ]}
                    >
                      <MaterialCommunityIcons name="progress-clock" size={scale(26)} color="#25D366" />
                    </View>
                    <Text style={styles.shareOptionName} numberOfLines={1}>
                      Status
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.shareOption}
                    onPress={() => handleShare("instagram")}
                  >
                    <View
                      style={[
                        styles.shareOptionIconCircle,
                        {
                          backgroundColor: "#E4405F20",
                        },
                      ]}
                    >
                      <MaterialCommunityIcons name="instagram" size={scale(26)} color="#E4405F" />
                    </View>
                    <Text style={styles.shareOptionName} numberOfLines={1}>
                      Instagram
                    </Text>
                  </TouchableOpacity>

                  {showMoreShareOptions && (
                    <>
                      <TouchableOpacity
                        style={styles.shareOption}
                        onPress={() => handleShare("snapchat")}
                      >
                        <View
                          style={[
                            styles.shareOptionIconCircle,
                            {
                              backgroundColor: "#FFEC0620",
                            },
                          ]}
                        >
                          <MaterialCommunityIcons name="snapchat" size={scale(26)} color="#FFFC00" />
                        </View>
                        <Text style={styles.shareOptionName} numberOfLines={1}>
                          Snapchat
                        </Text>
                      </TouchableOpacity>
                      {canDownloadShareReel ? (
                      <TouchableOpacity
                        style={styles.shareOption}
                        onPress={() => handleShare("download")}
                      >
                        <View
                          style={[
                            styles.shareOptionIconCircle,
                            {
                              backgroundColor: "#FFFFFF26",
                            },
                          ]}
                        >
                          <MaterialCommunityIcons name="download" size={scale(26)} color="#fff" />
                        </View>
                        <Text style={styles.shareOptionName} numberOfLines={1}>
                          Download
                        </Text>
                      </TouchableOpacity>
                      ) : null}
                      <TouchableOpacity
                        style={styles.shareOption}
                        onPress={() => handleShare("facebook")}
                      >
                        <View
                          style={[
                            styles.shareOptionIconCircle,
                            {
                              backgroundColor: "#485a9620",
                            },
                          ]}
                        >
                          <MaterialCommunityIcons name="facebook" size={scale(26)} color="#4267B2" />
                        </View>
                        <Text style={styles.shareOptionName} numberOfLines={1}>
                          Facebook
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.shareOption}
                        onPress={() => handleShare("twitter")}
                      >
                        <View
                          style={[
                            styles.shareOptionIconCircle,
                            {
                              backgroundColor: "#1DA1F220",
                            },
                          ]}
                        >
                          <MaterialCommunityIcons name="twitter" size={scale(26)} color="#1DA1F2" />
                        </View>
                        <Text style={styles.shareOptionName} numberOfLines={1}>
                          Twitter
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}

                  {!showMoreShareOptions && (
                    <TouchableOpacity
                      style={styles.shareOption}
                      onPress={() => {
                        setShowMoreShareOptions(true);
                        
                        setTimeout(() => {
                          shareScrollViewRef.current?.scrollToEnd({
                            animated: true,
                          });
                        }, 100);
                      }}
                    >
                      <View
                        style={[
                          styles.shareOptionIconCircle,
                          {
                            backgroundColor: "#FFFFFF26",
                          },
                        ]}
                      >
                        <MaterialCommunityIcons name="dots-horizontal" size={scale(28)} color="#fff" />
                      </View>
                      <Text style={styles.shareOptionName} numberOfLines={1}>
                        More
                      </Text>
                    </TouchableOpacity>
                  )}
                </ScrollView>
              </View>
            </TouchableOpacity>
          </Animated.View>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={showThreeDotsMenu}
        transparent={true}
        animationType="none"
        onRequestClose={() => {
          Animated.timing(threeDotsSlideAnim, {
            toValue: height,
            duration: 300,
            useNativeDriver: true,
          }).start(() => setShowThreeDotsMenu(false));
        }}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => {
            Animated.timing(threeDotsSlideAnim, {
              toValue: height,
              duration: 300,
              useNativeDriver: true,
            }).start(() => setShowThreeDotsMenu(false));
          }}
        >
          <Animated.View
            style={[styles.commandPanelModal, { transform: [{ translateY: threeDotsSlideAnim }] }]}
          >
            <TouchableOpacity activeOpacity={1} onPress={(e) => e.stopPropagation()}>
              <View style={styles.handleBar} />

              <Text style={styles.commandPanelTitle}>OPTIONS</Text>

              <View style={styles.commandGrid}>

                <TouchableOpacity
                  style={styles.commandItem}
                  onPress={() => {
                    Animated.timing(threeDotsSlideAnim, {
                      toValue: height,
                      duration: 300,
                      useNativeDriver: true,
                    }).start(() => {
                      setShowThreeDotsMenu(false);
                      showToast("Feed preferences aren't available yet.", "info");
                    });
                  }}
                >
                  <View style={styles.commandIconBox}>
                    <HeartIcon color="#EC9A15" size={22} />
                  </View>
                  <Text style={styles.commandItemText}>Interested</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.commandItem}
                  onPress={() => {
                    Animated.timing(threeDotsSlideAnim, {
                      toValue: height,
                      duration: 300,
                      useNativeDriver: true,
                    }).start(() => {
                      setShowThreeDotsMenu(false);
                      showToast("Feed preferences aren't available yet.", "info");
                    });
                  }}
                >
                  <View style={styles.commandIconBox}>
                    <BlockIcon color="#fff" size={22} />
                  </View>
                  <Text style={styles.commandItemText}>Not Interested</Text>
                </TouchableOpacity>

                {menuReelIsMine ? (
                <TouchableOpacity
                  style={[styles.commandItem, styles.commandItemDanger]}
                  onPress={() => {
                    Animated.timing(threeDotsSlideAnim, {
                      toValue: height,
                      duration: 300,
                      useNativeDriver: true,
                    }).start(() => {
                      setShowThreeDotsMenu(false);
                      confirmDeleteReel(menuReel);
                    });
                  }}
                >
                  <View
                    style={[
                      styles.commandIconBox,
                      {
                        backgroundColor: "rgba(255, 59, 48, 0.15)",
                      },
                    ]}
                  >
                    <MaterialCommunityIcons name="trash-can-outline" size={22} color="#FF3B30" />
                  </View>
                  <Text style={[styles.commandItemText, styles.commandTextDanger]}>Delete</Text>
                </TouchableOpacity>
                ) : (
                <TouchableOpacity
                  style={[styles.commandItem, styles.commandItemDanger]}
                  onPress={() => {
                    Animated.timing(threeDotsSlideAnim, {
                      toValue: height,
                      duration: 300,
                      useNativeDriver: true,
                    }).start(() => {
                      setShowThreeDotsMenu(false);
                      // POST /reels/:id/report with a reason picked in the sheet.
                      if (menuReel?._backendId) setReportReelId(String(menuReel._backendId));
                    });
                  }}
                >
                  <View
                    style={[
                      styles.commandIconBox,
                      {
                        backgroundColor: "rgba(255, 59, 48, 0.15)",
                      },
                    ]}
                  >
                    <FlagIcon size={22} />
                  </View>
                  <Text style={[styles.commandItemText, styles.commandTextDanger]}>Report</Text>
                </TouchableOpacity>
                )}
                {!menuReelIsMine && !!menuReel?.userId && (
                  <TouchableOpacity
                    style={[styles.commandItem, styles.commandItemDanger]}
                    onPress={() => {
                      Animated.timing(threeDotsSlideAnim, {
                        toValue: height,
                        duration: 300,
                        useNativeDriver: true,
                      }).start(() => {
                        setShowThreeDotsMenu(false);
                        const target = menuReel;
                        Alert.alert(
                          `Block ${target.username || "this user"}?`,
                          "You won't see their reels or comments. You can unblock them from Settings & Help > Blocked Users.",
                          [
                            { text: "Cancel", style: "cancel" },
                            {
                              text: "Block",
                              style: "destructive",
                              onPress: async () => {
                                try {
                                  await blockUser(target.userId, target.username);
                                } catch (error) {
                                  toastError(getErrorMessage(error));
                                  return;
                                }
                                setReels((prev) => prev.filter((r) => r.userId !== target.userId));
                                toastSuccess("User blocked");
                              },
                            },
                          ]
                        );
                      });
                    }}
                  >
                    <View style={[styles.commandIconBox, { backgroundColor: "rgba(255, 59, 48, 0.15)" }]}>
                      <MaterialCommunityIcons name="block-helper" size={20} color="#FF3B30" />
                    </View>
                    <Text style={[styles.commandItemText, styles.commandTextDanger]}>Block user</Text>
                  </TouchableOpacity>
                )}
              </View>

              <TouchableOpacity
                style={styles.commandCancelButton}
                onPress={() => {
                  Animated.timing(threeDotsSlideAnim, {
                    toValue: height,
                    duration: 300,
                    useNativeDriver: true,
                  }).start(() => setShowThreeDotsMenu(false));
                }}
              >
                <Text style={styles.commandCancelText}>Cancel</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          </Animated.View>
        </TouchableOpacity>
      </Modal>
      <Modal
        visible={downloadModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => !isDownloading && setDownloadModalVisible(false)}
      >
        <View style={[styles.modalOverlay, { justifyContent: "center", alignItems: "center" }]}>
          <View style={styles.downloadCard}>
            <Text style={styles.downloadTitle}>Save to Gallery?</Text>
            <Text style={styles.downloadSubtitle}>This will download the reel to your device.</Text>

            {isDownloading ? (
              <View style={styles.downloadingState}>
                <ActivityIndicator size="large" color="#EC9A15" />
                <Text style={styles.processingText}>Applying Watermark...</Text>
              </View>
            ) : (
              <View style={styles.downloadButtonRow}>
                <TouchableOpacity
                  style={styles.downloadCancelBtn}
                  onPress={() => setDownloadModalVisible(false)}
                >
                  <Text style={styles.downloadCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.downloadConfirmBtn}
                  onPress={() =>
                    selectedReelForDownload && executeDownloadWithWatermark(selectedReelForDownload)
                  }
                >
                  <Text style={styles.downloadConfirmText}>Download</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
      
      <BottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        tabs={tabs}
        onOpenDrawer={() => setDrawerVisible(true)}
      />

      <DrawerMenu visible={drawerVisible} onClose={() => setDrawerVisible(false)} />

      <InfoPopup
        visible={!!voteBlocked}
        icon={voteBlocked?.icon}
        title={voteBlocked?.title || ""}
        message={voteBlocked?.message || ""}
        onClose={() => setVoteBlocked(null)}
      />

      <ReportReelModal
        visible={!!reportReelId}
        reelId={reportReelId}
        onClose={() => setReportReelId(null)}
        onReported={handleReelReported}
      />

      {currentTipReelId !== null && (
        <SupportModal
          visible={tipModalVisible}
          onClose={() => {
            setTipModalVisible(false);
            setCurrentTipReelId(null);
            setCurrentTipCreatorId(undefined);
          }}
          reelId={reels.find((r) => r.id === currentTipReelId)?._backendId || ""}
          creatorId={currentTipCreatorId ?? ''}
          creatorName={
            reels.find((r) => r.id === currentTipReelId)?.username || "Creator"
          }
          onSupportSent={() => {
            if (currentTipReelId !== null) {
              try {
                setReels((prevReels) =>
                  prevReels.map((reel) =>
                    reel.id === currentTipReelId
                      ? {
                        ...reel,
                        tips: (reel.tips || 0) + 1,
                      }
                      : reel
                  )
                );
              } catch { /* intentionally ignored */
              }
            }
          }}
        />
      )}

    </SafeAreaView>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  
  logEntryCard: {
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderRadius: scale(16),
    padding: scale(14),
    marginBottom: scale(12),
    borderWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.06)",
  },
  commentItemInner: {
    flexDirection: "row",
  },

  viewRepliesButton: {
    marginTop: scale(10),
    marginBottom: scale(4),
    alignSelf: "flex-start",
  },
  viewRepliesText: {
    color: "#EC9A15", 
    fontSize: getFontSize(12),
    fontFamily: "Inter_700Bold",
  },
  levelText: {
    color: "#EC9A15",
    fontSize: getFontSize(11),
    fontFamily: "Inter_700Bold",
    fontStyle: "italic",
  },
  levelTextSub: {
    color: "#BBAA96",
    fontSize: getFontSize(10),
    fontFamily: "Inter_700Bold",
    fontStyle: "italic",
  },
  repliesContainer: {
    marginTop: scale(12),
    paddingLeft: scale(44),
  },
  logReplyCard: {
    flexDirection: "row",
    marginBottom: scale(12), 
  },
  replyAvatar: {
    width: scale(22), 
    height: scale(22),
    borderRadius: scale(11),
    marginRight: scale(10),
    marginTop: scale(2), 
  },
  replyContent: {
    flex: 1,
  },
  replyUsername: {
    color: "#fff",
    fontSize: getFontSize(13),
    fontFamily: "Inter_600SemiBold",
  },
  replyText: {
    color: "#fff",
    fontSize: getFontSize(13), fontFamily: "Inter_400Regular",
    lineHeight: scale(18),
    marginTop: scale(2),
    marginBottom: scale(4),
  },
  replyActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
  },
  levelBadgeSub: {
    backgroundColor: "rgba(255, 228, 190, 0.08)",
    paddingHorizontal: scale(6),
    paddingVertical: scale(2),
    borderRadius: scale(6),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 228, 190, 0.15)",
  },
  levelBadgeTextSub: {
    color: "#BBAA96",
    fontSize: getFontSize(9),
    fontFamily: "Inter_700Bold",
    textTransform: "uppercase",
  },

  viewRepliesLine: {
    width: scale(24),
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    marginRight: scale(8),
  },

  repliesSpine: {
    position: "absolute",
    left: scale(15), 
    top: scale(-12), 
    bottom: scale(20), 
    width: 1.5,
    backgroundColor: "rgba(255, 228, 190, 0.15)", 
  },

  replyThreadPeg: {
    position: "absolute",
    left: scale(-29), 
    top: scale(11), 
    width: scale(20), 
    height: 1.5,
    backgroundColor: "rgba(255, 228, 190, 0.15)",
  },
  cleanCommentRow: {
    paddingVertical: scale(14), 
    backgroundColor: "transparent",
  },
  cleanReplyRow: {
    flexDirection: "row",
    marginTop: scale(12),
  },
  replyThreadConnector: {
    position: "absolute",
    left: 0,
    top: scale(12), 
    width: scale(12),
    height: 1.5,
    backgroundColor: "rgba(255, 228, 190, 0.15)", 
  },

  gamifiedModal: {
    backgroundColor: "#2A1B0D", 
    borderTopLeftRadius: scale(24),
    borderTopRightRadius: scale(24),
    height: height * 0.7,
    borderTopWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.08)", 
    shadowColor: "#EC9A15",
    shadowOffset: { width: 0, height: -5 },
    shadowOpacity: 0.15,
    shadowRadius: 15,
    elevation: 10,
    paddingTop: scale(10), 
  },
  handleBar: {
    width: scale(40),
    height: scale(4),
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    borderRadius: scale(2),
    alignSelf: "center",
    marginBottom: scale(8), 
  },
  commentHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    
  },

  usernameRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: scale(4),
    gap: scale(6),
  },
  levelBadge: {
    backgroundColor: "rgba(236, 154, 21, 0.15)",
    paddingHorizontal: scale(6),
    paddingVertical: scale(2),
    borderRadius: scale(6),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(236, 154, 21, 0.4)",
  },
  levelBadgeText: {
    color: "#EC9A15",
    fontSize: getFontSize(9),
    fontFamily: "Inter_700Bold",
    textTransform: "uppercase",
  },
  gamifiedInputWrapper: {
    paddingHorizontal: spacing.lg,
    paddingTop: scale(8),
    paddingBottom: Platform.OS === "ios" ? scale(32) : scale(20),
    backgroundColor: "#2A1B0D", 
  },
  gamifiedInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.4)", 
    borderRadius: scale(24),
    paddingHorizontal: scale(6),
    paddingVertical: scale(6),
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
    minHeight: scale(56),
  },
  gamifiedInput: {
    flex: 1,
    color: "#fff",
    fontSize: getFontSize(14), fontFamily: "Inter_400Regular",
    paddingHorizontal: scale(12),
    maxHeight: scale(100),
  },
  gamifiedPostButton: {
    backgroundColor: "rgba(236, 154, 21, 0.2)",
    paddingHorizontal: scale(16),
    paddingVertical: scale(10),
    borderRadius: scale(20),
    borderWidth: 1,
    borderColor: "rgba(236, 154, 21, 0.5)",
  },
  gamifiedPostButtonDisabled: {
    backgroundColor: "transparent",
    borderColor: "transparent",
  },
  gamifiedPostButtonText: {
    color: "#EC9A15",
    fontSize: getFontSize(12),
    fontFamily: "Inter_700Bold",
    letterSpacing: 1,
  },
  gamifiedPostButtonTextDisabled: {
    color: "#BBAA96",
  },
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  backButtonContainer: {
    position: "absolute",
    top: Platform.OS === "ios" ? scale(50) : scale(40),
    left: spacing.lg,
    zIndex: 10,
  },
  integratedCommentRow: {
    paddingVertical: scale(14),
    borderBottomWidth: StyleSheet.hairlineWidth, 
    borderBottomColor: "rgba(236, 154, 21, 0.15)", 
    backgroundColor: "transparent", 
  },
  integratedReplyRow: {
    flexDirection: "row",
    marginTop: scale(12),
    paddingTop: scale(12),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255, 255, 255, 0.05)", 
    paddingLeft: scale(20), 
  },
  backButton: {
    width: scale(40),
    height: scale(40),
    minWidth: scale(40),
    minHeight: scale(40),
    justifyContent: "center",
    alignItems: "center",
  },
  flatListContent: {
    paddingBottom: 0,
  },
  reelContainer: {
    width: width,
    height: height,
    position: "relative",
    backgroundColor: "#000",
    overflow: "hidden",
  },
  playbackFailed: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#120C07",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 10,
  },
  playbackFailedTitle: { color: "#fff", fontSize: 18, fontFamily: "Inter_700Bold", textAlign: "center" },
  playbackFailedText: { color: "#BBAA96", fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
  playbackFailedButton: {
    marginTop: 8,
    backgroundColor: "#EC9A15",
    borderRadius: 24,
    paddingHorizontal: 28,
    paddingVertical: 10,
  },
  playbackFailedButtonText: { color: "#fff", fontFamily: "Inter_700Bold", fontSize: 15 },
  reelBuffering: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  reelImage: {
    width: "100%",
    height: "100%",
    backgroundColor: "#000",
    alignSelf: "center",
  },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 0,
    paddingBottom: 0,
    paddingTop: 0,
  },
  videoTouchable: {
    width: "100%",
    height: "100%",
  },
  starAnimationContainer: {
    position: "absolute",
    top: "50%",
    left: "50%",
    marginLeft: scale(-40),
    marginTop: scale(-40),
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
  },
  playPauseIconContainer: {
    position: "absolute",
    top: "50%",
    left: "50%",
    marginLeft: scale(-40),
    marginTop: scale(-40),
    alignItems: "center",
    justifyContent: "center",
    zIndex: 999,
  },
  playPauseIconWrapper: {
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    borderRadius: 30,
    width: 60,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
  },

  gamifiedCommentCard: {
    backgroundColor: "rgba(255, 255, 255, 0.03)", 
    borderRadius: scale(16),
    padding: scale(12),
    marginBottom: scale(12),
    borderWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.08)",
  },

  gamifiedReplyCard: {
    flexDirection: "row",
    marginTop: scale(12),
    paddingTop: scale(12),
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.05)",
    paddingLeft: scale(8), 
  },

  threeDotsButton: {
    position: "absolute",
    top: Platform.OS === "ios" ? scale(50) : scale(40),
    right: spacing.lg,
    width: scale(44),
    height: scale(44),
    minWidth: scale(44),
    minHeight: scale(44),
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
    backgroundColor: "rgba(15, 10, 6, 0.35)",
    borderRadius: scale(22),
  },
  bottomShade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "45%" },
  
  actionIconsContainer: {
    position: "absolute",
    right: scale(1),
    left: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 10,
  },
  
  bottomInfoContainer: {
    width: width * 0.75, 
    marginBottom: scale(12),
    paddingRight: scale(16), 
  },
  
  actionIconsGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(16), 
  },
  actionIconButton: {
    alignItems: "center",
    justifyContent: "center",
    gap: scale(4), 
    width: scale(50),
    height: scale(50),
    minWidth: scale(50),
    minHeight: scale(50),
  },
  
  horizontalLine: {
    position: "absolute",
    alignSelf: "center",
    width: scale(180),
    height: scale(0.6),
    backgroundColor: "#fff",
    opacity: 0.6,
    zIndex: 10,
  },
  questTracker: {
    position: "absolute",
    top: Platform.OS === "ios" ? scale(100) : scale(90), 
    left: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    paddingHorizontal: scale(10),
    paddingVertical: scale(6),
    borderRadius: scale(12),
    borderWidth: 1,
    borderColor: "rgba(236, 154, 21, 0.4)",
    zIndex: 10,
  },
  questIcon: {
    fontSize: getFontSize(18), fontFamily: "Inter_400Regular",
    marginRight: scale(6),
  },
  questTitle: {
    color: "#EC9A15",
    fontSize: getFontSize(10),
    fontFamily: "Inter_700Bold",
    textTransform: "uppercase",
  },
  questProgress: {
    color: "#fff",
    fontSize: getFontSize(11),
    fontFamily: "Inter_500Medium",
  },
  floatingXP: {
    position: "absolute",
    top: -28,
    alignSelf: "center",
    zIndex: 20,
  },
  floatingXPText: {
    color: "#FFD700", 
    fontSize: getFontSize(16),
    fontWeight: "900",
    fontStyle: "italic",
    textShadowColor: "rgba(0, 0, 0, 0.8)",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  actionIconCount: {
    color: "#F7F1E8",
    fontSize: getFontSize(12),
    fontFamily: "Inter_600SemiBold",
    textShadowColor: "rgba(0, 0, 0, 0.8)",
    textShadowOffset: { width: 0, height: scale(1) },
    textShadowRadius: scale(3),
    // No extra margins: spacing between buttons comes only from rightActionContainer's gap.
    textAlign: "center",
  },
  
  musicBarContainer: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: scale(12),
    paddingVertical: scale(8),
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    borderRadius: scale(20),
    zIndex: 10,
    maxWidth: scale(200),
    minWidth: scale(120),
  },
  actionButtons: {
    position: "absolute",
    right: scale(12),
    bottom: Platform.OS === "ios" ? scale(100) : scale(80),
    justifyContent: "flex-end",
    alignItems: "center",
    gap: scale(28),
  },
  actionButton: {
    alignItems: "center",
    gap: scale(6),
    minWidth: scale(50),
  },
  actionCount: {
    color: "#fff",
    fontSize: getFontSize(13),
    fontWeight: "600",
    textShadowColor: "rgba(0, 0, 0, 0.5)",
    textShadowOffset: { width: 0, height: scale(1) },
    textShadowRadius: scale(2),
  },
  threeDotsMenuModal: {
    backgroundColor: "#17100A",
    borderTopLeftRadius: scale(20),
    borderTopRightRadius: scale(20),
    paddingBottom: Platform.OS === "ios" ? scale(32) : scale(20),
    maxHeight: height * 0.5,
  },
  menuItem: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl,
    borderBottomWidth: scale(1),
    borderBottomColor: "#2F2318",
    borderWidth: scale(1),
    borderColor: "transparent",
    minHeight: scale(50),
  },
  menuItemText: {
    color: "#fff",
    fontSize: getFontSize(16), fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  menuItemTextDanger: {
    color: "#FF3B30",
  },

  captionContainer: {
    marginTop: scale(6),
    marginBottom: scale(4),
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 0,
    gap: scale(10),
    flexWrap: "nowrap",
  },
  // Outlined pill: quieter than a solid gold block next to the name.
  followButtonBox: {
    paddingHorizontal: scale(14),
    height: scale(30),
    justifyContent: "center",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(247, 241, 232, 0.7)",
    marginLeft: spacing.xs,
  },
  followButtonBoxText: {
    color: "#F7F1E8",
    fontSize: getFontSize(13),
    fontFamily: "Inter_600SemiBold",
  },
  profileImageContainer: {
    position: "relative",
  },
  profileImage: {
    width: scale(40),
    height: scale(40),
    borderRadius: scale(20),
    borderWidth: scale(1.5),
    borderColor: "rgba(247, 241, 232, 0.9)",
  },
  commandPanelModal: {
    backgroundColor: "#2A1B0D", 
    borderTopLeftRadius: scale(24),
    borderTopRightRadius: scale(24),
    paddingHorizontal: spacing.lg,
    paddingBottom: Platform.OS === "ios" ? scale(40) : scale(24),
    borderTopWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.08)", 
    shadowColor: "#EC9A15",
    shadowOffset: { width: 0, height: -5 },
    shadowOpacity: 0.15,
    shadowRadius: 15,
    elevation: 10,
  },
  commandPanelTitle: {
    color: "#9CA3AF",
    fontSize: getFontSize(12),
    fontFamily: "Inter_700Bold",
    letterSpacing: 1.5,
    marginBottom: scale(16),
    marginLeft: scale(4),
  },
  commandGrid: {
    gap: scale(10),
  },
  commandItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.05)", 
    borderRadius: scale(16),
    padding: scale(12),
    borderWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.08)",
  },
  commandItemDanger: {
    backgroundColor: "rgba(255, 59, 48, 0.05)",
    borderColor: "rgba(255, 59, 48, 0.2)",
  },
  commandIconBox: {
    width: scale(40),
    height: scale(40),
    borderRadius: scale(12),
    backgroundColor: "rgba(236, 154, 21, 0.15)", 
    alignItems: "center",
    justifyContent: "center",
    marginRight: scale(14),
  },
  commandItemText: {
    color: "#fff",
    fontSize: getFontSize(16),
    fontFamily: "Inter_600SemiBold",
  },
  commandTextDanger: {
    color: "#FF3B30",
  },
  commandCancelButton: {
    marginTop: scale(20),
    paddingVertical: scale(16),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    borderRadius: scale(25),
  },
  downloadCard: {
    width: wp(80),
    backgroundColor: "#1E1111",
    borderRadius: scale(16),
    padding: scale(20),
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 228, 190, 0.08)",
  },
  downloadTitle: {
    color: "#fff",
    fontSize: getFontSize(18),
    fontFamily: "Inter_700Bold",
    marginBottom: scale(8),
  },
  downloadSubtitle: {
    color: "#E3D7C8",
    fontSize: getFontSize(13), fontFamily: "Inter_400Regular",
    textAlign: "center",
    marginBottom: scale(20),
  },
  downloadingState: {
    alignItems: "center",
    marginVertical: scale(10),
  },
  processingText: {
    color: "#EC9A15",
    marginTop: scale(12),
    fontSize: getFontSize(14),
    fontFamily: "Inter_600SemiBold",
  },
  downloadButtonRow: {
    flexDirection: "row",
    gap: scale(12),
    width: "100%",
  },
  downloadCancelBtn: {
    flex: 1,
    paddingVertical: scale(12),
    borderRadius: scale(8),
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    alignItems: "center",
  },
  downloadConfirmBtn: {
    flex: 1,
    paddingVertical: scale(12),
    borderRadius: scale(8),
    backgroundColor: "#EC9A15",
    alignItems: "center",
  },
  downloadCancelText: {
    color: "#fff",
    fontFamily: "Inter_600SemiBold",
    fontSize: getFontSize(14),
  },
  downloadConfirmText: {
    color: "#fff",
    fontFamily: "Inter_700Bold",
    fontSize: getFontSize(14),
  },
  commandCancelText: {
    color: "#fff",
    fontSize: getFontSize(16),
    fontFamily: "Inter_700Bold",
  },
  followButton: {
    position: "absolute",
    bottom: scale(-2),
    right: scale(-2),
    width: scale(22),
    height: scale(22),
    borderRadius: scale(11),
    backgroundColor: "#EC9A15",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: scale(1.5),
    borderColor: "#17100A",
  },
  followButtonText: {
    color: "#17100A",
    fontSize: getFontSize(14),
    fontFamily: "Inter_700Bold",
  },
  username: {
    color: "#F7F1E8",
    fontSize: getFontSize(15),
    fontFamily: "Inter_700Bold",
    textShadowColor: "rgba(0, 0, 0, 0.8)", 
    textShadowOffset: { width: 0, height: scale(1) },
    textShadowRadius: scale(2),
  },
  caption: {
    color: "#ffffff", 
    fontSize: getFontSize(14),
    marginTop: 0,
    marginBottom: 0,
    lineHeight: scale(20),
    textShadowColor: "rgba(0, 0, 0, 0.8)",
    textShadowOffset: { width: 0, height: scale(1) },
    textShadowRadius: scale(3),
  },
  showMoreText: {
    color: "#EC9A15",
    fontSize: getFontSize(14),
    fontFamily: "Inter_600SemiBold",
    marginTop: scale(4),
    marginBottom: scale(10),
  },
  musicRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(6),
    marginTop: scale(4),
    marginBottom: spacing.sm,
  },
  musicName: {
    color: "#ffffff", 
    fontSize: getFontSize(13),
    flex: 1,
    fontWeight: "500",
    textShadowColor: "rgba(0, 0, 0, 0.8)",
    textShadowOffset: { width: 0, height: scale(1) },
    textShadowRadius: scale(3),
  },
  
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "flex-end",
  },
  commentModal: {
    backgroundColor: "#17100A",
    borderTopLeftRadius: scale(20),
    borderTopRightRadius: scale(20),
    height: height * 0.7,
    paddingBottom: Platform.OS === "ios" ? scale(32) : scale(20),
  },
  shareModal: {
    backgroundColor: "#17100A",
    borderTopLeftRadius: scale(20),
    borderTopRightRadius: scale(20),
    maxHeight: height * 0.6,
    paddingBottom: Platform.OS === "ios" ? scale(32) : scale(20),
  },

  commentHeaderTitle: {
    color: "#fff",
    fontSize: getFontSize(18),
    fontFamily: "Inter_700Bold",
  },
  closeButton: {
    color: "#fff",
    fontSize: getFontSize(24),
    fontFamily: "Inter_400Regular",
    minWidth: scale(44),
    minHeight: scale(44),
    textAlign: "center",
    textAlignVertical: "center",
  },
  commentsList: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    maxHeight: height * 0.5,
  },
  commentItem: {
    flexDirection: "row",
    paddingVertical: scale(12),
    borderBottomWidth: scale(1),
    borderBottomColor: "#2F2318",
    minHeight: scale(60),
  },
  commentAvatar: {
    width: scale(32),
    height: scale(32),
    borderRadius: scale(16),
    marginRight: scale(12),
  },
  commentContent: {
    flex: 1,
  },
  commentUsername: {
    color: "#fff",
    fontSize: getFontSize(14),
    fontFamily: "Inter_600SemiBold",
    marginBottom: scale(4),
  },
  commentText: {
    color: "#fff",
    fontSize: getFontSize(14), fontFamily: "Inter_400Regular",
    marginBottom: scale(6),
    lineHeight: scale(20),
  },
  commentActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
  },
  commentTime: {
    color: "#BBAA96",
    fontSize: getFontSize(12), fontFamily: "Inter_400Regular",
  },
  commentReply: {
    color: "#BBAA96",
    fontSize: getFontSize(12),
    fontFamily: "Inter_600SemiBold",
  },
  commentLikeButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(4),
    minWidth: scale(44),
    minHeight: scale(44),
    justifyContent: "center",
  },
  commentLikeCount: {
    color: "#BBAA96",
    fontSize: getFontSize(12), fontFamily: "Inter_400Regular",
  },
  commentInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingTop: scale(12),
    borderTopWidth: scale(1),
    borderTopColor: "#3A2B1D",
    gap: scale(12),
    minHeight: scale(60),
  },
  commentInputAvatar: {
    width: scale(32),
    height: scale(32),
    borderRadius: scale(16),
  },
  commentInput: {
    flex: 1,
    backgroundColor: "#2F2318",
    borderRadius: scale(20),
    paddingHorizontal: spacing.lg,
    paddingVertical: scale(10),
    color: "#fff",
    fontSize: getFontSize(14), fontFamily: "Inter_400Regular",
    maxHeight: scale(100),
    minHeight: scale(40),
  },
  sendCommentButton: {
    marginLeft: scale(8),
    paddingHorizontal: scale(12),
    paddingVertical: scale(8),
    backgroundColor: "#EC9A15",
    borderRadius: scale(16),
    justifyContent: "center",
    alignItems: "center",
  },
  sendCommentText: {
    color: "#000",
    fontSize: getFontSize(12),
    fontFamily: "Inter_600SemiBold",
  },
  postButton: {
    paddingHorizontal: spacing.lg,
    minWidth: scale(44),
    minHeight: scale(44),
    justifyContent: "center",
    alignItems: "center",
  },
  postButtonDisabled: {
    opacity: 0.5,
  },
  postButtonText: {
    color: "#EC9A15",
    fontSize: getFontSize(14),
    fontFamily: "Inter_600SemiBold",
  },
  postButtonTextDisabled: {
    color: "#BBAA96",
  },
  shareHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    borderBottomWidth: scale(1),
    borderBottomColor: "#3A2B1D",
    minHeight: scale(50),
  },
  shareHeaderTitle: {
    color: "#fff",
    fontSize: getFontSize(18),
    fontFamily: "Inter_700Bold",
  },
  friendsSection: {
    paddingVertical: spacing.lg,
    borderBottomWidth: scale(1),
    borderBottomColor: "#2F2318",
  },
  sectionTitle: {
    color: "#fff",
    fontSize: getFontSize(14),
    fontFamily: "Inter_600SemiBold",
    paddingHorizontal: spacing.lg,
    marginBottom: scale(12),
  },
  friendsList: {
    paddingHorizontal: spacing.lg,
  },
  friendItem: {
    alignItems: "center",
    marginRight: spacing.lg,
    width: scale(70),
  },
  friendAvatar: {
    width: scale(60),
    height: scale(60),
    borderRadius: scale(30),
    marginBottom: spacing.sm,
  },
  friendName: {
    color: "#fff",
    fontSize: getFontSize(12), fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  shareOptionsSection: {
    paddingVertical: spacing.lg,
  },
  shareOptionsList: {
    paddingHorizontal: spacing.lg,
  },
  shareOption: {
    alignItems: "center",
    marginRight: scale(20),
    width: scale(70),
  },
  shareOptionIconCircle: {
    width: scale(60),
    height: scale(60),
    borderRadius: scale(30),
    justifyContent: "center",
    alignItems: "center",
    marginBottom: spacing.sm,
  },
  shareOptionIconText: {
    fontSize: getFontSize(28), fontFamily: "Inter_400Regular",
    color: "#fff",
  },
  shareOptionName: {
    color: "#fff",
    fontSize: getFontSize(12), fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  shareIconImage: {
    width: scale(24),
    height: scale(24),
  },
  replyItem: {
    flexDirection: "row",
    paddingVertical: scale(8),
    paddingLeft: scale(44),
    marginTop: scale(8),
    borderTopWidth: scale(1),
    borderTopColor: "#2F2318",
  },

  rightActionContainer: {
    position: "absolute",
    right: scale(6),
    bottom: Platform.OS === "ios" ? scale(150) : scale(140),
    alignItems: "center",
    gap: scale(16),
    zIndex: 10,
  },
  rightActionButton: {
    alignItems: "center",
    justifyContent: "center",
    gap: scale(2),
  },
  
  
  competitionTag: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    maxWidth: "85%",
    paddingLeft: 8,
    paddingRight: 10,
    height: 26,
    borderRadius: 999,
    backgroundColor: "rgba(15, 10, 6, 0.6)",
    marginTop: 10,
    marginBottom: 8,
  },
  competitionTagText: { color: "#F7F1E8", fontSize: 12, fontFamily: "Inter_600SemiBold", flexShrink: 1 },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10, marginBottom: 8 },
  tagInRow: { marginTop: 0, marginBottom: 0, maxWidth: "100%" },
  ctaButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: "85%",
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#EC9A15",
    marginBottom: 8,
  },
  ctaButtonText: { color: "#FFFFFF", fontSize: 13, fontFamily: "Inter_700Bold", flexShrink: 1 },
  
  bottomContent: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg, 
    justifyContent: "flex-end",
    zIndex: 10,
    marginBottom: scale(4),
  },
});

const feedStateStyles = StyleSheet.create({
  center: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
    zIndex: 1,
  },
<<<<<<< HEAD
=======
  title: {
    color: "#E3D7C8",
    fontSize: 15, fontFamily: "Inter_700Bold",
    textAlign: "center",
  },
  retry: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: "#EC9A15",
  },
  retryText: {
    color: "#fff",
    fontWeight: "600",
  },
>>>>>>> 63c4ea3e561070ced4ae8dfe0fa6cf9c5588236e
});
