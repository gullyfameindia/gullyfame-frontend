import { useCallback, useEffect, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useBrandLogo } from "@/contexts/BrandingContext";
import { MENU_ITEMS } from "@/components/modals/ProfileBurgerMenuModal/menuItems";
import { performLogout } from "@/utils/logout";
import { colors, font } from "@/theme/tokens";
import { goToTab, type MainTab } from "./tabNavigation";
import { SIDE_NAV_RAIL, SIDE_NAV_WIDE } from "./sideNav.web";
import NotificationsDrawer from "./NotificationsDrawer.web";

type IconName = keyof typeof Ionicons.glyphMap;
type Entry = { id: string; label: string; icon: IconName; activeIcon: IconName; match?: RegExp; tab?: MainTab; path?: string };

const ENTRIES: Entry[] = [
  { id: "home", label: "Home", icon: "home-outline", activeIcon: "home", match: /^\/home/, tab: "Home" },
  { id: "reels", label: "Reels", icon: "play-circle-outline", activeIcon: "play-circle", match: /^\/reel/, tab: "Reel" },
  { id: "messages", label: "Messages", icon: "paper-plane-outline", activeIcon: "paper-plane", match: /^\/(inbox|chat)/, path: "/(main)/inbox" },
  { id: "search", label: "Search", icon: "search-outline", activeIcon: "search", match: /^\/search/, tab: "Search" },
  { id: "notifications", label: "Notifications", icon: "heart-outline", activeIcon: "heart" },
  { id: "create", label: "Create", icon: "add-circle-outline", activeIcon: "add-circle" },
  { id: "profile", label: "Profile", icon: "person-circle-outline", activeIcon: "person-circle", match: /^\/profile(\/own)?\/?[^/]*$/, tab: "MyFame" },
];

const signIn = () => router.push("/auth/signin");
const isSignedIn = async () => (await AsyncStorage.getItem("isLoggedIn")) === "true";

function Row({ label, icon, active, wide, danger, unread, onPress, testID }: {
  label: string; icon: IconName; active?: boolean; wide: boolean; danger?: boolean; unread?: number; onPress: () => void; testID: string;
}) {
  const [hover, setHover] = useState(false);
  const tint = danger ? colors.danger : active ? colors.accent : colors.text;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={unread ? `${label}, unread` : label}
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={[styles.row, (hover || active) && styles.rowLit]}
    >
      {/* The icon stays in the same place whether the menu is open or not. */}
      <View style={styles.iconBox}>
        <Ionicons name={icon} size={26} color={tint} />
        {unread ? <View style={styles.dot} testID={`${testID}-unread`} /> : null}
      </View>
      {wide ? <Text numberOfLines={1} style={[styles.label, { color: tint }, active && styles.labelActive]}>{label}</Text> : null}
    </Pressable>
  );
}

/**
 * The computer-screen menu on the left: icons only, opening over the page with names while the
 * pointer (or keyboard focus) is on it. Notifications and More open beside it.
 */
export default function SideMenu({ path, unread, onCreate }: { path: string; unread: { chats: number; alerts: number }; onCreate: () => void }) {
  const logo = useBrandLogo();
  const [hover, setHover] = useState(false);
  const [panel, setPanel] = useState<"notifications" | "more" | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const wide = hover && !panel;
  const closePanel = useCallback(() => setPanel(null), []);

  useEffect(() => {
    setPanel(null);
    isSignedIn().then(setSignedIn).catch(() => setSignedIn(false));
  }, [path]);

  const open = async (e: Entry) => {
    if (e.id === "notifications" || e.id === "create") {
      if (!(await isSignedIn())) return signIn();
      if (e.id === "create") {
        setPanel(null);
        setHover(false);
        return onCreate();
      }
      return setPanel((p) => (p === "notifications" ? null : "notifications"));
    }
    setPanel(null);
    if (e.match?.test(path)) return;
    if (e.tab) return void goToTab(e.tab, { onNeedLogin: signIn });
    if (await isSignedIn()) router.push(e.path as any);
    else signIn();
  };

  const go = (itemPath: string) => {
    setPanel(null);
    router.push({ pathname: itemPath, params: { fromBurgerMenu: "true" } } as any);
  };

  return (
    <>
      {/* A click outside an open panel closes it. */}
      {panel ? <Pressable style={styles.outside} onPress={closePanel} accessibilityLabel="Close menu" /> : null}

      <View
        style={[styles.nav, { width: wide ? SIDE_NAV_WIDE : SIDE_NAV_RAIL }, wide && styles.navWide]}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        testID="web-side-menu"
      >
        <Pressable accessibilityLabel="Gully Fame home" onPress={() => open(ENTRIES[0])} style={styles.brand}>
          <Image
            source={wide ? logo : require("../../../assets/images/brand/app-icon.png")}
            resizeMode="contain"
            style={wide ? styles.logo : styles.appIcon}
          />
        </Pressable>

        <View style={styles.entries}>
          {ENTRIES.map((e) => {
            const active = e.id === "notifications" ? panel === "notifications" : !panel && !!e.match?.test(path);
            return (
              <Row key={e.id} testID={`side-menu-${e.id}`} label={e.label} icon={active ? e.activeIcon : e.icon} active={active} wide={wide}
                unread={e.id === "messages" ? unread.chats : e.id === "notifications" ? unread.alerts : 0} onPress={() => open(e)} />
            );
          })}
        </View>

        {signedIn
          ? <Row testID="side-menu-more" label="More" icon="menu" active={panel === "more"} wide={wide} onPress={() => setPanel((p) => (p === "more" ? null : "more"))} />
          : <Row testID="side-menu-signin" label="Sign in" icon="log-in-outline" wide={wide} onPress={signIn} />}
      </View>

      {panel === "notifications" ? <NotificationsDrawer left={SIDE_NAV_RAIL} onClose={closePanel} /> : null}

      {panel === "more" ? (
        <View style={styles.more} testID="web-more-menu">
          <ScrollView>
            {MENU_ITEMS.map((item) => (
              <Row key={item.id} testID={`side-menu-${item.id}`} label={item.label} icon={item.icon} danger={item.danger} wide onPress={() => go(item.path)} />
            ))}
            <View style={styles.line} />
            <Row testID="side-menu-logout" label="Log out" icon="log-out-outline" danger wide onPress={() => { setPanel(null); performLogout(); }} />
          </ScrollView>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  outside: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 24 },
  nav: { position: "absolute", top: 0, left: 0, bottom: 0, zIndex: 30, backgroundColor: colors.bar, borderRightWidth: 1, borderRightColor: colors.cardBorder, paddingHorizontal: 12, paddingVertical: 16, transitionDuration: "150ms", transitionProperty: "width" } as any,
  navWide: { boxShadow: "8px 0 32px rgba(0,0,0,0.55)" },
  brand: { height: 76, justifyContent: "center", paddingLeft: 8 },
  logo: { width: 130, height: 76 },
  appIcon: { width: 36, height: 36, borderRadius: 9 },
  entries: { flex: 1, justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 14, height: 50, borderRadius: 12, paddingLeft: 12, marginBottom: 6, overflow: "hidden" },
  rowLit: { backgroundColor: colors.accentSoft },
  iconBox: { width: 28, alignItems: "center" },
  label: { flex: 1, fontSize: 15, fontFamily: font.medium },
  labelActive: { fontFamily: font.bold },
  dot: { position: "absolute", top: -1, right: -1, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.danger },
  more: { position: "absolute", left: 12, bottom: 76, width: 266, maxHeight: "80%", zIndex: 31, padding: 8, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, boxShadow: "0 8px 32px rgba(0,0,0,0.6)" },
  line: { height: 1, backgroundColor: colors.line, marginVertical: 6 },
});
