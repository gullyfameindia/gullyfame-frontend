import { useEffect, useState, useSyncExternalStore } from "react";
import * as Font from "expo-font";
import * as FileSystem from "expo-file-system/legacy";
import { Asset } from "expo-asset";

import { getEditorConfig, subscribeEditorConfig, type FeaturedFont } from "@/config/editorConfig";
import { BUNDLED_FAMILIES } from "./bundledFonts";
import { type FontCategory, type FontFamilyDef, type StyleKey, parseStyleKey, resolveStyle } from "./fontTypes";
import { base64ToBytes, readTtfInfo, type TtfInfo } from "./ttfInfo";

/**
 * Every font the text tool can use.
 *  - Featured: the families the admin lists (App Content > Video Editor > Fonts), in that order.
 *  - Downloaded: Google Fonts families the user added from "More fonts".
 * Font FILES the app ships (bundledFonts.ts) are only an offline cache: a featured family that
 * is bundled loads at once, any other is downloaded from Google Fonts on first use. Downloaded
 * TTFs live in the documents folder (kept across launches) and are used both to draw the text
 * and to burn it into the exported video.
 */

/** The font a text falls back to when its own can't be loaded (also offline: it ships with the app). */
export const DEFAULT_FAMILY_ID = "rubik";
const FONT_DIR = `${FileSystem.documentDirectory}text-fonts/`;
const INDEX_FILE = `${FONT_DIR}index.json`;
const CATALOG_FILE = `${FONT_DIR}catalog.json`;
const CATALOG_URL = "https://api.fontsource.org/v1/fonts?type=google";
const CATALOG_MAX_AGE_MS = 7 * 24 * 3600 * 1000;

interface StoredIndex {
  families: FontFamilyDef[];
}

// ---- state + subscription -------------------------------------------------------------------

let downloadedFamilies: FontFamilyDef[] = [];
let featuredFamilies: FontFamilyDef[] = [];
/** Families named by a text look but not featured (styles unknown: regular only). */
const looseFamilies = new Map<string, FontFamilyDef>();
let indexLoaded: Promise<void> | null = null;
let version = 0;
const listeners = new Set<() => void>();
const loaded = new Set<string>();
/** Styles whose last load failed (usually offline), with the reason. */
const failed = new Map<string, string>();
const inFlight = new Map<string, Promise<string>>();

const notify = () => {
  version++;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getVersion = () => version;

const safe = (s: string) => s.replace(/[^A-Za-z0-9]+/g, "_");

function loadIndex() {
  if (!indexLoaded) {
    indexLoaded = (async () => {
      try {
        const info = await FileSystem.getInfoAsync(INDEX_FILE);
        if (info.exists) {
          const stored = JSON.parse(await FileSystem.readAsStringAsync(INDEX_FILE)) as StoredIndex;
          downloadedFamilies = stored.families ?? [];
          notify();
        }
      } catch {
        // A damaged index only forgets the downloaded list; the files are fetched again when used.
      }
    })();
  }
  return indexLoaded;
}

async function saveIndex() {
  await FileSystem.makeDirectoryAsync(FONT_DIR, { intermediates: true });
  await FileSystem.writeAsStringAsync(INDEX_FILE, JSON.stringify({ families: downloadedFamilies } satisfies StoredIndex));
}

// ---- families --------------------------------------------------------------------------------

export const allFamilies = (): FontFamilyDef[] => [...BUNDLED_FAMILIES, ...featuredFamilies, ...downloadedFamilies];

export const getFamily = (id: string | undefined): FontFamilyDef | undefined => {
  if (!id) return undefined;
  const known = allFamilies().find((f) => f.id === id) ?? looseFamilies.get(id);
  if (known || !id.startsWith("g:")) return known;
  // A Google family no longer featured (or not downloaded on this phone): still drawable by name.
  const family = id.slice(2).split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  const loose: FontFamilyDef = { id, family, category: "display", styles: ["400"], defaultStyle: "400", bundled: {} };
  looseFamilies.set(id, loose);
  return loose;
};

/** Fontsource / URL style id of a Google family name: "Baloo 2" -> "baloo-2". */
export const slugOf = (family: string) => family.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const bundledByName = (family: string) => BUNDLED_FAMILIES.find((f) => f.family.toLowerCase() === family.trim().toLowerCase());

/** The admin's featured font as a family: the bundled one when the app ships it, else a Google family. */
function familyOfFeatured(f: FeaturedFont): FontFamilyDef {
  const bundled = bundledByName(f.family);
  if (bundled) return { ...bundled, category: f.category, hindi: f.hindi || bundled.hindi };
  const styles = f.weights.flatMap((w) => [`${w}`, ...(f.italic ? [`${w}i`] : [])]);
  const upright = f.weights.includes(400) ? 400 : f.weights[0];
  return {
    id: `g:${slugOf(f.family)}`,
    family: f.family,
    category: f.category,
    hindi: f.hindi || undefined,
    styles,
    defaultStyle: `${upright}`,
    bundled: {},
  };
}

function applyFeatured(fonts: FeaturedFont[]) {
  featuredFamilies = fonts.map(familyOfFeatured);
  notify();
}
applyFeatured(getEditorConfig().text.fonts);
subscribeEditorConfig((cfg) => {
  if (cfg.text.fonts.map((f) => f.family).join("|") !== featuredFamilies.map((f) => f.family).join("|")) {
    applyFeatured(cfg.text.fonts);
  }
});

/**
 * The family id for a Google family name (used by the admin's text looks and default font):
 * the bundled, featured or downloaded family of that name, else a regular-only Google family.
 */
export function familyIdForName(family: string | undefined): string | undefined {
  if (!family) return undefined;
  const name = family.trim().toLowerCase();
  const known = allFamilies().find((f) => f.family.toLowerCase() === name);
  if (known) return known.id;
  const id = `g:${slugOf(family)}`;
  if (!looseFamilies.has(id)) {
    looseFamilies.set(id, { id, family: family.trim(), category: "display", styles: ["400"], defaultStyle: "400", bundled: {} });
  }
  return id;
}

/** The families the picker lists: featured (admin order), then the user's downloads. */
export const pickerFamilies = (): FontFamilyDef[] => {
  const ids = new Set(featuredFamilies.map((f) => f.id));
  return [...featuredFamilies, ...downloadedFamilies.filter((f) => !ids.has(f.id))];
};

/** The family to draw with: the requested one, or the default while it is unknown. */
export const familyOrDefault = (id: string | undefined) => getFamily(id) ?? BUNDLED_FAMILIES[0];

export const isBundledStyle = (f: FontFamilyDef, key: StyleKey) => !!f.bundled[key];

const rnName = (f: FontFamilyDef, key: StyleKey) => f.bundled[key]?.rn ?? `GF_${safe(f.id)}_${key}`;
const localPath = (f: FontFamilyDef, key: StyleKey) => `${FONT_DIR}${safe(f.id)}_${key}.ttf`;

/** Adds a Google family to "Downloaded" (its default style must already be fetched). */
async function rememberFamily(f: FontFamilyDef) {
  await loadIndex();
  if (pickerFamilies().some((p) => p.id === f.id)) return;
  // Only the description is stored; a bundled family is still drawn from the app's own files.
  downloadedFamilies = [...downloadedFamilies, { ...f, bundled: {} }];
  notify();
  await saveIndex();
}

export async function removeDownloadedFamily(id: string) {
  await loadIndex();
  const f = downloadedFamilies.find((d) => d.id === id);
  if (!f) return;
  downloadedFamilies = downloadedFamilies.filter((d) => d.id !== id);
  notify();
  await saveIndex();
  await Promise.all(f.styles.map((k) => FileSystem.deleteAsync(localPath(f, k), { idempotent: true })));
}

// ---- downloading -----------------------------------------------------------------------------

/** Google's CSS API answers a non-browser client with one full (not split) TTF per style. */
async function googleTtfUrl(family: string, key: StyleKey): Promise<string> {
  const { weight, italic } = parseStyleKey(key);
  const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, "+")}:ital,wght@${italic ? 1 : 0},${weight}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${family} is not available (${res.status})`);
  const css = await res.text();
  const match = css.match(/url\((https:[^)]+)\)/);
  if (!match) throw new Error(`${family} has no downloadable file`);
  return match[1];
}

/** A local file:// URI of the style's TTF, downloading it first when needed. */
async function styleFile(f: FontFamilyDef, key: StyleKey): Promise<string> {
  const bundled = f.bundled[key];
  if (bundled) {
    const [asset] = await Asset.loadAsync(bundled.file);
    if (!asset.localUri) throw new Error(`Font ${f.family} could not be loaded`);
    return asset.localUri;
  }
  const target = localPath(f, key);
  if ((await FileSystem.getInfoAsync(target)).exists) return target;
  await FileSystem.makeDirectoryAsync(FONT_DIR, { intermediates: true });
  const tmp = `${target}.part`;
  const res = await FileSystem.downloadAsync(await googleTtfUrl(f.family, key), tmp);
  if (res.status !== 200) {
    await FileSystem.deleteAsync(tmp, { idempotent: true });
    throw new Error(`Downloading ${f.family} failed (${res.status})`);
  }
  await FileSystem.moveAsync({ from: tmp, to: target });
  return target;
}

/** Registers the style with React Native and returns its fontFamily. Safe to call repeatedly. */
export function loadStyle(f: FontFamilyDef, key: StyleKey): Promise<string> {
  const name = rnName(f, key);
  if (loaded.has(name) || Font.isLoaded(name)) {
    loaded.add(name);
    return Promise.resolve(name);
  }
  let job = inFlight.get(name);
  if (!job) {
    if (failed.delete(name)) notify();
    job = (async () => {
      const bundled = f.bundled[key];
      await Font.loadAsync({ [name]: bundled ? bundled.file : await styleFile(f, key) });
      loaded.add(name);
      notify();
      return name;
    })()
      .catch((e: Error) => {
        failed.set(name, e?.message ?? "Font could not be loaded");
        notify();
        throw e;
      })
      .finally(() => inFlight.delete(name));
    inFlight.set(name, job);
    notify();
  }
  return job;
}

/** Downloads a Google family's default style and adds it to the user's fonts. */
export async function downloadFamily(f: FontFamilyDef): Promise<FontFamilyDef> {
  await loadStyle(f, f.defaultStyle);
  await rememberFamily(f);
  return getFamily(f.id) ?? f;
}

/** True when the style's file is on the phone (shipped with the app, or downloaded before). */
export async function isStyleLocal(f: FontFamilyDef, key: StyleKey): Promise<boolean> {
  if (f.bundled[key]) return true;
  return (await FileSystem.getInfoAsync(localPath(f, key))).exists;
}

/**
 * Loads the default style of every picker family that is already on the phone, so the picker can
 * show each in its own font. Nothing is downloaded: other families download when picked.
 */
export function preloadPickerFonts() {
  void loadIndex().then(() =>
    Promise.all(
      pickerFamilies().map(async (f) => {
        if (await isStyleLocal(f, f.defaultStyle)) await loadStyle(f, f.defaultStyle).catch(() => undefined);
      })
    )
  );
}

// ---- hooks -----------------------------------------------------------------------------------

/** The bundled and downloaded families; re-renders when a download finishes. */
export function usePickerFamilies(): FontFamilyDef[] {
  useSyncExternalStore(subscribe, getVersion);
  useEffect(() => {
    void loadIndex();
  }, []);
  return pickerFamilies();
}

export function useFontFamilies(): FontFamilyDef[] {
  useSyncExternalStore(subscribe, getVersion);
  useEffect(() => {
    void loadIndex();
  }, []);
  return allFamilies();
}

/**
 * The React Native fontFamily for a text's font, loading (or downloading) it on first use.
 * Undefined until it is ready: the text draws in the system font for that moment.
 */
export function useTextFont(familyId: string | undefined, weight: number | undefined, italic: boolean | undefined) {
  useSyncExternalStore(subscribe, getVersion);
  const family = familyOrDefault(familyId);
  const key = resolveStyle(family, weight, italic);
  const name = rnName(family, key);
  const ready = loaded.has(name) || Font.isLoaded(name);

  const hasFailed = failed.has(name);

  useEffect(() => {
    void loadIndex();
    if (!ready && !hasFailed && (getFamily(familyId) || !familyId)) {
      // A failure is kept in `failed` and shown by useFontStatus.
      loadStyle(family, key).catch(() => undefined);
    }
  }, [familyId, family, key, ready, hasFailed]);

  return ready ? name : undefined;
}

/**
 * A family's default style for showing its name in its own font (picker chips): only when the file
 * is already on the phone, so browsing never downloads. `local` is false for fonts that would download.
 */
export function usePreviewFont(familyId: string | undefined): { fontFamily: string | undefined; local: boolean | null } {
  useSyncExternalStore(subscribe, getVersion);
  const family = familyOrDefault(familyId);
  const key = family.defaultStyle;
  const name = rnName(family, key);
  const [local, setLocal] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    isStyleLocal(family, key)
      .then((ok) => {
        if (cancelled) return;
        setLocal(ok);
        if (ok) loadStyle(family, key).catch(() => undefined);
      })
      .catch(() => !cancelled && setLocal(false));
    return () => {
      cancelled = true;
    };
  }, [family, key]);

  return { fontFamily: loaded.has(name) || Font.isLoaded(name) ? name : undefined, local };
}

export type FontStatus = { state: "ready" } | { state: "loading" } | { state: "error"; message: string; retry: () => void };

/** Whether a text's font is ready, still downloading, or failed (with a retry). */
export function useFontStatus(familyId: string | undefined, weight: number | undefined, italic: boolean | undefined): FontStatus {
  useSyncExternalStore(subscribe, getVersion);
  const family = familyOrDefault(familyId);
  const key = resolveStyle(family, weight, italic);
  const name = rnName(family, key);
  if (loaded.has(name) || Font.isLoaded(name)) return { state: "ready" };
  const error = failed.get(name);
  if (error) {
    return {
      state: "error",
      message: error,
      retry: () => {
        loadStyle(family, key).catch(() => undefined);
      },
    };
  }
  return { state: "loading" };
}

// ---- export ----------------------------------------------------------------------------------

export interface ExportFont extends TtfInfo {
  /** Where the TTF was copied, inside the folder handed to libass. */
  path: string;
}

const exportCache = new Map<string, ExportFont>();

/**
 * Copies a text's font file into `dir` (the libass fonts folder) and reads what the ASS script needs.
 * A Google style that can't be fetched (offline) falls back to the default bundled font.
 */
export async function exportFont(
  dir: string,
  familyId: string | undefined,
  weight: number | undefined,
  italic: boolean | undefined
): Promise<ExportFont> {
  await loadIndex();
  let family = familyOrDefault(familyId);
  let key = resolveStyle(family, weight, italic);
  let source: string;
  try {
    source = await styleFile(family, key);
  } catch (e) {
    // eslint-disable-next-line no-console
    if (__DEV__) console.warn("[fonts] export falls back to the default font:", (e as Error)?.message);
    family = BUNDLED_FAMILIES[0];
    key = family.defaultStyle;
    source = await styleFile(family, key);
  }
  const target = `${dir}${safe(family.id)}_${key}.ttf`;
  const cached = exportCache.get(target);
  if (cached && (await FileSystem.getInfoAsync(target)).exists) return cached;
  await FileSystem.deleteAsync(target, { idempotent: true });
  await FileSystem.copyAsync({ from: source, to: target });
  const b64 = await FileSystem.readAsStringAsync(target, { encoding: FileSystem.EncodingType.Base64 });
  const font = { ...readTtfInfo(base64ToBytes(b64)), path: target };
  exportCache.set(target, font);
  return font;
}

// ---- Google catalogue ------------------------------------------------------------------------

interface FontsourceEntry {
  id: string;
  family: string;
  subsets: string[];
  weights: number[];
  styles: string[];
  category: string;
}

const CATEGORY: Record<string, FontCategory> = {
  "sans-serif": "sans",
  serif: "serif",
  display: "display",
  handwriting: "handwriting",
  monospace: "mono",
};

function toFamily(e: FontsourceEntry): FontFamilyDef | null {
  if (!e.weights?.length || /^(Material|Noto Color Emoji)/.test(e.family)) return null;
  const styles = e.weights.flatMap((w) => [
    ...(e.styles.includes("normal") ? [`${w}`] : []),
    ...(e.styles.includes("italic") ? [`${w}i`] : []),
  ]);
  if (!styles.length) return null;
  const upright = styles.filter((k) => !k.endsWith("i"));
  const pool = upright.length ? upright : styles;
  const defaultStyle = pool.find((k) => parseStyleKey(k).weight === 400) ?? pool[0];
  return {
    id: `g:${e.id}`,
    family: e.family,
    category: CATEGORY[e.category] ?? "display",
    hindi: e.subsets.includes("devanagari") || undefined,
    styles,
    defaultStyle,
    bundled: {},
  };
}

let catalogJob: Promise<FontFamilyDef[]> | null = null;

/**
 * The whole Google Fonts library (about 1,900 families), cached for a week.
 * Bundled families are left out (they are already in the picker).
 */
export function loadCatalog(): Promise<FontFamilyDef[]> {
  if (!catalogJob) {
    catalogJob = (async () => {
      let entries: FontsourceEntry[] | null = null;
      const info = await FileSystem.getInfoAsync(CATALOG_FILE);
      const fresh = info.exists && "modificationTime" in info && Date.now() - info.modificationTime * 1000 < CATALOG_MAX_AGE_MS;
      if (fresh) entries = JSON.parse(await FileSystem.readAsStringAsync(CATALOG_FILE));
      if (!entries) {
        try {
          const res = await fetch(CATALOG_URL);
          if (!res.ok) throw new Error(`Font list unavailable (${res.status})`);
          const body = await res.text();
          entries = JSON.parse(body);
          await FileSystem.makeDirectoryAsync(FONT_DIR, { intermediates: true });
          await FileSystem.writeAsStringAsync(CATALOG_FILE, body);
        } catch (e) {
          // Offline: an old list is better than none.
          if (!info.exists) throw e;
          entries = JSON.parse(await FileSystem.readAsStringAsync(CATALOG_FILE));
        }
      }
      // A family the app ships is used from the app (no download needed).
      return (entries ?? [])
        .map((e) => bundledByName(e.family) ?? toFamily(e))
        .filter((f): f is FontFamilyDef => !!f)
        .sort((a, b) => a.family.localeCompare(b.family));
    })().catch((e) => {
      catalogJob = null;
      throw e;
    });
  }
  return catalogJob;
}
