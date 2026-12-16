// Editor content from the admin panel: the editor config, filter recipes and lens placement.
import { EMPTY_EDITOR_CONFIG, isToolEnabled, parseEditorConfig } from "@/config/editorConfig";
import { parseFilterRecipe } from "@/api/services/filterLibraryService";
import { parseLensRect } from "@/api/services/lensService";

// jest.mock calls are hoisted above the imports.
jest.mock("@/api/client", () => ({ apiGet: jest.fn() }));

describe("parseEditorConfig", () => {
  it("keeps valid values and drops invalid ones", () => {
    const cfg = parseEditorConfig({
      version: 3,
      tools: { draw: false, text: true, bogus: false, music: "no" },
      text: {
        fonts: [
          { family: "Anton", category: "display", weights: [400], hindi: false },
          { family: "Baloo 2", category: "nope", weights: [700, 450, 400, 700], hindi: true, italic: true },
          { family: "anton" }, // duplicate (case-insensitive)
          { weights: [400] }, // no family
        ],
        defaultFont: { family: "Rubik", weight: 650 },
        colors: ["#ffffff", "#FFFFFF", "red", "#12345", "#ff000080"],
        looks: [
          { id: "meme", label: "Meme", style: { fontFamily: "Anton", uppercase: true, outlineWidth: 5, effect: "sparkle", color: "#fff" } },
          { id: "meme", label: "Again" },
          { id: "x" },
        ],
        googleFonts: false,
      },
      captions: { colors: ["#000000"] },
      link: { labels: ["  Shop now ", "shop now", "", "A label that is far too long to fit on the button"] },
      voiceEffects: ["robot", "laser", "none"],
    });

    expect(cfg.loaded).toBe(true);
    expect(cfg.version).toBe(3);
    expect(cfg.tools).toEqual({ draw: false, text: true });
    expect(cfg.text.fonts).toEqual([
      { family: "Anton", category: "display", hindi: false, weights: [400], italic: false },
      { family: "Baloo 2", category: "display", hindi: true, weights: [400, 700], italic: true },
    ]);
    expect(cfg.text.defaultFont).toEqual({ family: "Rubik", weight: 700 });
    expect(cfg.text.colors).toEqual(["#FFFFFF", "#FF000080"]);
    expect(cfg.text.looks).toEqual([{ id: "meme", label: "Meme", style: { fontFamily: "Anton", uppercase: true, outlineWidth: 0.3 } }]);
    expect(cfg.text.googleFonts).toBe(false);
    expect(cfg.captions.colors).toEqual(["#000000"]);
    expect(cfg.draw.colors).toEqual([]);
    expect(cfg.link.labels).toEqual(["Shop now", "A label that is far too long t"]);
    expect(cfg.voiceEffects).toEqual(["robot", "none"]);
  });

  it("treats a missing config as everything on and nothing listed", () => {
    const cfg = parseEditorConfig(null);
    expect(cfg.text.fonts).toEqual([]);
    expect(cfg.text.defaultFont).toBeNull();
    expect(cfg.text.googleFonts).toBe(true);
    expect(cfg.voiceEffects).toBeNull();
    expect(isToolEnabled(cfg, "filters")).toBe(true);
    expect(isToolEnabled(EMPTY_EDITOR_CONFIG, "lenses")).toBe(true);
    expect(isToolEnabled(parseEditorConfig({ tools: { lenses: false } }), "lenses")).toBe(false);
  });
});

describe("parseFilterRecipe", () => {
  it("clamps values, converts the tint and drops no-op fields", () => {
    expect(
      parseFilterRecipe({ grayscale: 0, sepia: 0.25, saturate: 9, brightness: 1, contrast: 1.05, tint: { color: "#FF8C28", alpha: 0.1 } })
    ).toEqual({ sepia: 0.25, saturate: 3, contrast: 1.05, tint: { rgb: [255, 140, 40], alpha: 0.1 } });
  });

  it("returns null when the filter would not change the picture", () => {
    expect(parseFilterRecipe(undefined)).toBeNull();
    expect(parseFilterRecipe({ saturate: 1, brightness: 1, tint: { color: "#FFFFFF", alpha: 0 } })).toBeNull();
    expect(parseFilterRecipe({ tint: { color: "orange", alpha: 0.5 } })).toBeNull();
  });
});

describe("parseLensRect", () => {
  it("accepts a placement inside the frame", () => {
    expect(parseLensRect({ x: 0.1, y: 0.2, width: 0.8, height: 0.3 })).toEqual({ x: 0.1, y: 0.2, width: 0.8, height: 0.3 });
  });

  it("uses full frame for a missing, full or out-of-frame placement", () => {
    expect(parseLensRect(null)).toBeUndefined();
    expect(parseLensRect({ x: 0, y: 0, width: 1, height: 1 })).toBeUndefined();
    expect(parseLensRect({ x: 0.5, y: 0, width: 0.8, height: 0.3 })).toBeUndefined();
    expect(parseLensRect({ x: 0, y: 0, width: 0, height: 0.3 })).toBeUndefined();
  });
});
