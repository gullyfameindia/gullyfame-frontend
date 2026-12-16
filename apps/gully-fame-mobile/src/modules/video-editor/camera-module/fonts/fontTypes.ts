/** Font picker groups. "hindi" is a filter over families that cover Devanagari. */
export type FontCategory = "sans" | "serif" | "display" | "handwriting" | "mono";

/** A weight + italic, written "700" or "700i". */
export type StyleKey = string;

export interface BundledStyle {
  /** React Native fontFamily the file is registered under. */
  rn: string;
  /** require()d TTF. */
  file: number;
}

/**
 * A font family the editor can use: one of the bundled families, or a Google Fonts family
 * the user downloaded (id "g:<fontsource id>", bundled empty).
 */
export interface FontFamilyDef {
  id: string;
  /** Google Fonts family name, also used to download styles that are not bundled. */
  family: string;
  category: FontCategory;
  /** Covers Devanagari (Hindi, Marathi...). */
  hindi?: boolean;
  /** Every style the family has, sorted by weight. */
  styles: StyleKey[];
  defaultStyle: StyleKey;
  bundled: Partial<Record<StyleKey, BundledStyle>>;
}

export const styleKey = (weight: number, italic: boolean): StyleKey => `${weight}${italic ? "i" : ""}`;

export const parseStyleKey = (key: StyleKey) => ({ weight: parseInt(key, 10), italic: key.endsWith("i") });

export const WEIGHT_NAMES: Record<number, string> = {
  100: "Thin",
  200: "Extra Light",
  300: "Light",
  400: "Regular",
  500: "Medium",
  600: "Semi Bold",
  700: "Bold",
  800: "Extra Bold",
  900: "Black",
};

/** Weights a family has (upright or italic), ascending. */
export const familyWeights = (f: FontFamilyDef) =>
  [...new Set(f.styles.map((k) => parseStyleKey(k).weight))].sort((a, b) => a - b);

/**
 * The family's style closest to the request: same italic if it exists at that weight,
 * else the nearest weight with that italic, else the nearest upright weight.
 */
export function resolveStyle(f: FontFamilyDef, weight: number | undefined, italic: boolean | undefined): StyleKey {
  const want = styleKey(weight ?? parseStyleKey(f.defaultStyle).weight, !!italic);
  if (f.styles.includes(want)) return want;
  const w = parseStyleKey(want).weight;
  const nearest = (keys: StyleKey[]) =>
    keys.slice().sort((a, b) => Math.abs(parseStyleKey(a).weight - w) - Math.abs(parseStyleKey(b).weight - w))[0];
  const sameItalic = f.styles.filter((k) => k.endsWith("i") === !!italic);
  return nearest(sameItalic.length ? sameItalic : f.styles) ?? f.defaultStyle;
}
