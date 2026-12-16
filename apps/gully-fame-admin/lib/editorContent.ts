/**
 * Video editor content (no network): the editor config, filter recipes and lens placement.
 *
 * The mobile app reads the same shapes (gully-fame-mobile src/config/editorConfig.ts,
 * filterLibraryService.ts, lensService.ts) and silently drops anything invalid, so the panel
 * validates here first and tells the admin what is wrong instead.
 * Contract: root-files/BACKEND_EDITOR_CONTENT.md.
 */

/* --------------------------------- Config --------------------------------- */

export const EDITOR_TOOLS = [
  { id: 'music', label: 'Music', hint: 'Background music picker' },
  { id: 'voice', label: 'Voiceover', hint: 'Record a voiceover' },
  { id: 'soundfx', label: 'Sound FX', hint: 'Sound effects library' },
  { id: 'text', label: 'Text', hint: 'Text with fonts and looks' },
  { id: 'captions', label: 'Captions', hint: 'Auto captions' },
  { id: 'stickers', label: 'Stickers', hint: 'Stickers and emoji' },
  { id: 'overlay', label: 'Overlay', hint: 'Photo / video on top' },
  { id: 'draw', label: 'Draw', hint: 'Doodles' },
  { id: 'link', label: 'Link', hint: 'Call-to-action button' },
  { id: 'paste', label: 'Paste', hint: 'Paste an image' },
  { id: 'filters', label: 'Filters', hint: 'Colour filters (camera Effects too)' },
  { id: 'adjust', label: 'Adjust', hint: 'Brightness, contrast...' },
  { id: 'lenses', label: 'Lenses', hint: 'Camera frame overlays' },
] as const;
export type EditorTool = (typeof EDITOR_TOOLS)[number]['id'];

export const FONT_CATEGORIES = ['sans', 'serif', 'display', 'handwriting', 'mono'] as const;
export type FontCategory = (typeof FONT_CATEGORIES)[number];

export const VOICE_EFFECTS = [
  { id: 'none', label: 'None' },
  { id: 'helium', label: 'Helium' },
  { id: 'deep', label: 'Deep' },
  { id: 'robot', label: 'Robot' },
  { id: 'echo', label: 'Echo' },
  { id: 'radio', label: 'Radio' },
] as const;
export type VoiceEffectId = (typeof VOICE_EFFECTS)[number]['id'];

export const WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

export interface FeaturedFont {
  family: string;
  category: FontCategory;
  hindi: boolean;
  weights: number[];
  italic: boolean;
}

export interface LookStyle {
  fontFamily?: string;
  fontWeight?: number;
  italic?: boolean;
  color?: string;
  background?: 'none' | 'solid' | 'translucent';
  outlineWidth?: number;
  outlineColor?: string;
  effect?: 'none' | 'shadow' | 'glow';
  effectColor?: string;
  letterSpacing?: number;
  lineHeight?: number;
  uppercase?: boolean;
}

export interface TextLook {
  id: string;
  label: string;
  style: LookStyle;
}

export interface EditorConfig {
  version: number;
  tools: Partial<Record<EditorTool, boolean>>;
  text: {
    fonts: FeaturedFont[];
    defaultFont: { family: string; weight: number } | null;
    colors: string[];
    looks: TextLook[];
    googleFonts: boolean;
  };
  captions: { colors: string[] };
  draw: { colors: string[] };
  link: { labels: string[] };
  /** null = every effect is offered (the key is left out when saving). */
  voiceEffects: VoiceEffectId[] | null;
}

export const LIMITS = { fonts: 100, colors: 32, looks: 40, labels: 12, labelLength: 30, family: 60, lookId: 40, lookLabel: 30 };

export const EMPTY_CONFIG: EditorConfig = {
  version: 0,
  tools: {},
  text: { fonts: [], defaultFont: null, colors: [], looks: [], googleFonts: true },
  captions: { colors: [] },
  draw: { colors: [] },
  link: { labels: [] },
  voiceEffects: null,
};

const obj = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const finite = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

export const HEX = /^#([0-9a-f]{6}|[0-9a-f]{8})$/i;
export const isHex = (v: unknown) => typeof v === 'string' && HEX.test(v);

/** Maps a Fontsource / Google category to the app's. */
export function fontCategoryOf(category: string): FontCategory {
  const c = category.toLowerCase();
  if (c.includes('mono')) return 'mono';
  if (c.includes('hand') || c.includes('script')) return 'handwriting';
  if (c === 'serif') return 'serif';
  if (c.includes('sans')) return 'sans';
  return 'display';
}

function readFont(v: unknown): FeaturedFont | null {
  const r = obj(v);
  const family = str(r.family);
  if (!family) return null;
  const weights = arr(r.weights).filter((w) => (WEIGHTS as readonly number[]).includes(w));
  return {
    family,
    category: (FONT_CATEGORIES as readonly string[]).includes(r.category) ? r.category : 'display',
    hindi: r.hindi === true,
    weights: weights.length ? Array.from(new Set(weights as number[])).sort((a, b) => a - b) : [400],
    italic: r.italic === true,
  };
}

function readLookStyle(v: unknown): LookStyle {
  const r = obj(v);
  const s: LookStyle = {};
  if (str(r.fontFamily)) s.fontFamily = str(r.fontFamily);
  if (finite(r.fontWeight) !== undefined) s.fontWeight = r.fontWeight;
  if (typeof r.italic === 'boolean') s.italic = r.italic;
  if (isHex(r.color)) s.color = r.color;
  if (['none', 'solid', 'translucent'].includes(r.background)) s.background = r.background;
  if (finite(r.outlineWidth) !== undefined) s.outlineWidth = r.outlineWidth;
  if (isHex(r.outlineColor)) s.outlineColor = r.outlineColor;
  if (['none', 'shadow', 'glow'].includes(r.effect)) s.effect = r.effect;
  if (isHex(r.effectColor)) s.effectColor = r.effectColor;
  if (finite(r.letterSpacing) !== undefined) s.letterSpacing = r.letterSpacing;
  if (finite(r.lineHeight) !== undefined) s.lineHeight = r.lineHeight;
  if (typeof r.uppercase === 'boolean') s.uppercase = r.uppercase;
  return s;
}

/** Reads the server's editor config (or the starter file) into the form's shape. */
export function readEditorConfig(raw: unknown): EditorConfig {
  const r = obj(raw);
  const tools: EditorConfig['tools'] = {};
  for (const t of EDITOR_TOOLS) if (typeof obj(r.tools)[t.id] === 'boolean') tools[t.id] = obj(r.tools)[t.id];
  const text = obj(r.text);
  const def = obj(text.defaultFont);
  const colors = (v: unknown) => arr(v).filter(isHex).map((c: string) => c.toUpperCase());
  return {
    version: finite(r.version) ?? 0,
    tools,
    text: {
      fonts: arr(text.fonts).map(readFont).filter((f): f is FeaturedFont => !!f),
      defaultFont: str(def.family) ? { family: str(def.family), weight: finite(def.weight) ?? 400 } : null,
      colors: colors(text.colors),
      looks: arr(text.looks)
        .map((l) => ({ id: str(obj(l).id), label: str(obj(l).label), style: readLookStyle(obj(l).style) }))
        .filter((l) => l.id && l.label),
      googleFonts: text.googleFonts !== false,
    },
    captions: { colors: colors(obj(r.captions).colors) },
    draw: { colors: colors(obj(r.draw).colors) },
    link: { labels: arr(obj(r.link).labels).map(str).filter(Boolean) },
    voiceEffects: Array.isArray(r.voiceEffects)
      ? r.voiceEffects.filter((e: unknown) => VOICE_EFFECTS.some((v) => v.id === e))
      : null,
  };
}

const dupes = (list: string[]) => {
  const seen = new Set<string>();
  return Array.from(new Set(list.filter((x) => (seen.has(x.toLowerCase()) ? true : (seen.add(x.toLowerCase()), false)))));
};

/** Everything the app would reject or ignore, as messages for the admin. Empty = OK to save. */
export function validateEditorConfig(cfg: EditorConfig): string[] {
  const errors: string[] = [];
  const t = cfg.text;
  if (t.fonts.length > LIMITS.fonts) errors.push(`At most ${LIMITS.fonts} featured fonts.`);
  for (const f of t.fonts) {
    if (!f.family || f.family.length > LIMITS.family) errors.push(`Font "${f.family || '(empty)'}": name must be 1-${LIMITS.family} characters.`);
    if (!f.weights.length) errors.push(`Font "${f.family}": pick at least one weight.`);
  }
  for (const d of dupes(t.fonts.map((f) => f.family))) errors.push(`Font "${d}" is listed twice.`);

  if (t.defaultFont) {
    const f = t.fonts.find((x) => x.family.toLowerCase() === t.defaultFont!.family.toLowerCase());
    if (!f) errors.push(`The default font "${t.defaultFont.family}" must be one of the featured fonts.`);
    else if (!f.weights.includes(t.defaultFont.weight)) errors.push(`The default font weight ${t.defaultFont.weight} is not one of ${f.family}'s weights.`);
  }

  const palettes: [string, string[]][] = [
    ['Text colours', t.colors],
    ['Caption colours', cfg.captions.colors],
    ['Drawing colours', cfg.draw.colors],
  ];
  for (const [name, list] of palettes) {
    if (list.length > LIMITS.colors) errors.push(`${name}: at most ${LIMITS.colors}.`);
    for (const c of list) if (!isHex(c)) errors.push(`${name}: "${c}" is not a #RRGGBB colour.`);
    for (const d of dupes(list)) errors.push(`${name}: ${d} is listed twice.`);
  }

  if (t.looks.length > LIMITS.looks) errors.push(`At most ${LIMITS.looks} looks.`);
  for (const l of t.looks) {
    const name = `Look "${l.label || l.id || '(new)'}"`;
    if (!/^[a-z0-9][a-z0-9-_]{0,39}$/i.test(l.id)) errors.push(`${name}: id must be 1-${LIMITS.lookId} letters, digits, - or _.`);
    if (!l.label || l.label.length > LIMITS.lookLabel) errors.push(`${name}: label must be 1-${LIMITS.lookLabel} characters.`);
    const s = l.style;
    if (s.fontFamily && !t.fonts.some((f) => f.family.toLowerCase() === s.fontFamily!.toLowerCase()) && !t.googleFonts)
      errors.push(`${name}: font "${s.fontFamily}" is not featured and Google Fonts download is off.`);
    if (s.outlineWidth !== undefined && (s.outlineWidth < 0 || s.outlineWidth > 0.3)) errors.push(`${name}: outline must be 0-0.3.`);
    if (s.letterSpacing !== undefined && (s.letterSpacing < -0.2 || s.letterSpacing > 1)) errors.push(`${name}: letter spacing must be -0.2 to 1.`);
    if (s.lineHeight !== undefined && (s.lineHeight < 0.6 || s.lineHeight > 3)) errors.push(`${name}: line height must be 0.6-3.`);
  }
  for (const d of dupes(t.looks.map((l) => l.id))) errors.push(`Look id "${d}" is used twice.`);

  if (cfg.link.labels.length > LIMITS.labels) errors.push(`At most ${LIMITS.labels} link labels.`);
  for (const l of cfg.link.labels) if (l.length > LIMITS.labelLength) errors.push(`Link label "${l}" is longer than ${LIMITS.labelLength} characters.`);
  for (const d of dupes(cfg.link.labels)) errors.push(`Link label "${d}" is listed twice.`);
  return errors;
}

/** The body for PUT admin/editor-config (version is set by the server). */
export function editorConfigBody(cfg: EditorConfig): Record<string, unknown> {
  const body: Record<string, unknown> = {
    tools: cfg.tools,
    text: cfg.text,
    captions: cfg.captions,
    draw: cfg.draw,
    link: cfg.link,
  };
  if (cfg.voiceEffects) body.voiceEffects = cfg.voiceEffects.includes('none') ? cfg.voiceEffects : ['none', ...cfg.voiceEffects];
  return body;
}

/* --------------------------------- Filters -------------------------------- */

export interface FilterRecipe {
  grayscale?: number;
  sepia?: number;
  saturate?: number;
  brightness?: number;
  contrast?: number;
  tint?: { color: string; alpha: number };
}

/** Slider ranges; neutral is the value that leaves the picture unchanged. */
export const RECIPE_FIELDS = [
  { key: 'grayscale', label: 'Black & white', min: 0, max: 1, step: 0.01, neutral: 0 },
  { key: 'sepia', label: 'Sepia', min: 0, max: 1, step: 0.01, neutral: 0 },
  { key: 'saturate', label: 'Saturation', min: 0, max: 3, step: 0.01, neutral: 1 },
  { key: 'brightness', label: 'Brightness', min: 0, max: 2, step: 0.01, neutral: 1 },
  { key: 'contrast', label: 'Contrast', min: 0, max: 2, step: 0.01, neutral: 1 },
] as const;
export type RecipeKey = (typeof RECIPE_FIELDS)[number]['key'];

/** Same reading as the app: clamped, neutral values dropped, null when nothing changes. */
export function readRecipe(raw: unknown): FilterRecipe | null {
  const r = obj(raw);
  const out: FilterRecipe = {};
  for (const f of RECIPE_FIELDS) {
    const v = finite(r[f.key]);
    if (v === undefined) continue;
    const c = Math.min(f.max, Math.max(f.min, v));
    if (c !== f.neutral) out[f.key] = c;
  }
  const tint = obj(r.tint);
  const alpha = finite(tint.alpha);
  if (typeof tint.color === 'string' && /^#[0-9a-f]{6}$/i.test(tint.color) && alpha && alpha > 0)
    out.tint = { color: tint.color.toUpperCase(), alpha: Math.min(1, alpha) };
  return Object.keys(out).length ? out : null;
}

/** CSS filter for the live preview; the tint is drawn as a coloured layer on top. */
export function recipeCss(recipe: FilterRecipe | null): string {
  if (!recipe) return 'none';
  const parts: string[] = [];
  if (recipe.grayscale) parts.push(`grayscale(${recipe.grayscale})`);
  if (recipe.sepia) parts.push(`sepia(${recipe.sepia})`);
  if (recipe.saturate !== undefined) parts.push(`saturate(${recipe.saturate})`);
  if (recipe.brightness !== undefined) parts.push(`brightness(${recipe.brightness})`);
  if (recipe.contrast !== undefined) parts.push(`contrast(${recipe.contrast})`);
  return parts.join(' ') || 'none';
}

/* ---------------------------------- Lenses --------------------------------- */

export interface LensRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Placement as fractions of the 9:16 frame; null = full frame. Mirrors the app's check. */
export function readLensRect(raw: unknown): LensRect | null {
  const r = obj(raw);
  const unit = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null);
  const [x, y, width, height] = [unit(r.x), unit(r.y), unit(r.width), unit(r.height)];
  if (x === null || y === null || !width || !height || x + width > 1.0001 || y + height > 1.0001) return null;
  if (x === 0 && y === 0 && width === 1 && height === 1) return null;
  return { x, y, width, height };
}
