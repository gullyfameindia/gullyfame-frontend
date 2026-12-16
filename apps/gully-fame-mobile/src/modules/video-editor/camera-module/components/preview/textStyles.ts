import type { TextEffect, TextItem } from "@/types/editor.types";

/**
 * How preview text is drawn: box, outline, shadow / glow, spacing and case.
 * What the editor OFFERS (fonts, colours, looks) comes from the admin panel: see
 * config/editorConfig and textLooks.ts. Every option here is drawn the same way by
 * StyledText (screen) and bakeOverlays (exported video).
 */

/** none: plain text; solid: box in the chosen colour; translucent: dark see-through box. */
export type TextBackground = "none" | "solid" | "translucent";

/** Every style choice of a text item (TextItem stores the same fields). */
export interface TextStyle {
  fontId: string;
  fontWeight?: number;
  italic?: boolean;
  color: string;
  background: TextBackground;
  alignment: "left" | "center" | "right";
  outlineWidth?: number;
  outlineColor?: string;
  effect?: TextEffect;
  effectColor?: string;
  letterSpacing?: number;
  lineHeight?: number;
  uppercase?: boolean;
  look?: string;
}

/** Default font size as a fraction of the media frame width. */
export const DEFAULT_TEXT_SIZE = 0.075;
/** Box padding as a fraction of the font size. */
export const TEXT_PAD_X = 0.35;
export const TEXT_PAD_Y = 0.15;
/** Box corner radius as a fraction of the font size. */
export const TEXT_BOX_RADIUS = 0.3;

export const OUTLINE_WIDTHS = [
  { label: "None", value: 0 },
  { label: "Thin", value: 0.035 },
  { label: "Medium", value: 0.07 },
  { label: "Thick", value: 0.12 },
];

export const LETTER_SPACING = { min: -0.1, max: 0.5, step: 0.02 };
export const LINE_HEIGHT = { min: 0.8, max: 2.4, step: 0.1 };

const SHADOW_COLOR = "rgba(0,0,0,0.75)";

/** Shadow / glow geometry, as fractions of the font size. */
export const SHADOW = { offset: 0.06, radius: 0.12 };
export const GLOW = { radius: 0.35 };

const isLight = (hex: string) => {
  if (!hex.startsWith("#")) return true;
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 160;
};

/** Resolves what is drawn: text colour and box colour for a style choice. */
export function resolveTextColors(color: string, background: TextBackground) {
  if (background === "solid") return { text: isLight(color) ? "#000000" : "#FFFFFF", box: color };
  if (background === "translucent") return { text: color, box: "rgba(0,0,0,0.55)" };
  return { text: color, box: undefined };
}

/** The shadow or glow drawn under the text, or undefined for none. */
export function resolveEffect(style: Pick<TextStyle, "effect" | "effectColor">, textColor: string) {
  if (style.effect === "shadow") return { kind: "shadow" as const, color: style.effectColor ?? SHADOW_COLOR };
  if (style.effect === "glow") return { kind: "glow" as const, color: style.effectColor ?? textColor };
  return undefined;
}

/** The style of a stored text item (older items have only font, colour, box and alignment). */
export const styleOfText = (t: TextItem): TextStyle => ({
  fontId: t.fontFamily ?? "rubik",
  fontWeight: t.fontWeight,
  italic: t.italic,
  color: t.color,
  background: t.background ?? "none",
  alignment: t.alignment ?? "center",
  outlineWidth: t.outlineWidth,
  outlineColor: t.outlineColor,
  effect: t.effect,
  effectColor: t.effectColor,
  letterSpacing: t.letterSpacing,
  lineHeight: t.lineHeight,
  uppercase: t.uppercase,
  look: t.look,
});

/** The TextItem fields a style sets. */
export const textFieldsOfStyle = ({ fontId, ...rest }: TextStyle): Partial<TextItem> => ({ fontFamily: fontId, ...rest });

export const displayText = (text: string, uppercase?: boolean) => (uppercase ? text.toUpperCase() : text);
