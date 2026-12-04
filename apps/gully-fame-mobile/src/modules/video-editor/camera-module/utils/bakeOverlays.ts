import * as FileSystem from "expo-file-system/legacy";
import { Asset } from "expo-asset";

import type { CaptionItem, DoodleItem, TextItem } from "@/types/editor.types";
import { toFFmpegPath } from "./ffmpeg";
import {
  TEXT_FONTS,
  TEXT_PAD_X,
  TEXT_PAD_Y,
  fontById,
  resolveTextColors,
} from "../components/preview/textStyles";

/** The on-screen media frame the edits were placed in (media shown with contentFit="cover"). */
export interface FrameSize {
  width: number;
  height: number;
}

const FONTS_DIR = `${FileSystem.cacheDirectory}ass-fonts/`;

/** Copies the bundled TTFs to one folder libass can load them from. */
export async function ensureFonts(): Promise<string> {
  await FileSystem.makeDirectoryAsync(FONTS_DIR, { intermediates: true });
  for (const font of TEXT_FONTS) {
    const target = `${FONTS_DIR}${font.id}.ttf`;
    if ((await FileSystem.getInfoAsync(target)).exists) continue;
    const [asset] = await Asset.loadAsync(font.file);
    if (!asset.localUri) throw new Error(`Font ${font.label} could not be loaded`);
    await FileSystem.copyAsync({ from: asset.localUri, to: target });
  }
  return toFFmpegPath(FONTS_DIR);
}

/** "#RRGGBB" or "rgba(r,g,b,a)" to ASS "&HAABBGGRR" (ASS alpha: 00 opaque, FF transparent). */
function assColor(color: string): string {
  let r = 255, g = 255, b = 255, a = 1;
  const rgba = color.match(/rgba?\(([^)]+)\)/);
  if (rgba) {
    [r, g, b] = rgba[1].split(",").slice(0, 3).map((v) => Number(v.trim()));
    a = Number(rgba[1].split(",")[3] ?? 1);
  } else {
    const n = parseInt(color.replace("#", ""), 16);
    r = (n >> 16) & 255;
    g = (n >> 8) & 255;
    b = n & 255;
  }
  const hex = (v: number) => Math.round(v).toString(16).padStart(2, "0").toUpperCase();
  return `&H${hex((1 - a) * 255)}${hex(b)}${hex(g)}${hex(r)}`;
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
  doodles: DoodleItem[] = []
) {
  const s = Math.max(frame.width / media.width, frame.height / media.height);
  const offX = (frame.width - media.width * s) / 2;
  const offY = (frame.height - media.height * s) / 2;

  const events = texts.map((t) => {
    const font = fontById(t.fontFamily);
    const scale = t.scale ?? 1;
    const fontPx = (t.fontSize * frame.width * scale) / s;
    const colors = resolveTextColors(t.color, t.background ?? "none");
    const cx = (t.x * frame.width - offX) / s;
    const cy = (t.y * frame.height - offY) / s;
    const padX = colors.box ? fontPx * TEXT_PAD_X : 0;
    const padY = colors.box ? fontPx * TEXT_PAD_Y : 0;
    const halfInner = ((t.boxWidth ?? 0) * frame.width * scale) / s / 2 - padX;
    const align = t.alignment ?? "center";
    const [an, px] = align === "left" ? [4, cx - halfInner] : align === "right" ? [6, cx + halfInner] : [5, cx];

    const tags = [
      `\\an${an}`,
      `\\pos(${fmt(px)},${fmt(cy)})`,
      `\\org(${fmt(cx)},${fmt(cy)})`,
      `\\frz${fmt(-t.rotation)}`,
      `\\fn${font.assFamily}`,
      "\\b1",
      `\\fs${fmt(fontPx * font.assSizeFactor)}`,
      `\\c${assColor(colors.text)}`,
      colors.box ? `\\3c${assColor(colors.box)}\\xbord${fmt(padX)}\\ybord${fmt(padY)}` : "\\bord0",
      "\\shad0",
    ].join("");
    const body = (t.lines?.length ? t.lines : t.text.split("\n")).map(assText).join("\\N");
    return `Dialogue: 0,${assSpan(t.startTime, t.endTime)},${colors.box ? "Box" : "Plain"},,0,0,0,,{${tags}}${body}`;
  });

  // Captions (editor Captions tool): centred lines at the top, middle or bottom, shown in their time range.
  const cx = (frame.width / 2 - offX) / s;
  const captionEvents = captions
    .filter((c) => c.text.trim())
    .map((c) => {
      const fontPx = (c.fontSize * (frame.width / 360)) / s;
      const [an, frameY] =
        c.position === "top" ? [8, frame.height * 0.08 + 4] : c.position === "center" ? [8, frame.height * 0.45 + 4] : [2, frame.height * 0.9 - 4];
      const y = (frameY - offY) / s;
      const hasBox = !!c.backgroundColor && c.backgroundColor !== "transparent";
      const tags = [
        `\\an${an}`,
        `\\pos(${fmt(cx)},${fmt(y)})`,
        `\\fs${fmt(fontPx)}`,
        `\\c${assColor(c.color || "#FFFFFF")}`,
        hasBox ? `\\3c${assColor(c.backgroundColor)}\\xbord${fmt(10 / s)}\\ybord${fmt(4 / s)}` : "\\bord0",
        "\\shad0",
      ].join("");
      return `Dialogue: 0,${assSpan(c.startTime, c.endTime)},${hasBox ? "Box" : "Plain"},,0,0,0,,{${tags}}${assText(c.text).replace(/\n/g, "\\N")}`;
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
