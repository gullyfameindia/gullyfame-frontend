/**
 * pushToken: the notification permission dialog must never appear during sign-in (it is only shown
 * after an explanation, once, or when the user turns push on in Settings). Expo and the API are mocked.
 */
jest.mock("expo/virtual/env", () => ({ env: process.env }));

const mockGetPermissions = jest.fn();
const mockRequestPermissions = jest.fn();
const mockGetDeviceToken = jest.fn();
jest.mock("expo-notifications", () => ({
  getPermissionsAsync: () => mockGetPermissions(),
  requestPermissionsAsync: () => mockRequestPermissions(),
  getDevicePushTokenAsync: () => mockGetDeviceToken(),
  setNotificationChannelAsync: jest.fn(async () => null),
  AndroidImportance: { HIGH: 4 },
}));

const mockRegisterDeviceToken = jest.fn();
jest.mock("@api/services/userService", () => ({
  registerDeviceToken: (...args: unknown[]) => mockRegisterDeviceToken(...args),
}));

const mockStorage = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => mockStorage.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => void mockStorage.set(k, v)),
  },
}));

jest.mock("react-native", () => ({
  Platform: { OS: "android" },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const push = require("../../utils/pushToken") as typeof import("../../utils/pushToken");

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  mockStorage.clear();
  [mockGetPermissions, mockRequestPermissions, mockGetDeviceToken, mockRegisterDeviceToken].forEach((m) =>
    m.mockReset()
  );
  mockGetDeviceToken.mockResolvedValue({ data: "fcm-token" });
  mockRegisterDeviceToken.mockResolvedValue(undefined);
});

describe("getNativePushToken", () => {
  it("does not show the system dialog by default", async () => {
    mockGetPermissions.mockResolvedValue({ granted: false, canAskAgain: true });
    await expect(push.getNativePushToken()).resolves.toBe("");
    expect(mockRequestPermissions).not.toHaveBeenCalled();
  });

  it("asks when prompt is true and returns the device token if allowed", async () => {
    mockGetPermissions.mockResolvedValue({ granted: false, canAskAgain: true });
    mockRequestPermissions.mockResolvedValue({ granted: true });
    await expect(push.getNativePushToken({ prompt: true })).resolves.toBe("fcm-token");
    expect(mockRequestPermissions).toHaveBeenCalledTimes(1);
  });

  it("returns the token without asking when already allowed", async () => {
    mockGetPermissions.mockResolvedValue({ granted: true, canAskAgain: true });
    await expect(push.getNativePushToken()).resolves.toBe("fcm-token");
    expect(mockRequestPermissions).not.toHaveBeenCalled();
  });
});

describe("registerPushTokenWithBackend", () => {
  it("saves the token on the profile when permission is already granted", async () => {
    mockGetPermissions.mockResolvedValue({ granted: true, canAskAgain: true });
    await push.registerPushTokenWithBackend();
    expect(mockRegisterDeviceToken).toHaveBeenCalledWith("fcm-token", "android");
  });

  it("does nothing (and does not ask) when permission is missing", async () => {
    mockGetPermissions.mockResolvedValue({ granted: false, canAskAgain: true });
    await push.registerPushTokenWithBackend();
    expect(mockRequestPermissions).not.toHaveBeenCalled();
    expect(mockRegisterDeviceToken).not.toHaveBeenCalled();
  });
});

describe("askForNotificationsOnce", () => {
  it("says to explain first, only once, and never opens the system dialog itself", async () => {
    mockGetPermissions.mockResolvedValue({ granted: false, canAskAgain: true });
    mockRequestPermissions.mockResolvedValue({ granted: true });

    expect(await push.askForNotificationsOnce()).toBe(true);
    expect(mockRequestPermissions).not.toHaveBeenCalled();

    // What the popup's "Turn on" button does.
    await push.registerPushTokenWithBackend({ prompt: true });
    await flush();
    expect(mockRequestPermissions).toHaveBeenCalledTimes(1);
    expect(mockRegisterDeviceToken).toHaveBeenCalledWith("fcm-token", "android");

    expect(await push.askForNotificationsOnce()).toBe(false);
  });

  it("registers silently when notifications are already allowed", async () => {
    mockGetPermissions.mockResolvedValue({ granted: true, canAskAgain: true });
    expect(await push.askForNotificationsOnce()).toBe(false);
    expect(mockRegisterDeviceToken).toHaveBeenCalledTimes(1);
  });

  it("stays quiet when Android will no longer show the dialog", async () => {
    mockGetPermissions.mockResolvedValue({ granted: false, canAskAgain: false });
    expect(await push.askForNotificationsOnce()).toBe(false);
  });
});
