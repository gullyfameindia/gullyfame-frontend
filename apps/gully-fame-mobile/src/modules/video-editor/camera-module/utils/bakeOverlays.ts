import * as FileSystem from "expo-file-system/legacy";

import type { CaptionItem, DoodleItem, TextItem } from "@/types/editor.types";
import { toFFmpegPath } from "./ffmpeg";
import { exportFont } from "../fonts/fontStore";
import type { TtfInfo } from "../fonts/ttfInfo";
import {
  GLOW,
  SHADOW,
  TEXT_BOX_RADIUS,
  TEXT_PAD_X,
  TEXT_PAD_Y,
  displayText,
  resolveEffect,
  resolveTextColors,
} from "../components/preview/textStyles";
import { CAPTION_PAD, captionCenter, captionFontPx } from "../components/preview/captionLayout";

/** The on-screen media frame the edits were placed in (media shown with contentFit="cover"). */
export interface FrameSize {
  width: number;
  height: number;
}

const FONTS_DIR = `${FileSystem.cacheDirectory}ass-fonts/`;

/** How libass finds and sizes one text's font (read from the TTF itself). */
export type AssFont = Pick<TtfInfo, "family" | "weight" | "italic" | "sizeFactor">;

/** Rubik Bold, the default font, for a text whose font is unknown. */
const DEFAULT_ASS_FONT: AssFont = { family: "Rubik", weight: 700, italic: false, sizeFactor: 1.532 };

/**
 * Copies the TTF of every text's font (bundled or downloaded) into one folder libass loads from.
 * Returns that folder and each text's font, keyed by text id.
 */
export async function ensureFonts(texts: TextItem[] = []): Promise<{ dir: string; fonts: Record<string, AssFont> }> {
  await FileSystem.makeDirectoryAsync(FONTS_DIR, { intermediates: true });
  const fonts: Record<string, AssFont> = {};
  for (const t of texts) {
    fonts[t.id] = await exportFont(FONTS_DIR, t.fontFamily, t.fontWeight, t.italic);
  }
  return { dir: toFFmpegPath(FONTS_DIR), fonts };
}

/** "#RRGGBB" or "rgba(r,g,b,a)" to its channels (a: 1 opaque, 0 transparent). */
function rgba(color: string) {
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const [r, g, b, a = 1] = m[1].split(",").map((v) => Number(v.trim()));
    return { r, g, b, a };
  }
  const n = parseInt(color.replace("#", ""), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
}

const hex2 = (v: number) => Math.round(v).toString(16).padStart(2, "0").toUpperCase();

/** ASS "&HAABBGGRR" (ASS alpha: 00 opaque, FF transparent). */
function assColor(color: string): string {
  const { r, g, b, a } = rgba(color);
  return `&H${hex2((1 - a) * 255)}${hex2(b)}${hex2(g)}${hex2(r)}`;
}

/** The alpha alone, for \1a..\4a: libass colour tags change only the RGB. */
const assAlpha = (color: string) => `&H${hex2((1 - rgba(color).a) * 255)}&`;

/** A w x h rectangle with corners of radius r, as an ASS drawing from (0,0). */
function roundedRect(w: number, h: number, r: number) {
  const R = Math.round;
  r = Math.min(r, w / 2, h / 2);
  const k = r * 0.448; // Bezier control distance from the corner for a quarter circle.
  return [
    `m ${R(r)} 0 l ${R(w - r)} 0 b ${R(w - k)} 0 ${R(w)} ${R(k)} ${R(w)} ${R(r)}`,
    `l ${R(w)} ${R(h - r)} b ${R(w)} ${R(h - k)} ${R(w - k)} ${R(h)} ${R(w - r)} ${R(h)}`,
    `l ${R(r)} ${R(h)} b ${R(k)} ${R(h)} 0 ${R(h - k)} 0 ${R(h - r)}`,
    `l 0 ${R(r)} b 0 ${R(k)} ${R(k)} 0 ${R(r)} 0`,
  ].join(" ");
}

const assText = (s: string) => s.replace(/\\/g, "/").replace(/[{}]/g, (c) => (c === "{" ? "(" : ")"));
const fmt = (v: number) => v.toFixed(1);

/** Seconds to ASS time "H:MM:SS.cc". */
function assTime(seconds: number): string {
  const cs = Math.max(0, Math.round(seconds * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const sec = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
}
const assSpan = (start: number | undefined, end: number | null | undefined) =>
  `${assTime(start || 0)},${end == null ? "9:59:59.00" : assTime(end)}`;

/**
 * Builds an ASS script that reproduces the preview texts in media pixel space.
 * The preview shows media with contentFit="cover", so frame coordinates are mapped
 * back through the same scale and crop.
 */
export function buildTextAss(
  texts: TextItem[],
  frame: FrameSize,
  media: { width: number; height: number },
  captions: CaptionItem[] = [],
  doodles: DoodleItem[] = [],
  /** Each text's font, by text id (from ensureFonts). */
  fonts: Record<string, AssFont> = {}
) {
  const s = Math.max(frame.width / media.width, frame.height / media.height);
  const offX = (frame.width - media.width * s) / 2;
  const offY = (frame.height - media.height * s) / 2;

  const events = texts.flatMap((t) => {
    const font = fonts[t.id] ?? DEFAULT_ASS_FONT;
    const scale = t.scale ?? 1;
    const fontPx = (t.fontSize * frame.width * scale) / s;
    const colors = resolveTextColors(t.color, t.background ?? "none");
    const effect = resolveEffect(t, colors.text);
    const cx = (t.x * frame.width - offX) / s;
    const cy = (t.y * frame.height - offY) / s;
    const padX = colors.box ? fontPx * TEXT_PAD_X : 0;
    const padY = colors.box ? fontPx * TEXT_PAD_Y : 0;
    const boxW = ((t.boxWidth ?? 0) * frame.width * scale) / s;
    const boxH = ((t.boxHeight ?? 0) * frame.height * scale) / s;
    const halfInner = boxW / 2 - padX;
    const align = t.alignment ?? "center";
    const [an, px] = align === "left" ? [4, cx - halfInner] : align === "right" ? [6, cx + halfInner] : [5, cx];
    const span = assSpan(t.startTime, t.endTime);
    const outline = (t.outlineWidth ?? 0) * fontPx;
    const lines = (t.lines?.length ? t.lines : t.text.split("\n")).map((l) => assText(displayText(l, t.uppercase)));

    // Shared by every layer: rotation about the item centre, then the font, size and spacing.
    const common = [
      `\\org(${fmt(cx)},${fmt(cy)})`,
      `\\frz${fmt(-t.rotation)}`,
      `\\fn${font.family}`,
      `\\b${font.weight}`,
      `\\i${font.italic ? 1 : 0}`,
      `\\fs${fmt(fontPx * font.sizeFactor)}`,
      t.letterSpacing ? `\\fsp${fmt(t.letterSpacing * fontPx)}` : "",
    ].join("");

    // A fixed line height: libass has none, so each line is placed on its own.
    const lineH = t.lineHeight ? t.lineHeight * fontPx : 0;
    const text = (layer: number, tags: string, dx = 0, dy = 0) =>
      lineH
        ? lines.map(
            (line, i) =>
              `Dialogue: ${layer},${span},Plain,,0,0,0,,{\\an${an}\\pos(${fmt(px + dx)},${fmt(cy - (lines.length * lineH) / 2 + (i + 0.5) * lineH + dy)})${common}${tags}}${line}`
          )
        : [`Dialogue: ${layer},${span},Plain,,0,0,0,,{\\an${an}\\pos(${fmt(px + dx)},${fmt(cy + dy)})${common}${tags}}${lines.join("\\N")}`];

    const out: string[] = [];
    if (colors.box && boxW > 0 && boxH > 0) {
      const box = `\\an7\\pos(${fmt(cx - boxW / 2)},${fmt(cy - boxH / 2)})\\org(${fmt(cx)},${fmt(cy)})\\frz${fmt(-t.rotation)}`;
      const paint = `\\1c${assColor(colors.box)}\\1a${assAlpha(colors.box)}\\bord0\\shad0\\p1`;
      out.push(`Dialogue: 0,${span},Plain,,0,0,0,,{${box}${paint}}${roundedRect(boxW, boxH, fontPx * TEXT_BOX_RADIUS)}{\\p0}`);
    } else if (colors.box) {
      // Not measured yet: a box around each line, as libass draws it.
      out.push(...text(0, `\\1a&HFF&\\3c${assColor(colors.box)}\\3a${assAlpha(colors.box)}\\xbord${fmt(padX)}\\ybord${fmt(padY)}\\shad0`).map((e) => e.replace(",Plain,", ",Box,")));
    }

    if (effect?.kind === "shadow") {
      const c = `\\1c${assColor(effect.color)}\\1a${assAlpha(effect.color)}\\3c${assColor(effect.color)}\\3a${assAlpha(effect.color)}`;
      const off = SHADOW.offset * fontPx;
      out.push(...text(1, `${c}\\bord${fmt(outline)}\\shad0\\blur${fmt(SHADOW.radius * fontPx * 0.5)}`, off, off));
    } else if (effect?.kind === "glow") {
      const c = `\\1c${assColor(effect.color)}\\3c${assColor(effect.color)}\\3a&H40&`;
      out.push(...text(1, `${c}\\bord${fmt(outline + GLOW.radius * fontPx * 0.25)}\\shad0\\blur${fmt(GLOW.radius * fontPx * 0.6)}`));
    }

    const stroke = outline > 0 ? `\\3c${assColor(t.outlineColor ?? "#000000")}\\3a&H00&\\bord${fmt(outline)}` : "\\bord0";
    out.push(...text(2, `\\1c${assColor(colors.text)}\\1a${assAlpha(colors.text)}${stroke}\\shad0`));
    return out;
  });

  // Captions (editor Captions tool): centred on their spot (dragged, or the top / middle / bottom slot),
  // at the track's pinch size and rotation, wrapped at the same width as the preview.
  const captionEvents = captions
    .filter((c) => c.text.trim())
    .map((c) => {
      const center = captionCenter(c, frame.width, frame.height);
      const scale = c.scale ?? 1;
      const x = (center.x * frame.width - offX) / s;
      const y = (center.y * frame.height - offY) / s;
      const fontPx = (captionFontPx(c, frame.width) * scale) / s;
      const wrap = ((frame.width * 0.9 - CAPTION_PAD.x * 2) * scale) / s;
      const margin = Math.max(0, Math.round((media.width - wrap) / 2));
      const hasBox = !!c.backgroundColor && c.backgroundColor !== "transparent";
      const tags = [
        "\\an5\\q1",
        `\\pos(${fmt(x)},${fmt(y)})`,
        `\\org(${fmt(x)},${fmt(y)})`,
        `\\frz${fmt(-(c.rotation ?? 0))}`,
        `\\fs${fmt(fontPx)}`,
        `\\c${assColor(c.color || "#FFFFFF")}`,
        hasBox
          ? `\\3c${assColor(c.backgroundColor)}\\3a${assAlpha(c.backgroundColor)}\\xbord${fmt((CAPTION_PAD.x * scale) / s)}\\ybord${fmt((CAPTION_PAD.y * scale) / s)}`
          : "\\bord0",
        "\\shad0",
      ].join("");
      return `Dialogue: 0,${assSpan(c.startTime, c.endTime)},${hasBox ? "Box" : "Plain"},,${margin},${margin},0,,{${tags}}${assText(c.text).replace(/\n/g, "\\N")}`;
    });

  // Doodles: each stroke drawn forward and back as a zero-area ASS shape; its outline
  // (\bord = half the brush width, transparent fill) traces the stroke like the preview's SVG path.
  const doodleEvents = doodles
    .filter((d) => d.points.length > 0)
    .map((d) => {
      const pts = d.points.map((p) => [
        Math.round((p.x * frame.width - offX) / s),
        Math.round((p.y * frame.height - offY) / s),
      ]);
      const path = [...pts, ...pts.slice(0, -1).reverse()];
      const draw = `m ${path[0][0]} ${path[0][1]} l ${path.slice(1).map(([x, y]) => `${x} ${y}`).join(" ")}`;
      const half = Math.max(0.5, (d.width * frame.width) / s / 2);
      const tags = `\\an7\\pos(0,0)\\p1\\bord${fmt(half)}\\1a&HFF&\\3c${assColor(d.color)}\\shad0`;
      return `Dialogue: 0,${assSpan(d.startTime, d.endTime)},Plain,,0,0,0,,{${tags}}${draw}{\\p0}`;
    });

  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${media.width}`,
    `PlayResY: ${media.height}`,
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Plain,Rubik,48,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1",
    "Style: Box,Rubik,48,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,3,0,0,5,0,0,0,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...doodleEvents,
    ...events,
    ...captionEvents,
    "",
  ].join("\n");
}
