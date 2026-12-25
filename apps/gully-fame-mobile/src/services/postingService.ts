import { store } from "@/store";
import {
  postingDone,
  postingCleared,
  postingFailed,
  postingProgress,
  postingStarted,
  postingNote,
  type PostingStage,
} from "@/store/slices/postingSlice";
import { getVideoCoverUri } from "@/utils/videoCover";
import { IMAGE_MAX_SIDE, prepareImageForUpload } from "@/utils/imageForUpload";
import {
  cancelActiveUpload,
  publishReel,
  saveDraft,
  uploadFileToStorage,
  type VideoUploadRequest,
} from "@/api/services/videoUploadService";
import { joinCompetition } from "@/api/services/competitionService";
import { ApiError, apiGet, isDeviceOnline } from "@/api/client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { Alert, AppState } from "react-native";
import { fitUploadSize, UPLOAD_MAX_BYTES } from "@modules/video-editor/camera-module/utils/fitUploadSize";
import { saveLocalReel } from "@/utils/localReels";
import { convertPhotoToVideo, type PhotoMusic } from "@modules/video-editor/camera-module/utils/photoToVideo";

/**
 * Background posting. The job lives in this module (not in a screen), so leaving the caption
 * screen never cancels it. The posting banner reads its progress from the `posting` slice.
 *
 * Stages: preparing -> (converting, photos) -> processing -> uploading -> publishing -> done.
 * Each finished stage is remembered on the job, so Retry resumes from the stage that failed
 * and never repeats an upload or a publish that already succeeded. The baked file is kept
 * until the post succeeds.
 *
 * Built so a post doesn't fail for passing reasons:
 * - Too big for the server (REEL_MAX_MB): the video is re-encoded to fit before uploading,
 *   and again smaller if the server still says it is too large.
 * - No internet: the job waits for the connection to come back, then carries on.
 * - Dropped connection, timeouts, server errors: retried with growing pauses (fresh or reused
 *   upload link each time).
 * - Hourly upload limit (HTTP 429): waits the time the server asks, then carries on.
 * - A publish whose answer got lost is looked up before publishing again, so it never posts twice.
 * - If it still can't finish, it stops with the reason and resumes by itself when the phone
 *   is back online or the app is reopened.
 * Only real refusals stop it for good (competition closed, entry limit, file type...).
 * A caption with a blocked word is one of them; the video is then saved as a draft.
 *
 * A post belongs to the account that started it. Before every server step the signed-in account
 * is checked; after a logout or a switch to another account the post stops for good, so it can
 * never be published under the wrong account. Logout also cancels it (utils/logout.ts).
 */
export interface PostingJob {
  mediaType: "video" | "photo";
  /** "publish" (default) goes live; "draft" saves to POST /reels/draft. */
  mode?: "publish" | "draft";
  /** The baked file (a video, or a photo that still has to be converted). */
  fileUri: string;
  request: VideoUploadRequest;
  /** Photo posts only: the chosen music, mixed into the converted video. */
  music?: PhotoMusic | null;
  /** A cover the creator chose; without one a frame of the video is used. */
  coverUri?: string;
  // Filled in as stages complete (a retry skips every stage already done):
  videoUri?: string;
  thumbnailUrl?: string;
  uploadedUrl?: string;
  reel?: any;
  /** The file actually uploaded: the video, or a smaller copy that fits the size limit. */
  uploadUri?: string;
  /** Size limit to fit; lowered when the server reports a smaller one. */
  maxBytes?: number;
  /** The account that started the post (set when it starts). */
  ownerId?: string;
}

let job: PostingJob | null = null;
let running = false;
let cancelled = false;

const dispatch = store.dispatch;
const note = (text: string | null) => dispatch(postingNote(text));

class Cancelled extends Error {}
const checkCancelled = () => {
  if (cancelled) throw new Cancelled();
};

/** The account the running post belongs to. */
let activeOwner: string | null = null;

/**
 * Stops the post for good when the signed-in account is no longer the one that started it
 * (logged out, or another account signed in): its upload or publish would land on that account.
 */
async function checkAccount() {
  checkCancelled();
  if (!activeOwner) return;
  const me = await AsyncStorage.getItem("userId");
  if (me !== activeOwner) {
    cancelled = true;
    job = null;
    stopAutoResume();
    throw new Cancelled();
  }
}

/** A refusal that retrying won't fix (shown as is). */
class Permanent extends Error {}
/** Retried as often as allowed and still failing for a passing reason. */
class StillFailing extends Error {}
/** The server says the file is over its limit (`maxBytes` when it said which). */
class TooBig extends Error {
  constructor(readonly maxBytes: number | null) {
    super("too big");
  }
}

/** Pauses between attempts of one step, in seconds. */
const BACKOFF_S = [2, 4, 8, 15, 30, 45, 60, 60];
/** Longest wait for the server's upload limit to reset. */
const MAX_LIMIT_WAIT_MS = 60 * 60 * 1000;

/** Waits `ms`, stopping early when the post is cancelled. */
async function pause(ms: number) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    checkCancelled();
    await new Promise((r) => setTimeout(r, Math.min(500, until - Date.now())));
  }
  checkCancelled();
}

/** Resolves once the phone is online again (or straight away when it is). */
async function waitForOnline() {
  if (isDeviceOnline()) return;
  note("Waiting for internet…");
  await new Promise<void>((resolve) => {
    const done = () => {
      unsubscribe();
      clearInterval(poll);
      resolve();
    };
    const unsubscribe = NetInfo.addEventListener((state) => {
      if (state.isConnected !== false && state.isInternetReachable !== false) done();
    });
    // Also stops waiting when the post is cancelled.
    const poll = setInterval(() => (cancelled || isDeviceOnline()) && done(), 1000);
  });
  checkCancelled();
}

const minutes = (ms: number) => Math.max(1, Math.ceil(ms / 60000));

type Failure =
  | { kind: "retry" }
  | { kind: "limit"; waitMs: number }
  | { kind: "tooBig"; maxBytes: number | null }
  | { kind: "permanent" };

function classify(error: unknown): Failure {
  if (error instanceof Cancelled || error instanceof Permanent) return { kind: "permanent" };
  if (!(error instanceof ApiError)) {
    // Plain errors here come from the network or file layers (a dropped transfer, a busy file).
    return { kind: "retry" };
  }
  if (error.isCancelled) return { kind: "permanent" };
  // The server's upload link is broken: no number of retries will help until it is fixed.
  if (error.key === "storage_setup_error") return { kind: "permanent" };
  if (error.key === "file_too_large" || error.key === "media_too_large") {
    const maxMb = Number(error.data?.maxMb);
    return { kind: "tooBig", maxBytes: maxMb > 0 ? maxMb * 1024 * 1024 : null };
  }
  if (error.status === 429) {
    const seconds = Number(error.data?.retryAfterSeconds);
    const waitMs = error.retryAfterMs ?? (seconds > 0 ? seconds * 1000 : 5 * 60 * 1000);
    return { kind: "limit", waitMs };
  }
  if (error.isNetworkError || error.isOffline || error.key === "storage_upload_failed") return { kind: "retry" };
  if (error.status === null || error.status === 408 || error.status >= 500) return { kind: "retry" };
  // Any other answer from the server is a decision about this post (closed competition, ...).
  return { kind: "permanent" };
}

/** What the banner says while waiting to retry: the real reason, not always "connection". */
function retryNote(error: unknown, wait: number): string {
  const e = error instanceof ApiError ? error : null;
  if (e?.isNetworkError || e?.isOffline) return `Connection dropped. Retrying in ${wait}s…`;
  if (e?.key === "storage_upload_failed") return `Upload storage didn't accept it${e.status ? ` (${e.status})` : ""}. Retrying in ${wait}s…`;
  if (e?.status && e.status >= 500) return `Server is busy (${e.status}). Retrying in ${wait}s…`;
  if (e?.status === 408) return `Server took too long. Retrying in ${wait}s…`;
  return `Something went wrong. Retrying in ${wait}s…`;
}

/**
 * Runs one step until it succeeds. Passing problems are retried (waiting for the internet when
 * it is gone); `beforeRetry` can return the result when an earlier attempt actually succeeded.
 */
async function persist<T>(
  label: string,
  step: () => Promise<T>,
  beforeRetry?: () => Promise<T | null>
): Promise<T> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt <= BACKOFF_S.length; attempt++) {
    checkCancelled();
    if (attempt > 0 && beforeRetry) {
      try {
        const found = await beforeRetry();
        if (found) return found;
      } catch {
        // Couldn't check: the retry below decides.
      }
    }
    try {
      await waitForOnline();
      await checkAccount();
      note(attempt > 0 ? `${label}: trying again (${attempt + 1})…` : null);
      const result = await step();
      note(null);
      return result;
    } catch (error) {
      if (error instanceof Cancelled || cancelled) throw new Cancelled();
      lastError = error;
      const failure = classify(error);
      if (failure.kind === "permanent") throw error;
      if (failure.kind === "tooBig") throw new TooBig(failure.maxBytes);
      if (failure.kind === "limit") {
        if (failure.waitMs > MAX_LIMIT_WAIT_MS) throw error;
        note(`Upload limit reached. Continuing by itself in ${minutes(failure.waitMs)} min…`);
        await pause(failure.waitMs + 1000);
        attempt--; // waiting out the limit isn't a failed attempt
        continue;
      }
      if (attempt === BACKOFF_S.length) break;
      const wait = BACKOFF_S[attempt];
      note(!isDeviceOnline() ? "Waiting for internet…" : retryNote(error, wait));
      await pause(wait * 1000);
    }
  }
  throw new StillFailing((lastError as Error)?.message || "Couldn't reach the server.");
}

/** Path of a media URL, so a CDN copy and the bucket copy of one file match. */
const mediaPath = (url?: string | null) => {
  try {
    return url ? decodeURIComponent(new URL(url).pathname).replace(/^\/+/, "") : "";
  } catch {
    return "";
  }
};

/** The reel already published with this video, when an earlier answer got lost. */
async function findPublished(videoUrl: string): Promise<any | null> {
  const me = await AsyncStorage.getItem("userId");
  if (!me) return null;
  const data = await apiGet<any>("reels", { params: { limit: 10, author: me } });
  const list: any[] = Array.isArray(data?.reels) ? data.reels : Array.isArray(data) ? data : [];
  const want = mediaPath(videoUrl);
  return list.find((r) => want && mediaPath(r?.video_url) === want) ?? null;
}

/** The draft already saved with this video. */
async function findDraft(videoUrl: string): Promise<any | null> {
  const draft = await apiGet<any>("reels/draft");
  return draft && draft._id && mediaPath(draft.video_url) === mediaPath(videoUrl) ? draft : null;
}

const stagesFor = (mediaType: "video" | "photo"): PostingStage[] =>
  mediaType === "photo"
    ? ["preparing", "converting", "processing", "uploading", "publishing", "done"]
    : ["preparing", "processing", "uploading", "publishing", "done"];

/** Overall progress band of each stage, 0..100. */
const BANDS: Record<PostingStage, [number, number]> = {
  preparing: [0, 3],
  converting: [3, 15],
  processing: [15, 30],
  uploading: [30, 92],
  publishing: [92, 99],
  done: [100, 100],
};
const report = (stage: PostingStage, fraction: number) => {
  const [from, to] = BANDS[stage];
  dispatch(postingProgress({ stage, progress: from + (to - from) * Math.min(1, Math.max(0, fraction)) }));
};

async function run() {
  if (!job) return;
  running = true;
  cancelled = false;
  stopAutoResume();
  const current = job;
  try {
    report("preparing", 0);
    // Remember who is posting (once; a retry keeps the original account).
    if (current.ownerId === undefined) current.ownerId = (await AsyncStorage.getItem("userId")) || "";
    activeOwner = current.ownerId || null;
    await checkAccount();

    // WORKAROUND (no photo post type on the backend): the baked photo becomes a 5 s video.
    if (current.mediaType === "photo" && !current.videoUri) {
      report("converting", 0);
      current.videoUri = await convertPhotoToVideo(current.fileUri, current.music ?? null, (f) => report("converting", f));
    }
    checkCancelled();

    // Upload, shrinking the video first when it is over the server's size limit.
    for (let shrink = 0; !current.uploadedUrl; shrink++) {
      if (!current.uploadUri) {
        report("processing", 0);
        try {
          current.uploadUri = await fitUploadSize(current.videoUri ?? current.fileUri, current.maxBytes ?? UPLOAD_MAX_BYTES, (f) => {
            note("Making your video smaller to upload…");
            report("processing", f);
          });
        } catch (error) {
          if (cancelled) throw new Cancelled();
          throw new Permanent((error as Error)?.message?.includes("too long") ? (error as Error).message : "Couldn't prepare this video. Export it again and retry.");
        }
        note(null);
      }
      checkCancelled();
      report("uploading", 0);
      try {
        current.uploadedUrl = await persist("Upload", () =>
          uploadFileToStorage(current.uploadUri!, (percent) => report("uploading", percent / 100))
        );
      } catch (error) {
        if (!(error instanceof TooBig) || shrink >= 2) throw error;
        // The server's limit is lower than expected: make the file smaller and upload again.
        const limit = error.maxBytes ?? (current.maxBytes ?? UPLOAD_MAX_BYTES);
        current.maxBytes = Math.floor(limit * (error.maxBytes ? 0.9 : 0.7));
        current.uploadUri = undefined;
      }
    }
    checkCancelled();

    // Cover image: the photo itself, or a frame from the video. A cover that
    // fails doesn't stop the post (feed cards fall back to a placeholder).
    if (!current.thumbnailUrl) {
      try {
        const coverUri =
          current.mediaType === "photo"
            ? current.fileUri
            : (current.coverUri ?? (await getVideoCoverUri(current.videoUri ?? current.fileUri)));
        const cover = await prepareImageForUpload(coverUri, IMAGE_MAX_SIDE.thumbnail, "image/jpeg");
        await checkAccount();
        current.thumbnailUrl = await uploadFileToStorage(cover.uri, undefined, cover.mimeType ?? "image/jpeg");
      } catch (error) {
        if (error instanceof Cancelled || cancelled) throw new Cancelled();
        // Publish without a cover.
      }
    }
    if (current.thumbnailUrl) current.request.thumbnail = current.thumbnailUrl;
    checkCancelled();

    if (!current.reel) {
      report("publishing", 0);
      const videoUrl = current.uploadedUrl;
      if (current.mode === "draft") {
        current.reel = await persist(
          "Saving",
          () => saveDraft(videoUrl, current.request, current.request.draftReelId),
          () => findDraft(videoUrl)
        );
      } else {
        // A competition entry also registers the user (already joined is fine).
        if (current.request.competitionId) {
          const competitionId = current.request.competitionId;
          await persist("Joining", async () => {
            try {
              await joinCompetition(competitionId);
            } catch (error) {
              if ((error as ApiError)?.key !== "already_joined") throw error;
            }
          });
        }
        try {
          current.reel = await persist(
            "Publishing",
            async () => (await publishReel(videoUrl, current.request)) ?? {},
            // A publish whose answer was lost may have worked: never post the same video twice.
            () => findPublished(videoUrl)
          );
        } catch (error) {
          if (!(error instanceof ApiError) || error.key !== "caption_not_allowed") throw error;
          // The text can't be edited from the banner, so the video waits as a draft instead of being lost.
          await persist(
            "Saving",
            () => saveDraft(videoUrl, current.request, current.request.draftReelId),
            () => findDraft(videoUrl)
          );
          job = null;
          dispatch(postingCleared());
          Alert.alert(
            "Change your text",
            "Your caption, place or link has a word that isn't allowed on GullyFame, so your video was saved as a draft. To post it, open the camera, tap Continue your draft and change it."
          );
          return;
        }
      }
    }

    // Published reels show on the profile right away; drafts don't.
    if (current.mode !== "draft") {
      try {
        await saveLocalReel(
          current.reel?._id || current.reel?.id
            ? current.reel
            : {
                id: `reel-${Date.now()}`,
                title: current.request.title,
                description: current.request.description,
                videoUrl: current.uploadedUrl,
                video_url: current.uploadedUrl,
                thumbnail_url: current.thumbnailUrl ?? "",
                createdAt: new Date().toISOString(),
              },
          current.ownerId
        );
      } catch { /* intentionally ignored */
      }
    }

    job = null;
    dispatch(postingDone());
    setTimeout(() => {
      if (store.getState().posting.phase === "done") dispatch(postingCleared());
    }, 3500);
  } catch (error: any) {
    if (error instanceof Cancelled || cancelled) {
      dispatch(postingCleared());
      return;
    }
    if (error instanceof StillFailing || (error instanceof ApiError && classify(error).kind === "retry")) {
      // Nothing is wrong with the post itself: carry on automatically once things recover.
      dispatch(postingFailed("No connection to the server. It will continue by itself when you're back online, or tap Retry."));
      startAutoResume();
    } else {
      dispatch(postingFailed(error?.message || "Something went wrong"));
    }
  } finally {
    running = false;
    activeOwner = null;
  }
}

/* ------------------------- Resume by itself after a passing failure ------------------------- */

let stopListeners: (() => void) | null = null;

function stopAutoResume() {
  stopListeners?.();
  stopListeners = null;
}

function startAutoResume() {
  stopAutoResume();
  let wasOffline = !isDeviceOnline();
  const resume = () => {
    if (job && !running && store.getState().posting.phase === "failed") retryPosting();
  };
  const netSub = NetInfo.addEventListener((state) => {
    const online = state.isConnected !== false && state.isInternetReachable !== false;
    if (online && wasOffline) resume();
    wasOffline = !online;
  });
  const appSub = AppState.addEventListener("change", (state) => state === "active" && resume());
  // Online but the server was unreachable: try again in a couple of minutes anyway.
  const timer = setTimeout(resume, 2 * 60 * 1000);
  stopListeners = () => {
    netSub();
    appSub.remove();
    clearTimeout(timer);
  };
}

/** Starts a post. Returns false when one is already running (a double tap can't post twice). */
export function startPosting(newJob: PostingJob): boolean {
  if (running || store.getState().posting.phase === "running") return false;
  job = newJob;
  dispatch(postingStarted({ mediaType: newJob.mediaType, mode: newJob.mode, stages: stagesFor(newJob.mediaType) }));
  void run();
  return true;
}

/** Resumes the failed post from the stage that failed. */
export function retryPosting(): boolean {
  if (running || !job) return false;
  dispatch(postingStarted({ mediaType: job.mediaType, mode: job.mode, stages: stagesFor(job.mediaType) }));
  void run();
  return true;
}

/** Abandons the post (the baked file stays in the cache). */
export async function cancelPosting(): Promise<void> {
  cancelled = true;
  stopAutoResume();
  // Hide the banner straight away; the running job stops at its next step and never publishes.
  dispatch(postingCleared());
  await cancelActiveUpload();
  if (!running) {
    job = null;
    dispatch(postingCleared());
  }
  job = null;
}

export const isPosting = () => running || store.getState().posting.phase === "running";
