import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Dimensions, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useGlobalSearchParams, usePathname } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { WEB_MAX_WIDTH } from "@/utils/webLayout";
import { colors, font } from "@/theme/tokens";
import { useSideNavWidth, useWindowWidth } from "./sideNav.web";
import { useReelFrame } from "./reelFrame";
import { useWideColumn } from "./wideColumn";
import { useUnreadCounts } from "./useUnreadCounts.web";
import SideMenu from "./SideMenu.web";
import RightColumn, { RIGHT_COLUMN_WIDTH } from "./RightColumn.web";
import ChatList, { openChatRow } from "./ChatList.web";
import FloatingMessages from "./FloatingMessages.web";
import CreateDialog from "./CreateDialog.web";
import PostFlow from "./PostFlow.web";
import { usePostWide } from "./postFrame.web";

/** Width of the conversation list on the Messages pages. */
const CHAT_LIST = 397;

/** Splash, sign-in and sign-up screens have no menu. */
const hasNoMenu = (path: string) => path === "/" || path.startsWith("/auth") || path.startsWith("/onboarding");

/**
 * Web: on computer screens a side menu, and each page laid out for the width; the phone-width
 * column alone on small windows. The screens themselves are the same ones the phone apps use.
 */
export default function WebShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const params = useGlobalSearchParams();
  const navWidth = useSideNavWidth();
  const side = hasNoMenu(path) ? 0 : navWidth;
  const windowWidth = useWindowWidth();
  const reel = useReelFrame(Dimensions.get("window").height);
  const wide = useWideColumn();
  const postWide = usePostWide();
  const unread = useUnreadCounts(path);
  const [creating, setCreating] = useState(false);

  const inbox = !!side && path === "/inbox";
  const chat = !!side && path.startsWith("/chat");
  const right = side && path === "/home" && windowWidth >= side + WEB_MAX_WIDTH + RIGHT_COLUMN_WIDTH ? RIGHT_COLUMN_WIDTH : 0;

  let column: object = { width: "100%", maxWidth: WEB_MAX_WIDTH };
  if (inbox) column = { width: Math.min(CHAT_LIST, windowWidth - side), borderRightWidth: 1, borderRightColor: colors.line };
  else if (chat) column = { flex: 1 };
  else if (side && reel && path.startsWith("/reel")) column = { width: "100%", maxWidth: reel.column };
  else if (side && (path.startsWith("/search") || path.startsWith("/profile"))) column = { width: wide };

  else if (side && postWide && path === "/upload/post") {
    column = { width: Math.min(1080, windowWidth - side - 48), height: "94%", maxHeight: 820, alignSelf: "center", borderRadius: 16, borderWidth: 1, borderColor: colors.line };
  }

  // Popups are drawn outside this tree; webLayout.web.ts reads these to keep them over the column.
  useEffect(() => {
    document.documentElement.style.setProperty("--gf-side", `${side}px`);
    document.documentElement.style.setProperty("--gf-right", `${right}px`);
  }, [side, right]);

  useEffect(() => setCreating(false), [path]);

  // The same tree at every width and page, so resizing or moving never restarts the screen.
  return (
    <View style={styles.page}>
      {side ? <View style={{ width: side }} /> : null}
      <View style={[styles.main, (inbox || chat) && styles.mainLeft]}>
        {chat && windowWidth >= side + CHAT_LIST + 360 ? (
          <View style={styles.list}>
            <Text style={styles.listTitle}>Messages</Text>
            <ChatList activeId={String(params.id || "")} onOpen={(c) => openChatRow(c, true)} />
          </View>
        ) : null}
        <View style={[{ overflow: "hidden", backgroundColor: colors.page }, column]}>{children}</View>
        {inbox && windowWidth >= side + CHAT_LIST + 320 ? (
          <View style={styles.empty} testID="web-no-chat">
            <View style={styles.circle}>
              <Ionicons name="paper-plane-outline" size={48} color={colors.text} />
            </View>
            <Text style={styles.emptyTitle}>Your messages</Text>
            <Text style={styles.emptyText}>Choose a conversation, or find someone to message.</Text>
            <Pressable style={styles.button} onPress={() => router.push("/(main)/search")} accessibilityRole="button">
              <Text style={styles.buttonText}>Find people</Text>
            </Pressable>
          </View>
        ) : null}
        {right ? <RightColumn /> : null}
      </View>
      {side ? <SideMenu path={path} unread={unread} onCreate={() => setCreating(true)} /> : null}
      {side && !/^\/(inbox|chat|camera|upload)/.test(path) ? <SignedInMessages path={path} unread={unread.chats} /> : null}
      {side && creating ? <CreateDialog onClose={() => setCreating(false)} /> : null}
      <PostFlow path={path} clips={typeof params.clips === "string" ? params.clips : ""} />
    </View>
  );
}

/** The Messages button is for signed-in people only. */
function SignedInMessages({ path, unread }: { path: string; unread: number }) {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    setSignedIn(window.localStorage.getItem("authToken") !== null);
  }, [path]);
  return signedIn ? <FloatingMessages unread={unread} /> : null;
}

const styles = StyleSheet.create({
  page: { flex: 1, flexDirection: "row", backgroundColor: "#000000" },
  main: { flex: 1, flexDirection: "row", justifyContent: "center" },
  mainLeft: { justifyContent: "flex-start" },
  list: { width: CHAT_LIST, backgroundColor: colors.page, borderRightWidth: 1, borderRightColor: colors.line },
  listTitle: { color: colors.text, fontSize: 20, fontFamily: font.bold, paddingHorizontal: 16, paddingTop: 22, paddingBottom: 6 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24, backgroundColor: colors.page },
  circle: { width: 96, height: 96, borderRadius: 48, borderWidth: 2, borderColor: colors.text, alignItems: "center", justifyContent: "center" },
  emptyTitle: { color: colors.text, fontSize: 20, fontFamily: font.bold },
  emptyText: { color: colors.textMuted, fontSize: 14, textAlign: "center", fontFamily: font.regular },
  button: { paddingHorizontal: 20, height: 34, borderRadius: 10, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  buttonText: { color: colors.page, fontSize: 14, fontFamily: font.bold },
});
