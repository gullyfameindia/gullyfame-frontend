// Text fonts and styles: reading TTF metrics, picking a family's style, and drawing styled text into the export.
import * as fs from "fs";
import * as path from "path";
import { base64ToBytes, readTtfInfo } from "@/modules/video-editor/camera-module/fonts/ttfInfo";
import { resolveStyle, type FontFamilyDef } from "@/modules/video-editor/camera-module/fonts/fontTypes";
import { buildTextAss } from "@/modules/video-editor/camera-module/utils/bakeOverlays";
import type { TextItem } from "@/types/editor.types";

// jest.mock calls are hoisted above the imports.

jest.mock("expo-file-system/legacy", () => ({ cacheDirectory: "file:///cache/" }));
jest.mock("@/modules/video-editor/camera-module/fonts/fontStore", () => ({ exportFont: jest.fn() }));
jest.mock("@/modules/video-editor/camera-module/utils/ffmpeg", () => ({ toFFmpegPath: (u: string) => u }));

const fontFile = (pkg: string, style: string, file: string) => {
  // Hoisted to the workspace root by npm, or local to the app.
  for (const root of [path.resolve(__dirname, "../../../../../node_modules"), path.resolve(__dirname, "../../../node_modules")]) {
    const p = path.join(root, "@expo-google-fonts", pkg, style, file);
    if (fs.existsSync(p)) return fs.readFileSync(p);
  }
  throw new Error(`missing ${pkg}/${file}`);
};

describe("readTtfInfo", () => {
  it("reads family, weight, italic and the libass size factor from real fonts", () => {
    const rubik = readTtfInfo(new Uint8Array(fontFile("rubik", "700Bold", "Rubik_700Bold.ttf")));
    expect(rubik).toMatchObject({ family: "Rubik", weight: 700, italic: false });
    // The factor the editor used to hard-code for Rubik Bold.
    expect(rubik.sizeFactor).toBeCloseTo(1.532, 3);

    const inter = readTtfInfo(new Uint8Array(fontFile("inter", "700Bold", "Inter_700Bold.ttf")));
    expect(inter.sizeFactor).toBeCloseTo(1.43, 2);

    const courierItalic = readTtfInfo(new Uint8Array(fontFile("courier-prime", "400Regular_Italic", "CourierPrime_400Regular_Italic.ttf")));
    expect(courierItalic.italic).toBe(true);
    expect(courierItalic.weight).toBe(400);
  });

  it("decodes base64 exactly", () => {
    const bytes = new Uint8Array(fontFile("anton", "400Regular", "Anton_400Regular.ttf"));
    expect(base64ToBytes(Buffer.from(bytes).toString("base64"))).toEqual(bytes);
  });
});

describe("resolveStyle", () => {
  const family: FontFamilyDef = {
    id: "x",
    family: "X",
    category: "sans",
    styles: ["300", "400", "400i", "700", "900"],
    defaultStyle: "700",
    bundled: {},
  };
  it("uses the default, an exact match, or the nearest weight", () => {
    expect(resolveStyle(family, undefined, false)).toBe("700");
    expect(resolveStyle(family, 400, true)).toBe("400i");
    expect(resolveStyle(family, 800, false)).toBe("700");
    // No bold italic: the nearest italic.
    expect(resolveStyle(family, 700, true)).toBe("400i");
  });
});

describe("buildTextAss styled text", () => {
  const base: TextItem = {
    id: "t",
    type: "text",
    text: "hello world",
    lines: ["hello", "world"],
    startTime: 0,
    endTime: null,
    x: 0.5,
    y: 0.5,
    fontSize: 0.1,
    color: "#FFFFFF",
    rotation: 0,
    opacity: 1,
    scale: 1,
    alignment: "center",
    background: "none",
    boxWidth: 0.5,
    boxHeight: 0.1,
  };
  const frame = { width: 360, height: 640 };
  const media = { width: 720, height: 1280 };
  const fonts = { t: { family: "Poppins Black", weight: 900, italic: true, sizeFactor: 1.5 } };
  const dialogues = (ass: string) => ass.split("\n").filter((l) => l.startsWith("Dialogue:"));

  it("selects the exact font file by family, weight and italic", () => {
    const [main] = dialogues(buildTextAss([base], frame, media, [], [], fonts));
    // fontPx = 0.1 * 360 / 0.5 = 72; \fs = 72 * 1.5.
    expect(main).toContain("\\fnPoppins Black\\b900\\i1\\fs108.0");
    expect(main).toContain("hello\\Nworld");
  });

  it("draws outline, shadow, uppercase and letter spacing in layers", () => {
    const t = { ...base, outlineWidth: 0.1, outlineColor: "#FF0000", effect: "shadow" as const, uppercase: true, letterSpacing: 0.05 };
    const lines = dialogues(buildTextAss([t], frame, media, [], [], fonts));
    expect(lines).toHaveLength(2);
    const [shadow, main] = lines;
    expect(shadow.startsWith("Dialogue: 1,")).toBe(true);
    expect(shadow).toContain("\\blur");
    expect(main.startsWith("Dialogue: 2,")).toBe(true);
    expect(main).toContain("\\3c&H000000FF\\3a&H00&\\bord7.2");
    expect(main).toContain("\\fsp3.6");
    expect(main).toContain("HELLO\\NWORLD");
  });

  it("draws a measured box as one rounded shape and spaces lines on their own", () => {
    const t = { ...base, background: "solid" as const, color: "#FFD000", lineHeight: 1.5, effect: "glow" as const };
    const lines = dialogues(buildTextAss([t], frame, media, [], [], fonts));
    const [box, ...rest] = lines;
    expect(box).toMatch(/^Dialogue: 0,.*\\p1\}m \d+ 0 l .* b /);
    // Glow layer + text layer, one event per line each.
    expect(rest).toHaveLength(4);
    // Line height 1.5 * 72 = 108: lines centred 54px above and below the item centre (640).
    expect(rest[2]).toContain("\\pos(360.0,586.0)");
    expect(rest[3]).toContain("\\pos(360.0,694.0)");
  });

  it("keeps an old text (no new fields) as before: default font, no outline, one event", () => {
    const lines = dialogues(buildTextAss([base], frame, media));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("\\fnRubik\\b700\\i0");
    expect(lines[0]).toContain("\\bord0");
  });
});

describe("buildTextAss captions", () => {
  const frame = { width: 360, height: 640 };
  const media = { width: 720, height: 1280 };
  const caption = {
    id: "c",
    type: "caption" as const,
    text: "Hello",
    startTime: 0,
    endTime: 2,
    fontSize: 18,
    fontFamily: "System",
    color: "#FFFFFF",
    backgroundColor: "transparent",
    position: "bottom" as const,
    animation: "none" as const,
  };
  const dialogue = (c: typeof caption & Record<string, unknown>) =>
    buildTextAss([], frame, media, [c]).split("\n").find((l) => l.startsWith("Dialogue:"))!;

  it("puts an unmoved caption at its slot, centred", () => {
    // Bottom slot: centre = 0.9H - (18 * 1.25 + 8) / 2 = 576 - 15.25 → 1121.5 in media pixels.
    expect(dialogue(caption)).toContain("\\an5\\q1\\pos(360.0,1121.5)");
  });

  it("uses the dragged spot, pinch size and rotation, and wraps at the preview width", () => {
    const line = dialogue({ ...caption, x: 0.25, y: 0.5, scale: 2, rotation: 15 });
    expect(line).toContain("\\pos(180.0,640.0)\\org(180.0,640.0)\\frz-15.0");
    // 18px * 2 / 0.5.
    expect(line).toContain("\\fs72.0");
    // Wrap width (360 * 0.9 - 20) * 2 / 0.5 = 1216 > 720: no side margins.
    expect(line).toMatch(/,Plain,,0,0,0,,/);
  });
});
