/** A post belongs to the account that started it: switching or logging out stops it (never posted as someone else). */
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
jest.mock("@/api/services/videoUploadService", () => ({
  uploadFileToStorage: (...a: unknown[]) => mockUpload(...a),
  publishReel: (...a: unknown[]) => mockPublish(...a),
  saveDraft: jest.fn(),
  cancelActiveUpload: jest.fn(),
}));
jest.mock("@/utils/imageForUpload", () => ({
  IMAGE_MAX_SIDE: { thumbnail: 1280, profile: 800 },
  prepareImageForUpload: jest.fn(async (uri: string, _max: number, mimeType?: string) => ({ uri, mimeType })),
}));
jest.mock("@/api/services/competitionService", () => ({ joinCompetition: jest.fn() }));
jest.mock("@/utils/videoCover", () => ({ getVideoCoverUri: jest.fn().mockRejectedValue(new Error("no cover")) }));
const mockSaveLocal = jest.fn();
jest.mock("@/utils/localReels", () => ({ saveLocalReel: (...a: unknown[]) => mockSaveLocal(...a) }));
jest.mock("@modules/video-editor/camera-module/utils/photoToVideo", () => ({ convertPhotoToVideo: jest.fn() }));
jest.mock("@modules/video-editor/camera-module/utils/fitUploadSize", () => ({
  UPLOAD_MAX_BYTES: 190 * 1024 * 1024,
  fitUploadSize: jest.fn(async (uri: string) => uri),
}));
let mockSignedIn: string | null = "account-A";
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(async (k: string) => (k === "userId" ? mockSignedIn : null)) }));
jest.mock("@react-native-community/netinfo", () => ({ addEventListener: () => () => undefined }));
jest.mock("react-native", () => ({ AppState: { addEventListener: () => ({ remove: () => undefined }) } }));

jest.mock("@/store", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { configureStore } = require("@reduxjs/toolkit");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const posting = require("@/store/slices/postingSlice").default;
  return { store: configureStore({ reducer: { posting } }) };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { startPosting, retryPosting, cancelPosting } = require("@/services/postingService") as typeof import("@/services/postingService");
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
  mockApiGet.mockReset();
  mockSaveLocal.mockReset();
  mockSignedIn = "account-A";
});
afterEach(async () => {
  await settle(5000);
  jest.useRealTimers();
});

/** An upload that finishes only when `finish` is called. */
const slowUpload = () => {
  let finish: (url: string) => void = () => undefined;
  mockUpload.mockImplementation(() => new Promise<string>((resolve) => (finish = resolve)));
  return (url: string) => finish(url);
};

it("same account: posts and saves the 'just posted' copy for that account", async () => {
  mockUpload.mockResolvedValue(VIDEO);
  mockPublish.mockResolvedValue({ _id: "r1", author: "account-A" });
  post();
  await settle(2000);
  expect(mockPublish).toHaveBeenCalledTimes(1);
  expect(mockSaveLocal).toHaveBeenCalledWith(expect.objectContaining({ _id: "r1" }), "account-A");
  expect(store.getState().posting.phase).toBe("done");
});

it("another account signs in while the video uploads: it is never published", async () => {
  const finish = slowUpload();
  post();
  await settle(500);
  mockSignedIn = "account-B"; // logged out of A and into B mid-upload
  finish(VIDEO);
  await settle(3000);
  expect(mockPublish).not.toHaveBeenCalled();
  expect(mockSaveLocal).not.toHaveBeenCalled();
  expect(store.getState().posting.phase).toBe("idle");
});

it("a failed post never resumes under the next account", async () => {
  mockUpload.mockResolvedValue(VIDEO);
  // Publishing keeps failing for a passing reason, so the post waits to resume.
  mockPublish.mockRejectedValue(new MockApiError("server down", { status: 503 }));
  mockApiGet.mockResolvedValue({ reels: [] });
  post();
  for (let i = 0; i < 40 && store.getState().posting.phase !== "failed"; i++) await settle(60 * 1000);
  expect(store.getState().posting.phase).toBe("failed");
  const calls = mockPublish.mock.calls.length;

  mockSignedIn = "account-B";
  mockPublish.mockResolvedValue({ _id: "r9" });
  retryPosting(); // what the auto-resume does when the app comes back
  await settle(3000);
  expect(mockPublish.mock.calls.length).toBe(calls);
  expect(store.getState().posting.phase).toBe("idle");
});

it("logout (cancelPosting) mid-upload: never published, even if the upload then completes", async () => {
  const finish = slowUpload();
  post();
  await settle(500);
  await cancelPosting();
  finish(VIDEO);
  await settle(3000);
  expect(mockPublish).not.toHaveBeenCalled();
  expect(store.getState().posting.phase).toBe("idle");
});
