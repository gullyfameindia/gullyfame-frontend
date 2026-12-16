import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiGet } from "../client";
import { getEditorConfig, parseEditorConfig, setEditorConfig, type EditorConfig } from "@/config/editorConfig";

/**
 * GET public/editor-config (no sign-in): the video editor's tools, fonts, looks and palettes,
 * set in the admin panel (App Content > Video Editor). The last answer is kept on the device,
 * so the editor works offline with the content it saw last.
 */

const CACHE_KEY = "@gullyfame_editor_config";
/** Opening the editor refreshes the config at most this often. */
const REFRESH_EVERY_MS = 60_000;

let cacheRead: Promise<void> | null = null;
let lastFetch = 0;
let inFlight: Promise<EditorConfig | null> | null = null;

/** Applies the saved copy once (if there is one and nothing fresher arrived first). */
export function loadCachedEditorConfig(): Promise<void> {
  if (!cacheRead) {
    cacheRead = (async () => {
      try {
        const raw = await AsyncStorage.getItem(CACHE_KEY);
        if (raw && !getEditorConfig().loaded) setEditorConfig(parseEditorConfig(JSON.parse(raw)));
      } catch {
        // A broken cache is ignored; the next fetch replaces it.
      }
    })();
  }
  return cacheRead;
}

/**
 * Fetches and applies the server's config. Returns null when it can't be read (offline, or the
 * endpoint isn't deployed yet); the cached copy then stays in use.
 */
export function refreshEditorConfig(force = false): Promise<EditorConfig | null> {
  if (inFlight) return inFlight;
  if (!force && Date.now() - lastFetch < REFRESH_EVERY_MS) return Promise.resolve(getEditorConfig());
  lastFetch = Date.now();
  inFlight = (async () => {
    try {
      await loadCachedEditorConfig();
      const data = await apiGet<unknown>("public/editor-config", { skipAuth: true });
      const cfg = parseEditorConfig(data);
      setEditorConfig(cfg);
      AsyncStorage.setItem(CACHE_KEY, JSON.stringify(data ?? {})).catch(() => undefined);
      return cfg;
    } catch {
      // Let the next open retry straight away.
      lastFetch = 0;
      return null;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}
