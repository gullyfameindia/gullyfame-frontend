import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { registerDeviceToken } from "@api/services/userService";

const ASKED_KEY = "@gullyfame_notification_prompt_shown";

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
 */
export async function registerPushTokenWithBackend({ prompt = false }: { prompt?: boolean } = {}): Promise<void> {
  const token = await getNativePushToken({ prompt });
  const platform = getDeviceType();
  if (!token || !platform) return;
  try {
    await registerDeviceToken(token, platform);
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
      await registerPushTokenWithBackend();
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
