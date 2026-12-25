/** Posting keeps going through passing problems and never publishes the same video twice. */
jest.mock("expo/virtual/env", () => ({ env: process.env }));

class MockApiError extends Error {
  status: number | null;
  key: string;
  data: any;
  isNetworkError: boolean;
  isOffline = false;
  isCancelled = false;
  retryAfterMs: number | null = null;
  constructor(message: string, opts: any = {}) {
    super(message);
    this.status = opts.status ?? null;
    this.key = opts.key ?? "";
    this.data = opts.data ?? null;
    this.isNetworkError = !!opts.isNetworkError;
  }
}

const mockApiGet = jest.fn();
jest.mock("@/api/client", () => ({
  ApiError: MockApiError,
  apiGet: (...a: unknown[]) => mockApiGet(...a),
  isDeviceOnline: () => true,
}));

const mockUpload = jest.fn();
const mockPublish = jest.fn();
const mockSaveDraft = jest.fn();
const mockAlert = jest.fn();
jest.mock("@/api/services/videoUploadService", () => ({
  uploadFileToStorage: (...a: unknown[]) => mockUpload(...a),
  publishReel: (...a: unknown[]) => mockPublish(...a),
  saveDraft: (...a: unknown[]) => mockSaveDraft(...a),
  cancelActiveUpload: jest.fn(),
}));
jest.mock("@/utils/imageForUpload", () => ({
  IMAGE_MAX_SIDE: { thumbnail: 1280, profile: 800 },
  prepareImageForUpload: jest.fn(async (uri: string, _max: number, mimeType?: string) => ({ uri, mimeType })),
}));
jest.mock("@/api/services/competitionService", () => ({ joinCompetition: jest.fn() }));
jest.mock("@/utils/videoCover", () => ({ getVideoCoverUri: jest.fn().mockRejectedValue(new Error("no cover")) }));
jest.mock("@/utils/localReels", () => ({ saveLocalReel: jest.fn() }));
jest.mock("@modules/video-editor/camera-module/utils/photoToVideo", () => ({ convertPhotoToVideo: jest.fn() }));
jest.mock("@modules/video-editor/camera-module/utils/fitUploadSize", () => ({
  UPLOAD_MAX_BYTES: 190 * 1024 * 1024,
  fitUploadSize: jest.fn(async (uri: string) => uri),
}));
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn().mockResolvedValue("me") }));
jest.mock("@react-native-community/netinfo", () => ({ addEventListener: () => () => undefined }));
jest.mock("react-native", () => ({
  Alert: { alert: (...a: unknown[]) => mockAlert(...a) },
  AppState: { addEventListener: () => ({ remove: () => undefined }) },
}));

jest.mock("@/store", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { configureStore } = require("@reduxjs/toolkit");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const posting = require("@/store/slices/postingSlice").default;
  return { store: configureStore({ reducer: { posting } }) };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { startPosting, retryPosting } = require("@/services/postingService") as typeof import("@/services/postingService");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { store } = require("@/store") as { store: any };

const VIDEO = "https://bucket.s3.amazonaws.com/media/reels/abc.mp4";
const post = () =>
  startPosting({
    mediaType: "video",
    fileUri: "file:///cache/reel.mp4",
    request: { title: "t", duration: 10, resolution: "720p", fps: 30 },
  });
const settle = async (ms: number) => {
  for (let t = 0; t < ms; t += 500) await jest.advanceTimersByTimeAsync(500);
};

beforeEach(() => {
  jest.useFakeTimers();
  mockUpload.mockReset();
  mockPublish.mockReset();
  mockSaveDraft.mockReset();
  mockAlert.mockReset();
  mockApiGet.mockReset();
});
afterEach(async () => {
  await settle(5000);
  jest.useRealTimers();
});

it("retries a dropped upload and posts", async () => {
  mockUpload
    .mockRejectedValueOnce(new MockApiError("interrupted", { key: "storage_upload_failed", isNetworkError: true }))
    .mockResolvedValueOnce(VIDEO);
  mockPublish.mockResolvedValue({ _id: "r1" });
  post();
  await settle(4000);
  expect(mockUpload).toHaveBeenCalledTimes(2);
  expect(mockPublish).toHaveBeenCalledTimes(1);
  expect(store.getState().posting.phase).toBe("done");
});

it("finds a publish whose answer was lost instead of posting twice", async () => {
  mockUpload.mockResolvedValue(VIDEO);
  mockPublish.mockRejectedValueOnce(new MockApiError("timeout", { isNetworkError: true }));
  // The server did create it (served from the CDN host).
  mockApiGet.mockResolvedValue({ reels: [{ _id: "r1", video_url: "https://cdn.example.com/media/reels/abc.mp4" }] });
  post();
  await settle(4000);
  expect(mockPublish).toHaveBeenCalledTimes(1);
  expect(store.getState().posting.phase).toBe("done");
});

it("stops with the server's reason when the post is refused", async () => {
  mockUpload.mockResolvedValue(VIDEO);
  mockPublish.mockRejectedValue(
    new MockApiError("This competition is not accepting entries right now.", { status: 400, key: "competition_not_accepting_entries" })
  );
  post();
  await settle(2000);
  expect(mockPublish).toHaveBeenCalledTimes(1);
  expect(store.getState().posting.phase).toBe("failed");
  expect(store.getState().posting.error).toMatch(/not accepting entries/);
});

it("keeps the video as a draft when the caption has a blocked word", async () => {
  mockUpload.mockResolvedValue(VIDEO);
  mockPublish.mockRejectedValue(new MockApiError("Your caption has a word that isn't allowed.", { status: 400, key: "caption_not_allowed" }));
  mockSaveDraft.mockResolvedValue({ _id: "d1" });
  post();
  await settle(2000);
  expect(mockPublish).toHaveBeenCalledTimes(1);
  expect(mockSaveDraft).toHaveBeenCalledWith(VIDEO, expect.objectContaining({ title: "t" }), undefined);
  expect(mockAlert.mock.calls[0][1]).toMatch(/saved as a draft/);
  // The banner is gone and a new post can start.
  expect(store.getState().posting.phase).toBe("idle");
  expect(post()).toBe(true);
});

it("shows why when a refused caption's draft can't be saved either, and Retry still works", async () => {
  mockUpload.mockResolvedValue(VIDEO);
  mockPublish.mockRejectedValue(new MockApiError("Your caption has a word that isn't allowed.", { status: 400, key: "caption_not_allowed" }));
  mockSaveDraft.mockRejectedValueOnce(new MockApiError("This competition is closed.", { status: 400, key: "closed" })).mockResolvedValue({ _id: "d1" });
  post();
  await settle(2000);
  expect(store.getState().posting.phase).toBe("failed");
  expect(mockAlert).not.toHaveBeenCalled();
  expect(retryPosting()).toBe(true);
  await settle(2000);
  expect(mockUpload).toHaveBeenCalledTimes(1);
  expect(mockAlert).toHaveBeenCalledTimes(1);
});

it("reports a broken upload link at once instead of retrying it as a connection problem", async () => {
  mockUpload.mockRejectedValue(
    new MockApiError("The server isn't accepting video uploads right now (upload link problem).", {
      status: 400,
      key: "storage_setup_error",
      data: { s3Code: "BadDigest" },
    })
  );
  post();
  await settle(2000);
  expect(mockUpload).toHaveBeenCalledTimes(1);
  expect(mockPublish).not.toHaveBeenCalled();
  expect(store.getState().posting.phase).toBe("failed");
  expect(store.getState().posting.error).toMatch(/upload link problem/);
});
