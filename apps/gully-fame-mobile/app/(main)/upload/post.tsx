import React, { useState, useRef } from "react";
import LocationPickerSheet, { currentPlaceIfAllowed, type PickedLocation } from "@/components/location/LocationPickerSheet";
import { ChevronRight, Eye, Hash, Link2, LocateFixed, MapPin, Music2, Sparkles, Trophy, X } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import KeyboardAvoidingScreen from "@/components/KeyboardAvoidingScreen";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Image,
  Dimensions,
  Modal,
  Animated,
  Switch,
  StatusBar,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { safeBack } from "@/utils/safeBack";
import { backToEditor, getWebCover, showSharing, useEditorOpen } from "@/utils/webPostFlow";
import { usePostWide } from "@/components/layout/postFrame";
import { resolveMediaUrl } from "@/utils/mediaUrl";
import { VideoView, useVideoPlayer } from "expo-video";
import { Image as ExpoImage } from "expo-image";
import Svg, { Path } from "react-native-svg";
import { BackIcon, TagIcon, ThreeDotsIcon } from "@/icons";
import { useAudioPlayer } from "expo-audio";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { isMusicTrack, resetEditor, setMusic } from "@/store/slices/editorSlice";
import { showToast } from "@/store/slices/postingSlice";
import { saveToGallery } from "@/utils/saveToGallery";
import { startPosting } from "@/services/postingService";
import { PHOTO_POST_SECONDS } from "@modules/video-editor/camera-module/utils/photoToVideo";
import { MusicLibraryModal } from "@/components/MusicLibraryModal";
import { clearCameraSession } from "@/utils/cameraSession";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { joinCompetition } from "@/api/services/competitionService";
import CompetitionEntrySheet, { type EntryCompetition } from "@/components/competition/CompetitionEntrySheet";
import {
  findEntryCategory,
  getCompetitionEntry,
  saveCompetitionEntry,
  selectionLabel,
  type CompetitionEntrySelection,
} from "@/utils/competitionEntry";
import { ApiError, getErrorMessage } from "@/api/client";
import type { ReelSettings } from "@/api/services/videoUploadService";
import { VISIBILITY_OPTIONS, settingsFromParam } from "@/utils/postSettings";
import { popup } from "@/theme/popup";

const { height } = Dimensions.get("window");

/** Web only: the browser version of Switch has its own colour for the "on" dot. */
const WHITE_THUMB = { activeThumbColor: "#fff" } as object;

// Tagging is hidden until the backend accepts tags on publish and has a user search to pick from.
// The modal listed two hard-coded sample users and the tags were never sent.
const TAGGING_ENABLED = false;

interface PostVideoPreviewProps {
  videoUri: string;
  playerRef: React.MutableRefObject<ReturnType<typeof useVideoPlayer> | null>;
  /** Chosen background music; plays with the (muted) video and restarts when the video loops. */
  musicUrl?: string;
  /** The editor window is open on top (web): no picture or sound from behind it. */
  paused?: boolean;
  /** Show the whole picture instead of filling the box. */
  whole?: boolean;
}

function PostVideoPreview({ videoUri, playerRef, musicUrl, paused, whole }: PostVideoPreviewProps) {
  const player = useVideoPlayer(videoUri, (player) => {
    player.loop = true;
    // Muted only when separate music plays over it; a baked video carries its own mixed sound.
    player.muted = !!musicUrl;
    player.timeUpdateEventInterval = 0.25;
    player.play();
  });
  const musicPlayer = useMusicPreview(musicUrl);

  // Keep the music in step with the looping video: when the video wraps to the start, so does the music.
  React.useEffect(() => {
    let last = 0;
    const sub = player.addListener("timeUpdate", ({ currentTime }) => {
      if (currentTime < last - 0.5) musicPlayer?.seekTo(0);
      last = currentTime;
    });
    return () => sub.remove();
  }, [player, musicPlayer]);

  React.useEffect(() => {
    playerRef.current = player;
  }, [player, playerRef]);

  React.useEffect(() => {
    if (!paused) return;
    player.pause();
    return () => {
      try {
        player.play();
      } catch {
        // The player is already released (screen closing).
      }
    };
  }, [player, paused]);

  return (
    <VideoView
      style={styles.video}
      player={player}
      contentFit={whole ? "contain" : "cover"}
    />
  );
}

/** Plays the chosen track on loop; returns the player (null when no track is chosen). */
function useMusicPreview(url?: string) {
  const audio = useAudioPlayer(url ? { uri: url } : null);
  React.useEffect(() => {
    if (!url) return;
    audio.loop = true;
    audio.volume = 0.8;
    audio.play();
    return () => {
      try {
        audio.pause();
      } catch {
        // The player is already released (screen closing).
      }
    };
  }, [audio, url]);
  return url ? audio : null;
}

/** Computer screens: who is posting, above the caption. */
function Author() {
  const [me, setMe] = useState<{ name: string; image: string | null } | null>(null);
  React.useEffect(() => {
    AsyncStorage.multiGet(["userFirstName", "userLastName", "userProfileImage"])
      .then(([[, first], [, last], [, image]]) => setMe({ name: [first, last].filter(Boolean).join(" "), image: image || null }))
      .catch(() => {});
  }, []);
  if (!me?.name) return null;
  const image = me.image ? resolveMediaUrl(me.image) : null;
  return (
    <View style={styles.author}>
      <Image source={image ? { uri: image } : require("@assets/images/default-avatar.png")} style={styles.authorImage} />
      <Text style={styles.rowTitle} numberOfLines={1}>{me.name}</Text>
    </View>
  );
}

export default function PostReelScreen() {
  const wide = usePostWide();
  const editorOpen = useEditorOpen();
  const params = useLocalSearchParams();
  const dispatch = useAppDispatch();
  // Same state as the editor's Audio tool: the first "audio-" track in editorSlice.
  const musicTrack = useAppSelector((state) => state.editor.audioTracks.find(isMusicTrack));
  // The editor's Link tool: published as the post's call-to-action button (ctaLink).
  const ctaLink = useAppSelector((state) => state.editor.links[0] ?? null);

  const clipsFromParams = params.clips
    ? (() => {
        try {
          return JSON.parse(params.clips as string);
        } catch {
          return [];
        }
      })()
    : [];
  // Only a file on the phone (the edited export) can be copied to the gallery; a reopened draft is a web URL.
  const canSaveCopy = /^file:/i.test(String(clipsFromParams[0]?.uri ?? ""));

  const insets = useSafeAreaInsets();
  const [caption, setCaption] = useState(params.caption ? String(params.caption) : "");
  const [hashtags, setHashtags] = useState<string[]>(() => {
    if (params.hashtags) {
      try {
        return JSON.parse(params.hashtags as string);
      } catch {
        return [];
      }
    }
    return [];
  });
  const [hashtagInput, setHashtagInput] = useState("");
  const selectedMusic = musicTrack ? `${musicTrack.title}${musicTrack.artist ? ` - ${musicTrack.artist}` : ""}` : null;
  const musicForUpload = musicTrack
    ? {
        trackId: musicTrack.trackId ?? "",
        title: musicTrack.title,
        artist: musicTrack.artist,
        startOffset: musicTrack.trimStart ?? 0,
        duration: musicTrack.duration || 0,
      }
    : null;

  const chooseMusic = (track: any) => {
    dispatch(
      setMusic({
        id: `audio-${Date.now()}`,
        trackId: track._id ?? track.id,
        title: track.title,
        artist: track.artist ?? "",
        url: track.url ?? track.audioUrl,
        startTime: 0,
        duration: track.duration ?? 0,
        volume: 0.8,
        trimStart: 0,
        trimEnd: 0,
        originalDuration: track.duration ?? 0,
      })
    );
    setShowMusicModal(false);
  };
  const removeMusic = () => {
    dispatch(setMusic(null));
    setShowMusicModal(false);
  };
  const [taggedPeople, setTaggedPeople] = useState<any[]>([]);
  const [location, setLocation] = useState<PickedLocation | null>(params.place ? { name: String(params.place) } : null);
  // Suggested place (only if location access is already allowed); the user taps it to add.
  const [suggestedPlace, setSuggestedPlace] = useState<PickedLocation | null>(null);
  React.useEffect(() => {
    let alive = true;
    currentPlaceIfAllowed().then((p) => alive && setSuggestedPlace(p));
    return () => {
      alive = false;
    };
  }, []);
  // The creator's own label: everyone who watches the reel sees "Made with AI".
  const [madeWithAi, setMadeWithAi] = useState(params.madeWithAi === "true");
  // Who can see the reel and what others may do with it; a reopened draft starts with its saved choices.
  const [startChoices] = useState(() => settingsFromParam(params.settings));
  const [chosenVisibility, setChosenVisibility] = useState(startChoices.visibility);
  const [allowShare, setAllowShare] = useState(startChoices.allowShare);
  const [allowSave, setAllowSave] = useState(startChoices.allowSave);
  // From the old editor's export step: also keep the finished video on the phone.
  const [saveCopy, setSaveCopy] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [showMusicModal, setShowMusicModal] = useState(false);
  const [showTagModal, setShowTagModal] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  // Competition entry: opened from a competition (route param) or picked below. Only Participant
  // accounts can enter; every account (Fan or Participant) can publish a normal post.
  const routeCompetitionId = params.competitionId ? String(params.competitionId) : null;
  const routeCompetitionName = params.competitionName ? String(params.competitionName) : "";
  const [isParticipant, setIsParticipant] = useState<boolean | null>(null);
  React.useEffect(() => {
    AsyncStorage.getItem("userRole")
      .then((role) => setIsParticipant(role === "participant" || role === "participants"))
      .catch(() => setIsParticipant(false));
  }, []);
  const [pickedCompetition, setPickedCompetition] = useState<{ id: string; title: string } | null>(null);
  const [checkingEntry, setCheckingEntry] = useState(false);
  // Fans never send a competitionId, even if a competition link opened this screen.
  const competitionId = isParticipant ? routeCompetitionId || pickedCompetition?.id || null : null;
  const competitionTitle = routeCompetitionId ? routeCompetitionName : pickedCompetition?.title || "";
  // Everyone votes on competition entries, so an entry is always public. The choice made before
  // comes back if the competition is taken off again.
  const visibility = competitionId ? "everyone" : chosenVisibility;

  // A competition entry needs the Category chosen when joining (mandatory).
  // They are saved per competition, so an entry started from a competition page already has them.
  const [savedEntry, setSavedEntry] = useState<{ id: string; selection: CompetitionEntrySelection | null } | null>(null);
  React.useEffect(() => {
    if (!competitionId) return;
    let cancelled = false;
    getCompetitionEntry(competitionId).then((selection) => {
      if (!cancelled) setSavedEntry({ id: competitionId, selection });
    });
    return () => {
      cancelled = true;
    };
  }, [competitionId]);
  const entry = savedEntry && savedEntry.id === competitionId ? savedEntry.selection : null;
  const needsEntryChoice = !!competitionId && !entry;
  // Opens the entry sheet for this competition, or (no competition yet) to pick one.
  const [entrySheet, setEntrySheet] = useState<"current" | "pick" | null>(null);

  const openCompetitionPicker = () => setEntrySheet("pick");

  // The sheet has validated the pick; join (already joined is fine) and remember it.
  const confirmEntry = async ({
    selection,
    competition,
  }: {
    selection: CompetitionEntrySelection;
    competition: EntryCompetition;
  }) => {
    try {
      await joinCompetition(competition.id);
    } catch (error) {
      if ((error as ApiError)?.key !== "already_joined") throw error;
    }
    await saveCompetitionEntry(competition.id, selection);
    if (!routeCompetitionId) setPickedCompetition({ id: competition.id, title: competition.title });
    setSavedEntry({ id: competition.id, selection });
    setEntrySheet(null);
  };

  const isPhoto = params.mediaType === "photo" || clipsFromParams[0]?.type === "photo";
  // Music and voiceovers are mixed into the video on the preview screen (bakeEdits), so the
  // post screen only shows the song's name for a video; it can't change the sound any more.
  const bakedAudio = (() => {
    try {
      return !!JSON.parse(String(params.editMetadata ?? "{}"))?.baked?.includes("audio");
    } catch {
      return false;
    }
  })();

  const [turnOffCommenting, setTurnOffCommenting] = useState(startChoices.commentsOff);
  const [hideLikeCount, setHideLikeCount] = useState(startChoices.hideLikeCount);
  const [hideCommentCount, setHideCommentCount] = useState(startChoices.hideCommentCount);
  const [hideShareCount, setHideShareCount] = useState(startChoices.hideShareCount);
  const [hideSaveCount, setHideSaveCount] = useState(startChoices.hideSaveCount);
  const [allowRemix, setAllowRemix] = useState(startChoices.allowRemix);
  // True while any post is uploading, so a second tap can't post twice.
  const isUploading = useAppSelector((state) => state.posting.phase === "running");

  const [slideAnim] = useState(() => new Animated.Value(height));
  const videoPlayer = useRef<ReturnType<typeof useVideoPlayer> | null>(null);

  const maxCaptionLength = 2200;
  const hashtagSuggestions = [
    "gullyfame",
    "trending",
    "viral",
    "fyp",
    "dance",
    "music",
    "comedy",
    "cooking",
  ];

  const handleAddHashtag = () => {
    const trimmedInput = hashtagInput.trim().replace(/^#/, ""); 
    if (trimmedInput && !hashtags.includes(trimmedInput)) {
      setHashtags([...hashtags, trimmedInput]);
      setHashtagInput("");
    }
  };

  const handleHashtagInputChange = (text: string) => {
    setHashtagInput(text);
  };

  const handleHashtagKeyPress = (e: any) => {
    if (e.nativeEvent.key === "Enter" || e.nativeEvent.key === " ") {
      handleAddHashtag();
    }
  };

  const handleRemoveHashtag = (tag: string) => {
    setHashtags(hashtags.filter((t) => t !== tag));
  };

  const openMoreOptions = () => {
    setShowMoreOptions(true);
    slideAnim.setValue(height);
    Animated.spring(slideAnim, {
      toValue: 0,
      useNativeDriver: true,
      tension: 50,
      friction: 8,
    }).start();
  };

  const closeMoreOptions = () => {
    Animated.timing(slideAnim, {
      toValue: height,
      duration: 300,
      useNativeDriver: true,
    }).start(() => setShowMoreOptions(false));
  };

  // Opened from "Continue your draft": the video is already on the server, so the
  // upload is skipped and the server promotes (or updates) that draft.
  const draftReelId = params.draftReelId ? String(params.draftReelId) : "";
  const draftThumb = params.draftThumb ? String(params.draftThumb) : "";

  const buildJob = (mode: "publish" | "draft", fileUri: string) => ({
    mode,
    mediaType: (isPhoto ? "photo" : "video") as "photo" | "video",
    fileUri,
    coverUri: getWebCover(fileUri),
    ...(draftReelId && /^https?:\/\//i.test(fileUri)
      ? { uploadedUrl: fileUri, ...(draftThumb ? { thumbnailUrl: draftThumb } : {}) }
      : {}),
    music:
      isPhoto && musicTrack?.url
        ? { url: musicTrack.url, volume: musicTrack.volume, startOffset: musicTrack.trimStart ?? 0 }
        : null,
    request: {
      // No placeholder: an empty caption stays empty (it used to become "Untitled Reel").
      title: caption,
      description: caption,
      duration: isPhoto
        ? PHOTO_POST_SECONDS
        : clipsFromParams.reduce((duration: number, clip: { duration?: number }) => duration + (clip.duration || 0), 0),
      resolution: "1080p" as const,
      fps: 30,
      tags: hashtags,
      music: musicForUpload ?? undefined,
      competitionId: competitionId || undefined,
      // The reel is linked to the competition's category chosen when joining.
      ...(competitionId && entry
        ? { category: findEntryCategory(entry.category)?.name }
        : {}),
      ...(ctaLink?.url ? { ctaLink: { label: ctaLink.label, url: ctaLink.url } } : {}),
      madeWithAi,
      ...(location ? { location } : {}),
      ...(draftReelId ? { draftReelId } : {}),
      settings: {
        visibility,
        commentsOff: turnOffCommenting,
        allowShare,
        allowSave,
        allowRemix,
        hideLikeCount,
        hideCommentCount,
        hideShareCount,
        hideSaveCount,
      } satisfies ReelSettings,
    },
  });

  const handlePost = async () => {
    if (isUploading || checkingEntry) return;
    const fileUri = clipsFromParams[0]?.uri;
    if (!fileUri) {
      dispatch(showToast({ message: "Nothing to post. Go back and record again.", kind: "error" }));
      return;
    }

    // A competition entry can't be posted without its category.
    if (needsEntryChoice) {
      setEntrySheet("current");
      return;
    }

    // Competition entry: check eligibility with the server before anything is uploaded.
    // POST /competitions/:id/join registers the user; "already joined" means they are eligible.
    // The server makes the final decision again when the reel is published.
    if (competitionId) {
      setCheckingEntry(true);
      try {
        await joinCompetition(competitionId);
      } catch (error) {
        if ((error as ApiError)?.key !== "already_joined") {
          setCheckingEntry(false);
          dispatch(
            showToast({
              message: getErrorMessage(error, "You can't enter this competition right now."),
              kind: "error",
            })
          );
          return;
        }
      }
      setCheckingEntry(false);
    }

    // Saved before the upload starts: the job may clean up the file when it finishes.
    if (saveCopy && canSaveCopy) {
      try {
        const saved = await saveToGallery(fileUri);
        dispatch(
          showToast(
            saved === "saved"
              ? { message: "A copy was saved to your gallery." }
              : { message: "No permission to save to your gallery. Your post is still uploading.", kind: "error" }
          )
        );
      } catch {
        dispatch(showToast({ message: "Couldn't save a copy to your gallery. Your post is still uploading.", kind: "error" }));
      }
    }

    // The upload runs in the background (postingService); progress shows in the banner on every screen.
    // Competition entries are published with competitionId (the job joins the competition first).
    const started = startPosting(buildJob("publish", fileUri));
    if (started) {
      clearCameraSession();
      dispatch(resetEditor());
      showSharing();
      router.dismissTo("/(main)/home" as any);
    }
  };

  // Drafts upload the video too (POST /reels/draft takes a video_url) and run in the background.
  const handleSaveDraft = () => {
    if (isUploading) return;
    const fileUri = clipsFromParams[0]?.uri;
    if (!fileUri) {
      dispatch(showToast({ message: "Nothing to save. Go back and record again.", kind: "error" }));
      return;
    }
    if (startPosting(buildJob("draft", fileUri))) {
      clearCameraSession();
      dispatch(resetEditor());
      showSharing();
      router.dismissTo("/(main)/home" as any);
    }
  };

  const postLabel = isUploading
    ? "Posting…"
    : checkingEntry
      ? "Checking…"
      : needsEntryChoice
        ? "Choose category"
        : competitionId
          ? "Post entry"
          : "Share";

  const videoPreview =
    isPhoto && clipsFromParams[0]?.uri ? (
      <ExpoImage source={{ uri: clipsFromParams[0].uri }} style={styles.video} contentFit={wide ? "contain" : "cover"} />
    ) : clipsFromParams.length > 0 && clipsFromParams[0]?.uri ? (
      <PostVideoPreview
        videoUri={clipsFromParams[0].uri}
        playerRef={videoPlayer}
        musicUrl={bakedAudio ? undefined : musicTrack?.url}
        paused={editorOpen}
        whole={wide}
      />
    ) : (
      <View style={[styles.video, styles.videoEmpty]}>
        <Ionicons name="videocam-off-outline" size={22} color="#95836F" />
      </View>
    );

  return (
    <KeyboardAvoidingScreen>
    <SafeAreaView style={styles.container} edges={["top"]}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />

      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" hitSlop={10} onPress={() => backToEditor() || safeBack("/(main)/home")} style={styles.headerButton}>
          <BackIcon />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>New reel</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="More options" onPress={openMoreOptions} style={styles.headerButton}>
            <ThreeDotsIcon />
          </TouchableOpacity>
          {wide ? (
            <TouchableOpacity
              style={[styles.headerShare, (isUploading || checkingEntry) && styles.postButtonDisabled]}
              onPress={handlePost}
              testID="upload-post"
              disabled={isUploading || checkingEntry}
              accessibilityRole="button"
            >
              <Text style={styles.headerShareText}>{postLabel}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={[styles.body, wide && styles.bodyWide]}>
      {wide ? <View style={styles.videoWide}>{videoPreview}</View> : null}
      <ScrollView
        style={[styles.scrollView, wide && styles.scrollWide]}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 96 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {wide ? <Author /> : null}
        {/* Video on the left, caption on the right (on computers the video has its own side) */}
        <View style={styles.composer}>
          {wide ? null : <View style={styles.videoPreview}>{videoPreview}</View>}
          <View style={[styles.captionBox, wide && styles.captionBoxWide]}>
            <TextInput
              style={styles.captionInput}
              placeholder="Write a caption…"
              testID="upload-caption"
              placeholderTextColor="#95836F"
              value={caption}
              onChangeText={setCaption}
              multiline
              maxLength={maxCaptionLength}
              textAlignVertical="top"
            />
            <Text style={styles.charCount}>
              {caption.length}/{maxCaptionLength}
            </Text>
          </View>
        </View>

        {/* Hashtags */}
        <View style={styles.section}>
          <View style={styles.hashtagField}>
            <Hash size={18} color="#BBAA96" />
            <TextInput
              style={styles.hashtagInput}
              placeholder="Add hashtags"
              testID="upload-hashtag-input"
              placeholderTextColor="#95836F"
              value={hashtagInput}
              onChangeText={handleHashtagInputChange}
              onSubmitEditing={handleAddHashtag}
              onKeyPress={handleHashtagKeyPress}
              returnKeyType="done"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {hashtagInput.trim().length > 0 && (
              <TouchableOpacity onPress={handleAddHashtag} style={styles.addHashtagButton} accessibilityRole="button">
                <Text style={styles.addHashtagText}>Add</Text>
              </TouchableOpacity>
            )}
          </View>
          {hashtagSuggestions.length > 0 && hashtagInput.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow} keyboardShouldPersistTaps="handled">
              {hashtagSuggestions
                .filter((sug) => sug.toLowerCase().includes(hashtagInput.toLowerCase().replace(/^#/, "")))
                .map((suggestion, index) => (
                  <TouchableOpacity
                    key={index}
                    style={styles.suggestionChip}
                    onPress={() => {
                      setHashtagInput(suggestion);
                      handleAddHashtag();
                    }}
                  >
                    <Text style={styles.suggestionText}>#{suggestion}</Text>
                  </TouchableOpacity>
                ))}
            </ScrollView>
          )}
          {hashtags.length > 0 && (
            <View style={styles.hashtagChips}>
              {hashtags.map((tag, index) => (
                <View key={index} style={styles.hashtagChip}>
                  <Text style={styles.hashtagChipText}>#{tag}</Text>
                  <TouchableOpacity onPress={() => handleRemoveHashtag(tag)} hitSlop={8} accessibilityLabel={`Remove #${tag}`}>
                    <X size={14} color="#EC9A15" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Details */}
        <View style={styles.card}>
          {!isPhoto ? (
            selectedMusic ? (
              <View style={styles.row} accessibilityLabel={`Music: ${selectedMusic}`}>
                <Music2 size={20} color="#EC9A15" />
                <Text style={styles.rowLabel}>Music</Text>
                <Text style={styles.rowValue} numberOfLines={1}>{selectedMusic}</Text>
              </View>
            ) : null
          ) : (
            <TouchableOpacity style={styles.row} onPress={() => setShowMusicModal(true)} accessibilityRole="button" accessibilityLabel="Add music">
              <Music2 size={20} color={selectedMusic ? "#EC9A15" : "#fff"} />
              <Text style={styles.rowLabel}>Music</Text>
              <Text style={styles.rowValue} numberOfLines={1}>{selectedMusic || "Add"}</Text>
              {selectedMusic ? (
                <TouchableOpacity onPress={removeMusic} hitSlop={10} accessibilityLabel="Remove music">
                  <X size={18} color="#BBAA96" />
                </TouchableOpacity>
              ) : (
                <ChevronRight size={18} color="#5E6466" />
              )}
            </TouchableOpacity>
          )}

          {TAGGING_ENABLED && (
            <TouchableOpacity style={styles.row} onPress={() => setShowTagModal(true)}>
              <TagIcon />
              <Text style={styles.rowLabel}>Tag people</Text>
              <Text style={styles.rowValue}>{taggedPeople.length > 0 ? `${taggedPeople.length} tagged` : ""}</Text>
              <ChevronRight size={18} color="#5E6466" />
            </TouchableOpacity>
          )}
          {TAGGING_ENABLED && taggedPeople.length > 0 && (
            <View style={styles.taggedContainer}>
              {taggedPeople.map((person, index) => (
                <View key={index} style={styles.taggedChip}>
                  <Image source={require("@assets/images/default-avatar.png")} style={styles.taggedAvatar} />
                  <Text style={styles.taggedName}>{person.name}</Text>
                </View>
              ))}
            </View>
          )}

          <TouchableOpacity style={styles.row} onPress={() => setShowLocationModal(true)} accessibilityRole="button" testID="post-location">
            <MapPin size={20} color={location ? "#EC9A15" : "#fff"} strokeWidth={1.8} />
            <Text style={styles.rowLabel}>Location</Text>
            <Text style={styles.rowValue} numberOfLines={1}>{location ? location.name : "Add"}</Text>
            {location ? (
              <TouchableOpacity onPress={() => setLocation(null)} hitSlop={10} accessibilityLabel="Remove location">
                <X size={18} color="#BBAA96" />
              </TouchableOpacity>
            ) : (
              <ChevronRight size={18} color="#5E6466" />
            )}
          </TouchableOpacity>
          {!location && suggestedPlace ? (
            <View style={styles.placeSuggestRow}>
              <TouchableOpacity
                style={styles.placeChip}
                onPress={() => setLocation(suggestedPlace)}
                accessibilityRole="button"
                accessibilityLabel={`Add location ${suggestedPlace.name}`}
              >
                <LocateFixed size={14} color="#EC9A15" />
                <Text style={styles.placeChipText} numberOfLines={1}>{suggestedPlace.name}</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {ctaLink?.url ? (
            <View style={styles.row} accessibilityLabel={`Link: ${ctaLink.label}`}>
              <Link2 size={20} color="#EC9A15" />
              <Text style={styles.rowLabel}>{ctaLink.label}</Text>
              <Text style={styles.rowValue} numberOfLines={1}>{ctaLink.url.replace(/^https?:\/\//, "")}</Text>
            </View>
          ) : null}

          {/* Competition entry: Participants only. Fans (and Participants who skip this) post a normal reel. */}
          {routeCompetitionId && isParticipant ? (
            <TouchableOpacity style={styles.row} onPress={() => setEntrySheet("current")} accessibilityRole="button" testID="post-competition-entry">
              <Trophy size={20} color="#EC9A15" strokeWidth={1.8} />
              <View style={styles.rowText}>
                <Text style={styles.rowTitle} numberOfLines={1}>{competitionTitle || "Competition entry"}</Text>
                <Text style={[styles.entryMeta, needsEntryChoice && styles.entryMetaRequired]} numberOfLines={1}>
                  {entry ? selectionLabel(entry) : "Choose category (required)"}
                </Text>
              </View>
              <ChevronRight size={18} color="#5E6466" />
            </TouchableOpacity>
          ) : !routeCompetitionId && isParticipant ? (
            <TouchableOpacity style={styles.row} onPress={openCompetitionPicker} accessibilityRole="button" testID="post-competition">
              <Trophy size={20} color={pickedCompetition ? "#EC9A15" : "#fff"} strokeWidth={1.8} />
              <View style={styles.rowText}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {pickedCompetition ? pickedCompetition.title : "Enter a competition"}
                </Text>
                <Text style={styles.entryMeta} numberOfLines={1}>
                  {pickedCompetition && entry ? selectionLabel(entry) : "Optional"}
                </Text>
              </View>
              {pickedCompetition ? (
                <TouchableOpacity onPress={() => setPickedCompetition(null)} hitSlop={10} accessibilityLabel="Post without a competition">
                  <X size={18} color="#BBAA96" />
                </TouchableOpacity>
              ) : (
                <ChevronRight size={18} color="#5E6466" />
              )}
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={[styles.row, styles.rowLast]}
            onPress={() => setShowPrivacyModal(true)}
            disabled={!!competitionId}
            accessibilityRole="button"
            testID="post-visibility"
          >
            <Eye size={20} color="#fff" strokeWidth={1.8} />
            {competitionId ? (
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>Who can see</Text>
                <Text style={styles.entryMeta}>Competition entries are shown to everyone</Text>
              </View>
            ) : (
              <Text style={styles.rowLabel}>Who can see</Text>
            )}
            <Text style={competitionId ? styles.rowValueFixed : [styles.rowValue, styles.rowValueAccent]} numberOfLines={1}>
              {VISIBILITY_OPTIONS.find((option) => option.value === visibility)?.label}
            </Text>
            {competitionId ? null : <ChevronRight size={18} color="#5E6466" />}
          </TouchableOpacity>
        </View>

        {/* AI label */}
        <View style={styles.card}>
          <View style={[styles.row, styles.rowLast]}>
            <Sparkles size={20} color={madeWithAi ? "#EC9A15" : "#fff"} strokeWidth={1.8} />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Made with AI</Text>
              <Text style={styles.entryMeta}>
                Turn this on if AI made or changed the video, voice or music. People will see a label.
              </Text>
            </View>
            <Switch
              value={madeWithAi}
              onValueChange={setMadeWithAi}
              trackColor={{ false: "#3D2E1F", true: "#EC9A15" }}
              thumbColor="#fff"
              {...WHITE_THUMB}
              accessibilityLabel="Made with AI"
              testID="post-made-with-ai"
            />
          </View>
        </View>

        {/* Switches */}
        <Text style={styles.groupLabel}>Sharing</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.switchLabel}>Let others share this reel</Text>
            <Switch value={allowShare} onValueChange={setAllowShare} trackColor={{ false: "#3D2E1F", true: "#EC9A15" }} thumbColor="#fff"
              {...WHITE_THUMB} />
          </View>
          <View style={[styles.row, !canSaveCopy && styles.rowLast]}>
            <Text style={styles.switchLabel}>Let others save this reel</Text>
            <Switch value={allowSave} onValueChange={setAllowSave} trackColor={{ false: "#3D2E1F", true: "#EC9A15" }} thumbColor="#fff"
              {...WHITE_THUMB} />
          </View>
          {canSaveCopy && (
            <View style={[styles.row, styles.rowLast]}>
              <Text style={styles.switchLabel}>Save a copy to my phone</Text>
              <Switch
                value={saveCopy}
                onValueChange={setSaveCopy}
                trackColor={{ false: "#3D2E1F", true: "#EC9A15" }}
                thumbColor="#fff"
              {...WHITE_THUMB}
                accessibilityLabel="Save a copy to my phone"
              />
            </View>
          )}
        </View>
      </ScrollView>
      </View>

      <View style={[styles.actionBar, wide && styles.actionBarWide, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <TouchableOpacity style={styles.saveDraftButton} onPress={handleSaveDraft} testID="upload-save-draft" accessibilityRole="button">
          <Text style={styles.saveDraftText}>Save draft</Text>
        </TouchableOpacity>
        {wide ? null : (
          <TouchableOpacity
            style={[styles.postButton, (isUploading || checkingEntry) && styles.postButtonDisabled]}
            onPress={handlePost}
            testID="upload-post"
            disabled={isUploading || checkingEntry}
            accessibilityRole="button"
          >
            <Text style={styles.postButtonText}>{postLabel}</Text>
          </TouchableOpacity>
        )}
      </View>

      <CompetitionEntrySheet
        visible={entrySheet !== null}
        onClose={() => setEntrySheet(null)}
        competition={
          entrySheet === "current" && competitionId
            ? { id: competitionId, title: competitionTitle || "Competition entry" }
            : undefined
        }
        initialSelection={entrySheet === "current" ? entry : null}
        confirmLabel={entrySheet === "current" && !needsEntryChoice ? "Save" : "Join Competition"}
        onConfirm={confirmEntry}
      />

      <Modal
        visible={showMoreOptions}
        transparent={true}
        animationType="none"
        onRequestClose={closeMoreOptions}
      >
        <TouchableOpacity accessibilityRole={Platform.OS === "web" ? undefined : "button"} accessibilityLabel="Close" hitSlop={10} style={styles.modalOverlay} activeOpacity={1} onPress={closeMoreOptions}>
          <Animated.View
            style={[styles.moreOptionsModal, { transform: [{ translateY: slideAnim }] }]}
          >
            <TouchableOpacity accessible={false} activeOpacity={1} onPress={(e) => e.stopPropagation()}>
              <View style={styles.sheetHandle} />
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>More options</Text>
                <TouchableOpacity style={styles.sheetClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={closeMoreOptions}>
                  <X size={22} color="#F7F1E8" />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
                <View>
                  <View style={styles.toggleRow}>
                    <View style={styles.toggleLeft}>
                      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" style={styles.toggleIcon}>
                        <Path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                        <Path d="M9 9h6M9 13h4" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
                      </Svg>
                      <Text style={styles.toggleLabel}>Turn off commenting</Text>
                    </View>
                    <Switch
                      value={turnOffCommenting}
                      onValueChange={setTurnOffCommenting}
                      trackColor={{ false: "#3D2E1F", true: "#EC9A15" }}
                      thumbColor="#fff"
              {...WHITE_THUMB}
                      ios_backgroundColor="#3D2E1F"
                    />
                  </View>

                  <View style={styles.toggleRow}>
                    <View style={styles.toggleLeft}>
                      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" style={styles.toggleIcon}>
                        <Path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                      </Svg>
                      <Text style={styles.toggleLabel}>Hide like count</Text>
                    </View>
                    <Switch
                      value={hideLikeCount}
                      onValueChange={setHideLikeCount}
                      trackColor={{ false: "#3D2E1F", true: "#EC9A15" }}
                      thumbColor="#fff"
              {...WHITE_THUMB}
                      ios_backgroundColor="#3D2E1F"
                    />
                  </View>

                  <View style={styles.toggleRow}>
                    <View style={styles.toggleLeft}>
                      <Svg width={22} height={22} viewBox="0 0 32 32" fill="none" style={styles.toggleIcon}>
                        <Path d="M16.5 2.353c-7.857 0-14.25 5.438-14.25 12.124 0.044 2.834 1.15 5.402 2.938 7.33l-0.006-0.007c-0.597 2.605-1.907 4.844-3.712 6.569l-0.005 0.005c-0.132 0.135-0.214 0.32-0.214 0.525 0 0.414 0.336 0.75 0.75 0.751h0c0.054-0 0.107-0.006 0.158-0.017l-0.005 0.001c3.47-0.559 6.546-1.94 9.119-3.936l-0.045 0.034c1.569 0.552 3.378 0.871 5.262 0.871 0.004 0 0.009 0 0.013 0h-0.001c7.857 0 14.25-5.439 14.25-12.125s-6.393-12.124-14.25-12.124z" fill="#fff" />
                      </Svg>
                      <Text style={styles.toggleLabel}>Hide comment count</Text>
                    </View>
                    <Switch
                      value={hideCommentCount}
                      onValueChange={setHideCommentCount}
                      trackColor={{ false: "#3D2E1F", true: "#EC9A15" }}
                      thumbColor="#fff"
              {...WHITE_THUMB}
                      ios_backgroundColor="#3D2E1F"
                    />
                  </View>

                  <View style={styles.toggleRow}>
                    <View style={styles.toggleLeft}>
                      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" style={styles.toggleIcon}>
                        <Path d="M9.61109 12.4L10.8183 18.5355C11.0462 19.6939 12.6026 19.9244 13.1565 18.8818L19.0211 7.84263C19.248 7.41555 19.2006 6.94354 18.9737 6.58417M9.61109 12.4L5.22642 8.15534C4.41653 7.37131 4.97155 6 6.09877 6H17.9135C18.3758 6 18.7568 6.24061 18.9737 6.58417M9.61109 12.4L18.9737 6.58417" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                      </Svg>
                      <Text style={styles.toggleLabel}>Hide share count</Text>
                    </View>
                    <Switch
                      value={hideShareCount}
                      onValueChange={setHideShareCount}
                      trackColor={{ false: "#3D2E1F", true: "#EC9A15" }}
                      thumbColor="#fff"
              {...WHITE_THUMB}
                      ios_backgroundColor="#3D2E1F"
                    />
                  </View>

                  <View style={styles.toggleRow}>
                    <View style={styles.toggleLeft}>
                      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" style={styles.toggleIcon}>
                        <Path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                      </Svg>
                      <Text style={styles.toggleLabel}>Hide save count</Text>
                    </View>
                    <Switch
                      value={hideSaveCount}
                      onValueChange={setHideSaveCount}
                      trackColor={{ false: "#3D2E1F", true: "#EC9A15" }}
                      thumbColor="#fff"
              {...WHITE_THUMB}
                      ios_backgroundColor="#3D2E1F"
                    />
                  </View>

                  <View style={styles.toggleRow}>
                    <View style={styles.toggleLeft}>
                      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" style={styles.toggleIcon}>
                        <Path d="M9 18V5l12-2v13M9 18c0 1.66-1.34 3-3 3s-3-1.34-3-3 1.34-3 3-3 3 1.34 3 3zM21 16c0 1.66-1.34 3-3 3s-3-1.34-3-3 1.34-3 3-3 3 1.34 3 3z" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                      </Svg>
                      <Text style={styles.toggleLabel}>Allow remix / duet</Text>
                    </View>
                    <Switch
                      value={allowRemix}
                      onValueChange={setAllowRemix}
                      trackColor={{ false: "#3D2E1F", true: "#EC9A15" }}
                      thumbColor="#fff"
              {...WHITE_THUMB}
                      ios_backgroundColor="#3D2E1F"
                    />
                  </View>
                </View>

              </ScrollView>
            </TouchableOpacity>
          </Animated.View>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={showPrivacyModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowPrivacyModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowPrivacyModal(false)}
        >
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]} onStartShouldSetResponder={() => true}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Who can see your reel?</Text>
            {VISIBILITY_OPTIONS.map((option) => {
              const on = visibility === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={styles.choiceRow}
                  onPress={() => {
                    setChosenVisibility(option.value);
                    setShowPrivacyModal(false);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                >
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>{option.label}</Text>
                    <Text style={styles.entryMeta}>{option.note}</Text>
                  </View>
                  <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={22} color={on ? "#EC9A15" : "#4A3A2A"} />
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>

      <MusicLibraryModal
        visible={showMusicModal}
        onCancel={() => setShowMusicModal(false)}
        onSelect={chooseMusic}
        onRemove={removeMusic}
        selectedMusic={musicTrack ? { id: musicTrack.trackId, title: musicTrack.title } : undefined}
      />

      <Modal
        visible={showTagModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowTagModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowTagModal(false)}
        >
          <View style={styles.simpleModal}>
            <Text style={styles.simpleModalTitle}>Tag People</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Search people..."
              placeholderTextColor="#BBAA96"
            />
            {[
              {
                id: 1,
                name: "User 1",
                avatar: require("@assets/images/default-avatar.png"),
              },
              {
                id: 2,
                name: "User 2",
                avatar: require("@assets/images/default-avatar.png"),
              },
            ].map((person) => (
              <TouchableOpacity
                key={person.id}
                style={styles.modalOption}
                onPress={() => {
                  if (!taggedPeople.find((p) => p.id === person.id)) {
                    setTaggedPeople([...taggedPeople, person]);
                  }
                  setShowTagModal(false);
                }}
              >
                <Image source={person.avatar} style={styles.modalAvatar} />
                <Text style={styles.modalOptionText}>{person.name}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.modalCancel} onPress={() => setShowTagModal(false)}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <LocationPickerSheet
        visible={showLocationModal}
        value={location}
        onClose={() => setShowLocationModal(false)}
        onSelect={(place) => {
          setLocation(place);
          if (place?.latitude !== undefined) setSuggestedPlace(null);
        }}
      />
    </SafeAreaView>
    </KeyboardAvoidingScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    height: 52,
    backgroundColor: "#000",
  },
  headerButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerTitle: { color: "#F7F1E8", fontSize: 17, fontFamily: "Inter_600SemiBold" },
  headerRight: { flexDirection: "row", alignItems: "center" },
  headerShare: { height: 34, paddingHorizontal: 18, marginLeft: 4, marginRight: 8, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: "#EC9A15" },
  headerShareText: { color: "#17100A", fontSize: 14, fontFamily: "Inter_700Bold" },
  body: { flex: 1 },
  // Computer screens: the video fills the left side, the details sit in a column on the right.
  bodyWide: { flexDirection: "row", borderTopWidth: 1, borderTopColor: "#241A11" },
  videoWide: { flex: 1, backgroundColor: "#000", borderRightWidth: 1, borderRightColor: "#241A11" },
  scrollWide: { flexGrow: 0, flexShrink: 0, flexBasis: 380, width: 380, backgroundColor: "#17100A" },
  actionBarWide: { left: "auto", width: 380, backgroundColor: "#17100A" },
  captionBoxWide: { minHeight: 130 },
  author: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 },
  authorImage: { width: 30, height: 30, borderRadius: 15, backgroundColor: "#241A11" },
  scrollView: { flex: 1 },
  scrollContent: { paddingTop: 8 },

  // Video thumbnail + caption, side by side
  composer: { flexDirection: "row", gap: 12, paddingHorizontal: 16, marginBottom: 16 },
  videoPreview: { width: 112, aspectRatio: 9 / 16, borderRadius: 12, overflow: "hidden", backgroundColor: "#241A11" },
  video: { width: "100%", height: "100%" },
  videoEmpty: { alignItems: "center", justifyContent: "center" },
  captionBox: { flex: 1 },
  captionInput: {
    flex: 1,
    color: "#F7F1E8",
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    lineHeight: 21,
    paddingTop: 4,
    paddingHorizontal: 0,
    outlineWidth: 0,
  },
  charCount: { color: "#5E6466", fontSize: 11, fontFamily: "Inter_400Regular", textAlign: "right", fontVariant: ["tabular-nums"] },

  section: { paddingHorizontal: 16, marginBottom: 16 },
  hashtagField: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 46,
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: 12,
    backgroundColor: "#120C07",
    borderWidth: 1,
    borderColor: "#241A11",
  },
  hashtagInput: { flex: 1, color: "#F7F1E8", fontSize: 14, fontFamily: "Inter_400Regular", paddingVertical: 0 },
  addHashtagButton: { height: 32, paddingHorizontal: 14, borderRadius: 999, justifyContent: "center", backgroundColor: "#EC9A15" },
  addHashtagText: { color: "#17100A", fontSize: 13, fontFamily: "Inter_700Bold" },
  chipRow: { gap: 8, paddingTop: 10 },
  suggestionChip: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    justifyContent: "center",
    backgroundColor: "#241A11",
    borderWidth: 1,
    borderColor: "#3A2B1D",
  },
  suggestionText: { color: "#E3D7C8", fontSize: 13, fontFamily: "Inter_500Medium" },
  hashtagChips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  hashtagChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 30,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: 15,
    backgroundColor: "rgba(236,154,21,0.12)",
    borderWidth: 1,
    borderColor: "rgba(236,154,21,0.4)",
  },
  hashtagChipText: { color: "#EC9A15", fontSize: 13, fontFamily: "Inter_600SemiBold" },

  // Grouped settings card
  groupLabel: { color: "#BBAA96", fontSize: 12, fontFamily: "Inter_600SemiBold", marginHorizontal: 20, marginBottom: 8 },
  card: {
    marginHorizontal: 16,
    marginBottom: 20,
    borderRadius: 14,
    backgroundColor: "#120C07",
    borderWidth: 1,
    borderColor: "#241A11",
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#241A11",
  },
  rowLast: { borderBottomWidth: 0 },
  rowLabel: { color: "#F7F1E8", fontSize: 15, fontFamily: "Inter_500Medium" },
  rowValue: { flex: 1, color: "#BBAA96", fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "right" },
  rowValueAccent: { color: "#EC9A15", fontFamily: "Inter_500Medium" },
  rowValueFixed: { color: "#EC9A15", fontSize: 14, fontFamily: "Inter_500Medium" },
  rowText: { flex: 1 },
  rowTitle: { color: "#F7F1E8", fontSize: 15, fontFamily: "Inter_500Medium" },
  switchLabel: { flex: 1, color: "#F7F1E8", fontSize: 15, fontFamily: "Inter_400Regular" },
  entryMeta: { color: "#BBAA96", fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  entryMetaRequired: { color: "#EC9A15", fontFamily: "Inter_600SemiBold" },
  competitionOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "flex-end" },
  competitionSheet: {
    backgroundColor: "#241A11",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: "rgba(255, 228, 190, 0.08)",
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 32,
  },
  competitionSheetTitle: { color: "#F7F1E8", fontSize: 18, fontFamily: "Inter_700Bold", textAlign: "center" },
  competitionSheetSubtitle: {
    color: "#BBAA96",
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    marginTop: 4,
    marginBottom: 16,
  },
  competitionItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#2F2318",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#3D2E1F",
    padding: 14,
    marginBottom: 8,
  },
  competitionItemText: { flex: 1, color: "#F7F1E8", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  competitionCheck: { color: "#EC9A15", fontSize: 16, fontFamily: "Inter_700Bold" },
  competitionEmpty: { color: "#BBAA96", fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", marginVertical: 20 },
  placeSuggestRow: { flexDirection: "row", paddingHorizontal: 14, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#241A11" },
  placeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: "100%",
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    backgroundColor: "rgba(236, 154, 21, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(236, 154, 21, 0.4)",
  },
  placeChipText: { flexShrink: 1, color: "#EC9A15", fontSize: 13, fontFamily: "Inter_600SemiBold" },
  toggleRow: { ...popup.row, justifyContent: "space-between", paddingHorizontal: 20 },
  toggleLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  toggleIcon: { opacity: 0.9 },
  toggleLabel: { color: "#F7F1E8", fontSize: 15, fontFamily: "Inter_500Medium" },
  taggedContainer: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 14, paddingVertical: 10, gap: 8 },
  taggedChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#241A11",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 8,
  },
  taggedAvatar: { width: 22, height: 22, borderRadius: 11 },
  taggedName: { color: "#F7F1E8", fontSize: 13, fontFamily: "Inter_500Medium" },

  actionBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: "#000",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#241A11",
  },
  saveDraftButton: {
    flex: 1,
    height: 48,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#241A11",
    borderWidth: 1,
    borderColor: "#3A2B1D",
  },
  saveDraftText: { color: "#F7F1E8", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  postButton: { flex: 2, height: 48, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: "#EC9A15" },
  postButtonText: { color: "#17100A", fontSize: 15, fontFamily: "Inter_700Bold" },
  postButtonDisabled: { opacity: 0.5 },

  // Bottom sheets (privacy, more options)
  sheet: { ...popup.sheet, paddingHorizontal: 20 },
  sheetHandle: popup.handle,
  sheetTitle: { ...popup.title, marginBottom: 4 },
  sheetClose: popup.close,
  choiceRow: { ...popup.row, paddingVertical: 8 },
  modalOverlay: { ...popup.backdrop, justifyContent: "flex-end" },
  moreOptionsModal: { ...popup.sheet, maxHeight: height * 0.85, paddingBottom: 16 },
  modalHeader: { ...popup.header, paddingHorizontal: 20, marginBottom: 0 },
  modalTitle: popup.title,
  modalContent: {
    paddingHorizontal: 0,
  },
  simpleModal: { ...popup.card, margin: 20, paddingHorizontal: 0, paddingVertical: 16, width: undefined },
  simpleModalTitle: { ...popup.title, paddingHorizontal: 20 },
  modalOption: { ...popup.row, paddingHorizontal: 20 },
  modalOptionText: popup.rowText,
  checkmark: {
    color: "#EC9A15",
    fontSize: 20,
    fontFamily: "Inter_700Bold",
  },
  modalCancel: popup.cancel,
  modalCancelText: popup.cancelText,
  searchInput: {
    backgroundColor: "#2F2318",
    borderRadius: 12,
    padding: 12,
    color: "#F7F1E8",
    fontSize: 14, fontFamily: "Inter_400Regular",
    marginHorizontal: 16,
    marginVertical: 12,
    borderWidth: 0.5,
    borderColor: "#3A2B1D",
  },
  modalAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 12,
  },
});
