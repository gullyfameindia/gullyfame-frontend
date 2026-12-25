import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import Constants from "expo-constants";

/**
 * Switches the home-screen icon to the one the admin picked. Only icons built into the app can be
 * used: they are listed in app.json under the "expo-alternate-app-icons" plugin (and in
 * appIcons of src/content/appTextCatalog.json, for the admin panel). "default" is the normal icon.
 * An unknown name, a build without the native module, or web: nothing happens.
 */

const toPascalCase = (s: string) =>
  s
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");

/** The alternate icon names this build contains (PascalCase, as the plugin registers them). */
export function builtInAlternateIcons(): string[] {
  const plugins = (Constants.expoConfig?.plugins ?? []) as unknown[];
  const entry = plugins.find((p) => Array.isArray(p) && p[0] === "expo-alternate-app-icons") as
    | [string, ({ name?: string } | string)[]]
    | undefined;
  const list = Array.isArray(entry?.[1]) ? entry[1] : [];
  return list
    .map((i) => (typeof i === "string" ? i.split("/").pop()?.replace(/\.png$/i, "") ?? "" : i?.name ?? ""))
    .filter(Boolean)
    .map(toPascalCase);
}

export async function applyAppIcon(name: string): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    // Check first: importing the package without its native module (an older build) is reported as a
    // fatal error by Metro's module loader, which the catch below never sees.
    if (!requireOptionalNativeModule("ExpoAlternateAppIcons")) return;
    const icons = await import("expo-alternate-app-icons");
    if (!icons.supportsAlternateIcons) return;
    const wanted = !name || name === "default" ? null : toPascalCase(name);
    if (wanted && !builtInAlternateIcons().includes(wanted)) return;
    const currentIcon = icons.getAppIconName();
    if ((currentIcon ?? null) === wanted) return;
    if (wanted === null && (!currentIcon || currentIcon === "default")) return;
    await icons.setAlternateAppIcon(wanted);
  } catch {
    // The system refused: keep the current icon.
  }
}
