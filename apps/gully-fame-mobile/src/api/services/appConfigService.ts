import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiGet } from "../client";
import { parseRemoteConfig, setRemoteConfig, type RemoteConfig } from "@/config/remoteConfig";

/**
 * GET public/app-config (no sign-in): maintenance, app versions and feature switches set in the
 * admin panel's Settings page. The last answer is kept on the device so a cold start offline
 * still honours a forced update or paused feature.
 */

const CACHE_KEY = "@gullyfame_app_config";

/** Applies the saved copy (if any). Call once at start-up, before the first fetch. */
export async function loadCachedAppConfig(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (raw) setRemoteConfig(parseRemoteConfig(JSON.parse(raw)));
  } catch {
    // A broken cache is ignored; the next fetch replaces it.
  }
}

/** Fetches and applies the server's config. Returns null when it can't be read (offline, or not built yet). */
export async function refreshAppConfig(): Promise<RemoteConfig | null> {
  try {
    const data = await apiGet<unknown>("public/app-config", { skipAuth: true });
    const cfg = parseRemoteConfig(data);
    setRemoteConfig(cfg);
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify(data ?? {})).catch(() => undefined);
    return cfg;
  } catch {
    // 404 until the backend ships the endpoint; network errors keep the last known config.
    return null;
  }
}
