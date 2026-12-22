import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const EDGE_PADDING = 24;
const HEADER_GAP = 12;

/**
 * Auth screen layout: `header` (logo, back button) is pinned to the top and `children` (the form card)
 * is centered on the whole screen, ignoring the header. The space the status bar + header take above
 * is mirrored below the card, so its gap to the top and bottom screen edges is equal.
 *
 * That mirrored space is added only when everything still fits on screen. When the card is too tall
 * (long forms, small phones, keyboard open) it is dropped, so the card stacks under the header and
 * the screen scrolls only by what really doesn't fit, instead of by the card plus an empty gap.
 *
 * Render inside KeyboardAvoidingScreen with statusBarColor set (that spacer is the insets.top accounted for here).
 */
export default function AuthCenteredLayout({ header, children }: { header: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [headerHeight, setHeaderHeight] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [cardHeight, setCardHeight] = useState(0);

  const bottomPadding = EDGE_PADDING + insets.bottom;
  const mirror = Math.max(0, insets.top + headerHeight + HEADER_GAP - insets.bottom);
  // Height the screen needs with the mirrored space included.
  const neededWithMirror = EDGE_PADDING + headerHeight + HEADER_GAP + cardHeight + mirror + bottomPadding;
  // Until the first measurement, keep the centered look (no jump on screens that fit).
  const fits = viewportHeight === 0 || cardHeight === 0 || neededWithMirror <= viewportHeight;

  return (
    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={[styles.content, { paddingBottom: bottomPadding }]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      onLayout={(e) => setViewportHeight(e.nativeEvent.layout.height)}
    >
      <View onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>{header}</View>
      <View style={[styles.cardArea, { paddingBottom: fits ? mirror : 0 }]}>
        <View onLayout={(e) => setCardHeight(e.nativeEvent.layout.height)}>{children}</View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingTop: EDGE_PADDING },
  cardArea: { flex: 1, justifyContent: "center", paddingTop: HEADER_GAP },
});
