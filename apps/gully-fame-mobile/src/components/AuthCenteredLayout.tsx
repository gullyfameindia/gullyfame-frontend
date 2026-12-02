import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const EDGE_PADDING = 24;
const HEADER_GAP = 12;

/**
 * Auth screen layout: `header` (logo, back button) is pinned to the top and `children` (the form card)
 * is centered on the whole screen, ignoring the header. The space the status bar + header take above
 * is mirrored below the card, so its gap to the top and bottom screen edges is equal. When the card
 * doesn't fit (small phones, keyboard open) it simply stacks under the header and the screen scrolls.
 *
 * Render inside KeyboardAvoidingScreen with statusBarColor set (that spacer is the insets.top accounted for here).
 */
export default function AuthCenteredLayout({ header, children }: { header: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [headerHeight, setHeaderHeight] = useState(0);

  return (
    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={[styles.content, { paddingBottom: EDGE_PADDING + insets.bottom }]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>{header}</View>
      <View
        style={[
          styles.cardArea,
          { paddingBottom: Math.max(0, insets.top + headerHeight + HEADER_GAP - insets.bottom) },
        ]}
      >
        {children}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingTop: EDGE_PADDING },
  cardArea: { flex: 1, justifyContent: "center", paddingTop: HEADER_GAP },
});
