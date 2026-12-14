import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { registerDeviceToken } from "@api/services/userService";

const ASKED_KEY = "@gullyfame_notification_prompt_shown";

/**
 * Which token this device last saved for which account, and when. Lets the automatic call on every
 * app start skip PUT /user/profile when nothing changed. Also listed in SESSION_CACHE_KEYS
 * (utils/userSession.ts) so logout clears it: the server drops the token on logout, so the next
 * sign-in must send it again.
 */
export const PUSH_TOKEN_SENT_KEY = "@gullyfame_push_token_sent";

/** Re-send an unchanged token after this long anyway, in case the server dropped it. */
const RESEND_AFTER_MS = 24 * 60 * 60 * 1000;

type SentRecord = { userId: string; token: string; platform: string; at: number };

async function alreadySent(userId: string, token: string, platform: string): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(PUSH_TOKEN_SENT_KEY);
    if (!raw) return false;
    const sent = JSON.parse(raw) as Partial<SentRecord>;
    return (
      sent.userId === userId &&
      sent.token === token &&
      sent.platform === platform &&
      typeof sent.at === "number" &&
      Date.now() - sent.at < RESEND_AFTER_MS
    );
  } catch {
    return false;
  }
}

/**
 * The backend sends pushes through Firebase Admin, which needs the native
 * device token (FCM on Android, APNs on iOS), not an Expo push token.
 * Returns "" when permission is not granted or the native config is missing.
 *
 * Never shows the system permission dialog unless `prompt` is true. Sign-in
 * screens call this silently; the dialog is shown once, after sign-in, with
 * an explanation first (see askForNotificationsOnce).
 */
export async function getNativePushToken({ prompt = false }: { prompt?: boolean } = {}): Promise<string> {
  if (Platform.OS !== "android" && Platform.OS !== "ios") return "";
  try {
    // Android 13+ shows no permission dialog and returns no token until a channel exists.
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "General",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.granted;
    if (!granted && prompt && existing.canAskAgain) {
      granted = (await Notifications.requestPermissionsAsync()).granted;
    }
    if (!granted) return "";
    const token = await Notifications.getDevicePushTokenAsync();
    return typeof token.data === "string" ? token.data : "";
  } catch {
    return "";
  }
}

export const getDeviceType = (): "android" | "ios" | "" =>
  Platform.OS === "android" ? "android" : Platform.OS === "ios" ? "ios" : "";

/**
 * Saves the device token on the user profile (PUT /user/profile is the only
 * place the backend accepts it). Best-effort: never blocks the UI, and only
 * asks for permission when `prompt` is true.
 *
 * `onlyIfChanged` (the automatic call on app start) skips the request when this
 * account already saved this same token in the last day. Sign-in, sign-up and
 * the Settings switch leave it off and always send.
 */
export async function registerPushTokenWithBackend({
  prompt = false,
  onlyIfChanged = false,
}: { prompt?: boolean; onlyIfChanged?: boolean } = {}): Promise<void> {
  const token = await getNativePushToken({ prompt });
  const platform = getDeviceType();
  if (!token || !platform) return;
  const userId = (await AsyncStorage.getItem("userId").catch(() => null)) || "";
  if (onlyIfChanged && userId && (await alreadySent(userId, token, platform))) return;
  try {
    await registerDeviceToken(token, platform);
    if (userId) {
      const record: SentRecord = { userId, token, platform, at: Date.now() };
      await AsyncStorage.setItem(PUSH_TOKEN_SENT_KEY, JSON.stringify(record)).catch(() => {});
    }
  } catch {
    // Push is optional; the in-app notification list still works.
  }
}

/** Copy for the in-app "explain first" popup shown before the system permission dialog. */
export const NOTIFICATION_PROMPT = {
  title: "Stay in the loop?",
  message:
    "Get notified when someone votes, comments, follows you or messages you, and when your competition results are out. You can change this anytime in Settings.",
  confirmText: "Turn on notifications",
  cancelText: "Not now",
} as const;

/**
 * Called once the user is signed in. If notifications are already allowed it
 * just registers the token. Otherwise it resolves true the first time only,
 * meaning the caller should show the explanation popup (NOTIFICATION_PROMPT)
 * and call registerPushTokenWithBackend({ prompt: true }) if the user agrees.
 */
export async function askForNotificationsOnce(): Promise<boolean> {
  if (Platform.OS !== "android" && Platform.OS !== "ios") return false;
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) {
      // Runs on every app start: skip the profile write when the token is unchanged.
      await registerPushTokenWithBackend({ onlyIfChanged: true });
      return false;
    }
    if (!existing.canAskAgain) return false;
    if (await AsyncStorage.getItem(ASKED_KEY)) return false;
    await AsyncStorage.setItem(ASKED_KEY, "1");
    return true;
  } catch {
    return false;
  }
}
