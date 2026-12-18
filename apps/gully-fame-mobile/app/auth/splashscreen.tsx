import { useEffect,  useState } from "react";
import { View, StyleSheet, Animated } from "react-native";
import { router, useNavigation } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { wp, hp } from "@/utils/responsive";
import { getAuthToken } from "@/api/client";
import { useBrandLogo } from "@/contexts/BrandingContext";

// Shows the logo set in the admin panel (App Content -> App Logo), or the built-in
// assets/images/brand/logo.png when none is set. The very first native splash, before this
// screen, comes from app.json (expo-splash-screen) and can only change with a new build.
const DEFAULT_BACKGROUND = "#3C2610";

const MAX_NAV_ATTEMPTS = 5;
const NAV_RETRY_MS = 1000;

export default function SplashScreen() {
  const navigation = useNavigation();
  const brandLogo = useBrandLogo();
  const [fadeAnim] = useState(() => new Animated.Value(0));
  const [scaleAnim] = useState(() => new Animated.Value(0.9));
  const [hasStartedAnimation, setHasStartedAnimation] = useState(false);

  useEffect(() => {
    if (!hasStartedAnimation) {
      setHasStartedAnimation(true);
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [hasStartedAnimation, fadeAnim, scaleAnim]);

  useEffect(() => {
    let isMounted = true;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const pickDestination = async () => {
      try {
        // The SecureStore token is the only source of truth for "signed in".
        const token = await getAuthToken();
        if (token) return "/(main)/home" as const;
        const hasSeenOnboarding = await AsyncStorage.getItem("hasSeenOnboarding");
        return hasSeenOnboarding === "true" ? ("/auth/signin" as const) : ("/auth/onboarding1" as const);
      } catch {
        return "/auth/onboarding1" as const;
      }
    };

    // If Android recreates the activity during launch, the app briefly has two
    // React roots and router.replace can land on the one being torn down,
    // leaving this screen stuck. While this screen is still mounted and
    // focused, the navigation didn't take, so try again.
    const go = (href: Awaited<ReturnType<typeof pickDestination>>, attempt: number) => {
      if (!isMounted) return;
      router.replace(href);
      if (attempt < MAX_NAV_ATTEMPTS) {
        retryTimer = setTimeout(() => {
          if (isMounted && navigation.isFocused()) go(href, attempt + 1);
        }, NAV_RETRY_MS);
      }
    };

    const navigationTimer = setTimeout(async () => {
      const href = await pickDestination();
      go(href, 1);
    }, 1500);

    return () => {
      isMounted = false;
      clearTimeout(navigationTimer);
      clearTimeout(retryTimer);
    };
  }, [navigation]);

  return (
    <View style={[styles.container, { backgroundColor: DEFAULT_BACKGROUND }]}>
      <Animated.Image
        source={brandLogo}
        style={[
          styles.logo,
          {
            opacity: fadeAnim,
            transform: [{ scale: scaleAnim }],
          },
        ]}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#3C2610",
  },
  logo: {
    width: wp(70),
    height: hp(40),
    maxWidth: 300,
    maxHeight: 300,
  },
});