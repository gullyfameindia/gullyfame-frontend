import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, type ReactNode } from "react";
import { Platform, View } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { FontAwesome5, Ionicons, MaterialCommunityIcons, MaterialIcons } from "@expo/vector-icons";
import { BrandingProvider } from "@contexts/BrandingContext";
import ErrorBoundary from "@/components/ErrorBoundary";
import {
    useFonts,
    Rubik_400Regular,
    Rubik_500Medium,
    Rubik_700Bold,
} from "@expo-google-fonts/rubik";
import {
    PlayfairDisplay_400Regular,
    PlayfairDisplay_500Medium,
    PlayfairDisplay_600SemiBold,
    PlayfairDisplay_700Bold,
    PlayfairDisplay_800ExtraBold,
    PlayfairDisplay_900Black,
} from "@expo-google-fonts/playfair-display";
import {
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
} from "@expo-google-fonts/inter";
import { UserRoleProvider } from "@/contexts/UserRoleContext";
import { Provider as ReduxProvider } from "react-redux";
import { store } from "@/store";
import PostingBanner from "@/components/PostingBanner";
import OfflineBanner from "@/components/OfflineBanner";
import AppGate from "@/components/AppGate";
import ToastHost, { toastError } from "@/components/ui/Toast";
import AppPopupHost, { installAppPopup } from "@/components/ui/AppPopup";
import { installGlobalErrorHandlers } from "@/utils/globalErrorHandler";
import { initMonitoring, reportError } from "@/utils/monitoring";
import { config as appConfig } from "@/config/env";
import { setUnauthorizedHandler, friendlyMessage } from "@/api/client";
import { performLogout } from "@/utils/logout";
import { installWebLayout, WEB_MAX_WIDTH } from "@/utils/webLayout";

initMonitoring();
// Web only: phone-width column on desktop (no-op on Android/iOS).
installWebLayout();
installGlobalErrorHandlers();
// Every Alert.alert and error toast in the app shows the themed popup (src/components/ui/AppPopup.tsx).
installAppPopup();
// A production build with a bad API/socket URL falls back to the production backend; report it once.
if (appConfig.problems.length) reportError(new Error(`API config: ${appConfig.problems.join("; ")}`), "config");

// Any 401 / invalid token / deactivated account ends the session app-wide.
setUnauthorizedHandler((reason) => {
    toastError(friendlyMessage(reason));
    performLogout();
});

/** Web only: centres the app in a phone-width column on desktop. Phones render children as-is. */
function WebColumn({ children }: { children: ReactNode }) {
    if (Platform.OS !== "web") return <>{children}</>;
    return (
        <View style={{ flex: 1, backgroundColor: "#000000", alignItems: "center" }}>
            <View style={{ flex: 1, width: "100%", maxWidth: WEB_MAX_WIDTH, overflow: "hidden", backgroundColor: "#3C2610" }}>
                {children}
            </View>
        </View>
    );
}

export default function RootLayout() {
    const [fontsLoaded, fontError] = useFonts({
        Rubik_400Regular,
        Rubik_500Medium,
        Rubik_700Bold,
        PlayfairDisplay_400Regular,
        PlayfairDisplay_500Medium,
        PlayfairDisplay_600SemiBold,
        PlayfairDisplay_700Bold,
        PlayfairDisplay_800ExtraBold,
        PlayfairDisplay_900Black,
        Inter_400Regular,
        Inter_500Medium,
        Inter_600SemiBold,
        Inter_700Bold,
        // Icon fonts load with the text fonts, before the splash screen hides. Left to load on
        // first use, a slow or dropped load leaves icons blank (e.g. the Categories row).
        ...Ionicons.font,
        ...MaterialCommunityIcons.font,
        ...MaterialIcons.font,
        ...FontAwesome5.font,
    });

    useEffect(() => {
        SplashScreen.preventAutoHideAsync().catch(() => {});
    }, []);

    useEffect(() => {
        const prepareApp = async () => {
            if (fontsLoaded || fontError) {
                await SplashScreen.hideAsync().catch(() => {});
            }
        };

        prepareApp();
    }, [fontsLoaded, fontError]);

    return (
        <ErrorBoundary>
            <ReduxProvider store={store}>
            <SafeAreaProvider style={{ flex: 1, backgroundColor: 'transparent' }}>
                <BrandingProvider>
                    <UserRoleProvider>
                        <GestureHandlerRootView style={{ flex: 1, backgroundColor: 'transparent' }}>
                            <WebColumn>
                            <Stack
                                screenOptions={{
                                    headerShown: false,
                                    /* 🚀 CRITICAL FIX: Changed from "#3C2610" to "transparent".
                                       Global solid background on Root Stack was forcing Android's
                                       SurfaceFlinger compositor to hide the underlying camera SurfaceView. */
                                    contentStyle: { backgroundColor: "transparent" },
                                    animation: "fade",
                                }}
                            >
                                <Stack.Screen name="index" options={{ headerShown: false }} />
                                <Stack.Screen name="auth" options={{ headerShown: false, animation: "none" }} />
                                <Stack.Screen name="onboarding" options={{ headerShown: false }} />
                                <Stack.Screen 
                                    name="(main)" 
                                    options={{ 
                                        headerShown: false,
                                        contentStyle: { backgroundColor: 'transparent' },
                                        animation: 'none',
                                    }} 
                                />
                            </Stack>
                            <PostingBanner />
                            <OfflineBanner />
                            {/* Maintenance / forced update from the admin panel's Settings; covers every screen. */}
                            <AppGate />
                            <ToastHost />
                            <AppPopupHost />
                            <StatusBar style="light" />
                            </WebColumn>
                        </GestureHandlerRootView>
                    </UserRoleProvider>
                </BrandingProvider>
            </SafeAreaProvider>
            </ReduxProvider>
        </ErrorBoundary>
    );
}
