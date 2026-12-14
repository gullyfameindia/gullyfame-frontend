/** Upload links: the app sends the file size so the server can enforce its size limit. */
jest.mock("expo/virtual/env", () => ({ env: process.env }));

const mockGetInfo = jest.fn();
const mockUploadAsync = jest.fn();
jest.mock("expo-file-system/legacy", () => ({
  FileSystemUploadType: { BINARY_CONTENT: 0 },
  cacheDirectory: "file:///cache/",
  getInfoAsync: (...args: unknown[]) => mockGetInfo(...args),
  writeAsStringAsync: jest.fn(),
  createUploadTask: () => ({ uploadAsync: mockUploadAsync }),
}));

const mockApiPost = jest.fn();
jest.mock("../../api/client", () => ({
  apiPost: (...args: unknown[]) => mockApiPost(...args),
  ApiError: class ApiError extends Error {},
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const upload = require("../../api/services/uploadService") as typeof import("../../api/services/uploadService");

beforeEach(() => {
  mockGetInfo.mockReset();
  mockApiPost.mockReset().mockResolvedValue({ uploadUrl: "https://s3/put", fileUrl: "https://s3/file.mp4", key: "k" });
  mockUploadAsync.mockReset().mockResolvedValue({ status: 200 });
});

const requestBody = () => mockApiPost.mock.calls[0][1];

it("sends the file size with the upload-link request", async () => {
  mockGetInfo.mockResolvedValue({ exists: true, size: 12_345_678 });
  await upload.uploadLocalFile("file:///videos/reel.mp4", { fileType: "video/mp4" });
  expect(mockApiPost).toHaveBeenCalledWith("reels/upload-url", expect.anything());
  expect(requestBody()).toEqual({ fileName: "reel.mp4", fileType: "video/mp4", assetType: "reels", fileSize: 12_345_678 });
});

it("leaves the size out when the platform can't report it", async () => {
  mockGetInfo.mockResolvedValue({ exists: true });
  await upload.uploadLocalFile("content://media/42", { fileType: "image/jpeg", assetType: "profiles" });
  expect(requestBody()).not.toHaveProperty("fileSize");
});

it("never sends a zero or fractional size", async () => {
  await upload.requestUploadUrl("a.mp4", "video/mp4", "reels", 0);
  await upload.requestUploadUrl("b.mp4", "video/mp4", "reels", 10.5);
  expect(mockApiPost.mock.calls.every(([, body]) => !("fileSize" in body))).toBe(true);
});
