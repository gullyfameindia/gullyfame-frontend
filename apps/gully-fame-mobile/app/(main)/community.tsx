import { router } from "expo-router";
import { Platform, StatusBar, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import EmptyState from "@/components/ui/EmptyState";
import ScreenHeader from "@/components/ui/ScreenHeader";
import { colors } from "@/theme/tokens";

/**
 * Opened from the profile menu. The API has no communities endpoints yet, so nothing here can load
 * or publish: show one clear note instead of an empty list and a composer that does nothing.
 */
export default function CommunityScreen() {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.container, { paddingTop: Platform.OS === "android" ? insets.top : 0 }]}>
      <StatusBar barStyle="light-content" backgroundColor={colors.page} />
      <ScreenHeader title="Community" />
      <EmptyState
        testID="community-coming-soon"
        icon="people-outline"
        title="Communities are coming soon"
        text="Groups for each talent and city are on the way. For now, post reels and enter competitions."
        actionLabel="Browse competitions"
        onAction={() => router.push("/(main)/competitions/live" as any)}
        actionTestID="community-browse-competitions"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.page },
});
