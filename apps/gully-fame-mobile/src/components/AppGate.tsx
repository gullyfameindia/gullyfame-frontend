import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Image, Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { loadCachedAppConfig, refreshAppConfig } from "@/api/services/appConfigService";
import { loadCachedEditorConfig, refreshEditorConfig } from "@/api/services/editorConfigService";
import { loadCachedAppContent, refreshAppContent } from "@/api/services/appContentService";
import { updateStatus } from "@/config/remoteConfig";
import { useRemoteConfig } from "@/hooks/useRemoteConfig";
import { colors } from "@/theme/tokens";
import { BRAND_LOGO_RATIO } from "@/constants/brand";
import { useBrandLogo } from "@/contexts/BrandingContext";

/**
 * Full-screen blocks the admin panel controls (Settings): maintenance mode and forced updates.
 * Also asks once per new version when an optional update is available.
 * Rendered above every screen in app/_layout.tsx; draws nothing while the app is usable.
 */

const APP_VERSION = Constants.expoConfig?.version ?? "";
const DEFAULT_ANDROID_STORE = "https://play.google.com/store/apps/details?id=com.gullyfame.mobile";
const PROMPTED_KEY = "@gullyfame_update_prompted";
/** Coming back to the app refreshes the config at most this often. */
const REFRESH_EVERY_MS = 60_000;

export default function AppGate() {
  const brandLogo = useBrandLogo();
  const cfg = useRemoteConfig();
  const insets = useSafeAreaInsets();
  const [checking, setChecking] = useState(false);
  const lastFetch = useRef(0);

  const refresh = useCallback(async (force = false) => {
    if (!force && Date.now() - lastFetch.current < REFRESH_EVERY_MS) return;
    lastFetch.current = Date.now();
    // The editor's content too, so the editor opens with it ready (it refreshes again when opened).
    void refreshEditorConfig(force);
    // Headings, descriptions and app icon from the admin panel.
    void refreshAppContent();
    await refreshAppConfig();
  }, []);

  useEffect(() => {
    void loadCachedEditorConfig();
    void loadCachedAppContent();
    loadCachedAppConfig().finally(() => refresh(true));
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const status = updateStatus(APP_VERSION, cfg);
  const storeUrl = Platform.OS === "ios" ? cfg.iosStoreUrl : cfg.androidStoreUrl || DEFAULT_ANDROID_STORE;

  // Optional update: ask once per new version.
  useEffect(() => {
    if (status !== "optional" || cfg.maintenanceMode) return;
    const version = cfg.latestAppVersion;
    AsyncStorage.getItem(PROMPTED_KEY).then((seen) => {
      if (seen === version) return;
      AsyncStorage.setItem(PROMPTED_KEY, version).catch(() => undefined);
      Alert.alert(
        "Update available",
        cfg.updateMessage || `Version ${version} of Gully Fame is out.`,
        storeUrl
          ? [
              { text: "Later", style: "cancel" },
              { text: "Update", onPress: () => Linking.openURL(storeUrl).catch(() => undefined) },
            ]
          : [{ text: "OK" }]
      );
    });
  }, [status, cfg.maintenanceMode, cfg.latestAppVersion, cfg.updateMessage, storeUrl]);

  const tryAgain = async () => {
    setChecking(true);
    await refresh(true);
    setChecking(false);
  };

  const openStore = () => {
    if (storeUrl) Linking.openURL(storeUrl).catch(() => undefined);
  };

  const mode = cfg.maintenanceMode ? "maintenance" : status === "force" ? "update" : null;
  if (!mode) return null;
  const title = mode === "maintenance" ? "We'll be right back" : "Update Gully Fame";
  const body =
    mode === "maintenance"
      ? cfg.maintenanceMessage || "Gully Fame is down for maintenance. Please check back soon."
      : cfg.updateMessage || "This version is no longer supported. Update to keep using the app.";
  const actionLabel = mode === "maintenance" ? "Try again" : storeUrl ? "Update now" : null;

  return (
    <View style={[styles.cover, { paddingTop: insets.top, paddingBottom: insets.bottom + 24 }]} testID="app-gate">
      <View style={styles.center}>
        <Image source={brandLogo} style={styles.logo} resizeMode="contain" accessibilityLabel="Gully Fame" />
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
      </View>
      {actionLabel ? (
        <Pressable
          style={({ pressed }) => [styles.button, pressed && { opacity: 0.8 }]}
          onPress={() => (mode === "maintenance" ? tryAgain() : openStore())}
          disabled={checking}
          accessibilityRole="button"
        >
          {checking ? <ActivityIndicator color="#241A11" /> : <Text style={styles.buttonText}>{actionLabel}</Text>}
        </Pressable>
      ) : (
        <Text style={styles.hint}>Open the App Store to update.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: colors.page,
    paddingHorizontal: 28,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  logo: { width: 200, height: 200 / BRAND_LOGO_RATIO, marginBottom: 28 },
  title: { color: colors.text, fontSize: 22, fontFamily: "Inter_700Bold", textAlign: "center", marginBottom: 10 },
  body: { color: colors.textBody, fontSize: 15, lineHeight: 22, fontFamily: "Inter_400Regular", textAlign: "center" },
  button: {
    height: 50,
    borderRadius: 999,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: "#17100A", fontSize: 16, fontFamily: "Inter_600SemiBold" },
  hint: { color: colors.textMuted, fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" },
});
