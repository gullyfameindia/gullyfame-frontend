import { StyleSheet, View } from "react-native";
import { usePresence } from "@api/services/presenceStore";

export const ONLINE_GREEN = "#22C55E";

/**
 * Green dot for the bottom-right corner of an avatar, shown only while the person is online.
 * Place it inside a `position: relative` wrapper around the avatar.
 */
export default function PresenceDot({
  userId,
  size = 14,
  ringColor = "#1A1A1A",
}: {
  userId: string | null | undefined;
  /** Dot diameter, including the ring. */
  size?: number;
  /** Matches what is behind the avatar, so the dot looks cut out of it. */
  ringColor?: string;
}) {
  const presence = usePresence(userId);
  if (!presence?.online) return null;
  return (
    <View
      accessibilityLabel="Online"
      style={[
        styles.dot,
        { width: size, height: size, borderRadius: size / 2, borderWidth: Math.max(2, Math.round(size / 6)), borderColor: ringColor },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  dot: {
    position: "absolute",
    right: 0,
    bottom: 0,
    backgroundColor: ONLINE_GREEN,
  },
});
