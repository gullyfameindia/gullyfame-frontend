import fs from "fs";
import path from "path";
import catalog from "@/content/appTextCatalog.json";
import { appText, defaultAppText, parseAppContent, setAppContent, getAppContent, DEFAULT_APP_CONTENT } from "@/config/appContent";

const root = path.resolve(__dirname, "../../..");

describe("app text catalog", () => {
  it("is identical to the admin panel's copy", () => {
    const mobile = fs.readFileSync(path.join(root, "src/content/appTextCatalog.json"), "utf8");
    const admin = fs.readFileSync(path.join(root, "../gully-fame-admin/lib/appTextCatalog.json"), "utf8");
    expect(admin).toBe(mobile);
  });

  it("has unique, well-formed keys with a default for each", () => {
    const keys = catalog.sections.flatMap((s) => s.items.map((i) => i.key));
    expect(new Set(keys).size).toBe(keys.length);
    for (const s of catalog.sections) {
      for (const i of s.items) {
        expect(i.key).toMatch(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/i);
        expect(i.default.trim()).not.toBe("");
        expect(i.label.trim()).not.toBe("");
      }
    }
  });

  it("lists only app icons this build contains", () => {
    const app = JSON.parse(fs.readFileSync(path.join(root, "app.json"), "utf8")).expo;
    const entry = (app.plugins as unknown[]).find((p) => Array.isArray(p) && p[0] === "expo-alternate-app-icons") as
      | [string, { name: string }[]]
      | undefined;
    const built = (entry?.[1] ?? []).map((i) => i.name.toLowerCase());
    for (const icon of catalog.appIcons) {
      if (icon.name === "default") continue;
      expect(built).toContain(icon.name.toLowerCase());
    }
  });
});

describe("app content", () => {
  afterEach(() => setAppContent(DEFAULT_APP_CONTENT));

  it("shows built-in text until the admin changes it", () => {
    expect(appText("signin.title")).toBe("Welcome back!");
    setAppContent(parseAppContent({ texts: { "signin.title": "  Namaste!  " } }));
    expect(appText("signin.title")).toBe("Namaste!");
    expect(appText("signin.subtitle")).toBe(defaultAppText("signin.subtitle"));
  });

  it("ignores bad values from the server", () => {
    const c = parseAppContent({ texts: { a: 5, b: "", c: "ok" }, appIcon: "../x" });
    expect(c.texts).toEqual({ c: "ok" });
    expect(c.appIcon).toBe("default");
    expect(parseAppContent(null)).toEqual(DEFAULT_APP_CONTENT);
    expect(getAppContent()).toEqual(DEFAULT_APP_CONTENT);
  });
});
