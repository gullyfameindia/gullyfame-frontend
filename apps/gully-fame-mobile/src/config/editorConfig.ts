/**
 * Video editor content the admin panel controls (GET public/editor-config,
 * see root-files/BACKEND_EDITOR_CONTENT.md part 1).
 *
 * Plain TypeScript (no React, no API client) so services, screens and tests can all use it.
 * The server decides what the editor OFFERS: which tools show, the featured fonts, text looks,
 * colour palettes, link labels and voice effects. The app only keeps what it needs to DRAW
 * (render engines, FFmpeg recipes, font files it ships for offline use).
 *
 * Rules:
 *  - A tool missing from `tools` is on; only an explicit `false` hides it.
 *  - Every list is validated item by item; a bad item is dropped, never the whole config.
 *  - Until the server has answered once (or the cached copy is read), lists are empty
 *    and the panels say so.
 */

export type EditorTool =
  | "music"
  | "voice"
  | "soundfx"
  | "text"
  | "captions"
  | "stickers"
  | "overlay"
  | "draw"
  | "link"
  | "paste"
  | "filters"
  | "adjust"
  | "lenses";

export const EDITOR_TOOLS: EditorTool[] = [
  "music",
  "voice",
  "soundfx",
  "text",
  "captions",
  "stickers",
  "overlay",
  "draw",
  "link",
  "paste",
  "filters",
  "adjust",
  "lenses",
];

export type ConfigFontCategory = "sans" | "serif" | "display" | "handwriting" | "mono";

/** A font family featured in the text tool's picker, in the order the admin set. */
export interface FeaturedFont {
  /** Google Fonts family name, e.g. "Poppins". */
  family: string;
  category: ConfigFontCategory;
  /** Covers Devanagari (listed under the हिंदी filter). */
  hindi: boolean;
  /** Weights the family has (100..900). */
  weights: number[];
  /** Has italic styles. */
  italic: boolean;
}

/** Style fields a text look sets. Fonts are named by Google family, like FeaturedFont. */
export interface LookStyle {
  fontFamily?: string;
  fontWeight?: number;
  italic?: boolean;
  color?: string;
  background?: "none" | "solid" | "translucent";
  outlineWidth?: number;
  outlineColor?: string;
  effect?: "none" | "shadow" | "glow";
  effectColor?: string;
  letterSpacing?: number;
  lineHeight?: number;
  uppercase?: boolean;
}

export interface TextLookConfig {
  id: string;
  label: string;
  style: LookStyle;
}

export type VoiceEffectId = "none" | "helium" | "deep" | "robot" | "echo" | "radio";
const VOICE_EFFECTS: VoiceEffectId[] = ["none", "helium", "deep", "robot", "echo", "radio"];

export interface EditorConfig {
  /** True once a server answer (fresh or cached) has been applied. */
  loaded: boolean;
  /** Server version of the config, for caching. */
  version: number;
  tools: Partial<Record<EditorTool, boolean>>;
  text: {
    fonts: FeaturedFont[];
    defaultFont: { family: string; weight: number } | null;
    colors: string[];
    looks: TextLookConfig[];
    /** Show "More fonts" (search and download any Google font). */
    googleFonts: boolean;
  };
  captions: { colors: string[] };
  draw: { colors: string[] };
  link: { labels: string[] };
  /** Voice effects offered for music / voice / sound FX tracks, in order. null = every effect the app has. */
  voiceEffects: VoiceEffectId[] | null;
}

export const EMPTY_EDITOR_CONFIG: EditorConfig = {
  loaded: false,
  version: 0,
  tools: {},
  text: { fonts: [], defaultFont: null, colors: [], looks: [], googleFonts: true },
  captions: { colors: [] },
  draw: { colors: [] },
  link: { labels: [] },
  voiceEffects: null,
};

// ---- parsing ----

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, max = 80) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined;
const HEX = /^#([0-9a-f]{6}|[0-9a-f]{8})$/i;
const color = (v: unknown) => {
  const s = str(v, 9);
  return HEX.test(s) ? s.toUpperCase() : "";
};
const unique = <T,>(list: T[], key: (t: T) => string = (t) => String(t)) => {
  const seen = new Set<string>();
  return list.filter((t) => {
    const k = key(t).toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};
const colors = (v: unknown, max = 32) => unique(arr(v).map(color).filter(Boolean)).slice(0, max);
const oneOf = <T extends string>(v: unknown, options: readonly T[]): T | undefined =>
  options.includes(v as T) ? (v as T) : undefined;

const CATEGORIES: ConfigFontCategory[] = ["sans", "serif", "display", "handwriting", "mono"];
const weightList = (v: unknown) =>
  unique(arr(v).filter((w): w is number => typeof w === "number" && w % 100 === 0 && w >= 100 && w <= 900))
    .sort((a, b) => a - b);

function parseFont(v: unknown): FeaturedFont | null {
  const r = obj(v);
  const family = str(r.family, 60);
  if (!family) return null;
  const weights = weightList(r.weights);
  return {
    family,
    category: oneOf(r.category, CATEGORIES) ?? "display",
    hindi: r.hindi === true,
    weights: weights.length ? weights : [400],
    italic: r.italic === true,
  };
}

function parseLookStyle(v: unknown): LookStyle {
  const r = obj(v);
  const style: LookStyle = {};
  const family = str(r.fontFamily, 60);
  if (family) style.fontFamily = family;
  const weight = num(r.fontWeight, 100, 900);
  if (weight !== undefined) style.fontWeight = Math.round(weight / 100) * 100;
  if (typeof r.italic === "boolean") style.italic = r.italic;
  if (color(r.color)) style.color = color(r.color);
  const background = oneOf(r.background, ["none", "solid", "translucent"] as const);
  if (background) style.background = background;
  const outline = num(r.outlineWidth, 0, 0.3);
  if (outline !== undefined) style.outlineWidth = outline;
  if (color(r.outlineColor)) style.outlineColor = color(r.outlineColor);
  const effect = oneOf(r.effect, ["none", "shadow", "glow"] as const);
  if (effect) style.effect = effect;
  if (color(r.effectColor)) style.effectColor = color(r.effectColor);
  const spacing = num(r.letterSpacing, -0.2, 1);
  if (spacing !== undefined) style.letterSpacing = spacing;
  const lineHeight = num(r.lineHeight, 0.6, 3);
  if (lineHeight !== undefined) style.lineHeight = lineHeight;
  if (typeof r.uppercase === "boolean") style.uppercase = r.uppercase;
  return style;
}

function parseLook(v: unknown): TextLookConfig | null {
  const r = obj(v);
  const id = str(r.id, 40);
  const label = str(r.label, 30);
  if (!id || !label) return null;
  return { id, label, style: parseLookStyle(r.style) };
}

/** Reads the server's answer field by field; anything missing or invalid is left out. */
export function parseEditorConfig(raw: unknown): EditorConfig {
  const r = obj(raw);
  const tools: EditorConfig["tools"] = {};
  const rawTools = obj(r.tools);
  for (const key of EDITOR_TOOLS) {
    if (typeof rawTools[key] === "boolean") tools[key] = rawTools[key] as boolean;
  }

  const text = obj(r.text);
  const fonts = unique(arr(text.fonts).map(parseFont).filter((f): f is FeaturedFont => !!f), (f) => f.family).slice(0, 100);
  const def = obj(text.defaultFont);
  const defFamily = str(def.family, 60);
  const defWeight = num(def.weight, 100, 900);

  const voice = arr(r.voiceEffects).filter((e): e is VoiceEffectId => VOICE_EFFECTS.includes(e as VoiceEffectId));

  return {
    loaded: true,
    version: num(r.version, 0, Number.MAX_SAFE_INTEGER) ?? 0,
    tools,
    text: {
      fonts,
      defaultFont: defFamily ? { family: defFamily, weight: defWeight ? Math.round(defWeight / 100) * 100 : 400 } : null,
      colors: colors(text.colors),
      looks: unique(arr(text.looks).map(parseLook).filter((l): l is TextLookConfig => !!l), (l) => l.id).slice(0, 40),
      googleFonts: text.googleFonts !== false,
    },
    captions: { colors: colors(obj(r.captions).colors) },
    draw: { colors: colors(obj(r.draw).colors) },
    link: { labels: unique(arr(obj(r.link).labels).map((l) => str(l, 30)).filter(Boolean)).slice(0, 12) },
    voiceEffects: Array.isArray(r.voiceEffects) ? unique(voice) : null,
  };
}

// ---- store ----

let current: EditorConfig = EMPTY_EDITOR_CONFIG;
const listeners = new Set<(cfg: EditorConfig) => void>();

export const getEditorConfig = () => current;

export function setEditorConfig(next: EditorConfig) {
  current = next;
  listeners.forEach((l) => l(current));
}

export function subscribeEditorConfig(listener: (cfg: EditorConfig) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A tool is shown unless the admin switched it off. */
export const isToolEnabled = (cfg: EditorConfig, tool: EditorTool) => cfg.tools[tool] !== false;
