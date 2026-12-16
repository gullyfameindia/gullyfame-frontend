// Web version of pushToken.ts: push notifications are not offered on web yet (version 1), so
// every function is a no-op. Same exports as pushToken.ts. The in-app notification list still works.

export const PUSH_TOKEN_SENT_KEY = "@gullyfame_push_token_sent";

export async function getNativePushToken(_options: { prompt?: boolean } = {}): Promise<string> {
  return "";
}

export const getDeviceType = (): "android" | "ios" | "" => "";

export async function registerPushTokenWithBackend(
  _options: { prompt?: boolean; onlyIfChanged?: boolean } = {}
): Promise<void> {}

export const NOTIFICATION_PROMPT = {
  title: "Stay in the loop?",
  message:
    "Get notified when someone votes, comments, follows you or messages you, and when your competition results are out. You can change this anytime in Settings.",
  confirmText: "Turn on notifications",
  cancelText: "Not now",
} as const;

export async function askForNotificationsOnce(): Promise<boolean> {
  return false;
}
