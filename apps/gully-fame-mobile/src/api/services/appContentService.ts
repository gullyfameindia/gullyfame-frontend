import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiGet } from "../client";
import { parseAppContent, setAppContent, type AppContent } from "@/config/appContent";
import { applyAppIcon } from "@/utils/appIcon";

/**
 * GET public/app-content (no sign-in): the headings, descriptions and app icon set in the admin
 * panel. The last answer is kept on the device so the next launch (and an offline one) shows the
 * admin's texts straight away.
 */

const CACHE_KEY = "@gullyfame_app_content";

/** Applies the saved copy (if any). Call once at start-up, before the first fetch. */
export async function loadCachedAppContent(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (raw) setAppContent(parseAppContent(JSON.parse(raw)));
  } catch {
    // A broken cache is ignored; the next fetch replaces it.
  }
}

/** Fetches and applies the server's content. Returns null when it can't be read. */
export async function refreshAppContent(): Promise<AppContent | null> {
  try {
    const data = await apiGet<unknown>("public/app-content", { skipAuth: true });
    const content = parseAppContent(data);
    setAppContent(content);
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify(data ?? {})).catch(() => undefined);
    void applyAppIcon(content.appIcon);
    return content;
  } catch {
    // Offline, or an older backend without the endpoint: keep the last known texts.
    return null;
  }
}
