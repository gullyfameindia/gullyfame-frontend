/**
 * Text and app icon set in the admin panel (GET public/app-content; App Content > App Text & Icon).
 *
 * Every text the admin can change is listed, with its built-in default, in
 * src/content/appTextCatalog.json (the admin panel keeps an identical copy). The server only
 * stores the texts the admin changed, so anything else shows its default, and until the server
 * answers the app shows exactly what is built in.
 *
 * Plain TypeScript (no React) so screens, services and tests can all use it.
 */
import catalog from "@/content/appTextCatalog.json";

export interface AppContent {
  texts: Record<string, string>;
  appIcon: string;
}

export const DEFAULT_APP_CONTENT: AppContent = { texts: {}, appIcon: "default" };

type CatalogItem = { key: string; default: string };
const DEFAULTS: Record<string, string> = Object.fromEntries(
  (catalog.sections as { items: CatalogItem[] }[]).flatMap((s) => s.items.map((i) => [i.key, i.default]))
);

export type AppTextKey = string;

/** The built-in text for a key ("" for a key that is not in the catalog). */
export const defaultAppText = (key: AppTextKey): string => DEFAULTS[key] ?? "";

/** Reads the server's answer; anything of the wrong type is ignored. */
export function parseAppContent(raw: unknown): AppContent {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const texts: Record<string, string> = {};
  if (r.texts && typeof r.texts === "object" && !Array.isArray(r.texts)) {
    for (const [k, v] of Object.entries(r.texts as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) texts[k] = v.trim();
    }
  }
  const appIcon = typeof r.appIcon === "string" && /^[a-z0-9_]{1,40}$/i.test(r.appIcon) ? r.appIcon : "default";
  return { texts, appIcon };
}

// ---- store ----

let current: AppContent = DEFAULT_APP_CONTENT;
const listeners = new Set<(c: AppContent) => void>();

export const getAppContent = () => current;

export function setAppContent(next: AppContent) {
  current = next;
  listeners.forEach((l) => l(current));
}

export function subscribeAppContent(listener: (c: AppContent) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The admin's text for a key, or the built-in one. */
export const appText = (key: AppTextKey, content: AppContent = current): string =>
  content.texts[key] ?? defaultAppText(key);
