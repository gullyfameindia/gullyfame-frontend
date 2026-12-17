import { useEffect, useState } from 'react';
import { safeIdParam } from "@/utils/routeParams";
import { Stack, router } from 'expo-router';
import { setupNotificationListeners } from '@/api/services/notificationIntegrationService';
import { askForNotificationsOnce, registerPushTokenWithBackend, NOTIFICATION_PROMPT } from '@/utils/pushToken';
import ConfirmPopup from '@/components/ui/ConfirmPopup';
import { socketChatService } from '@/api/services/socketChatService';
import { getAuthToken } from "@/api/client";
import { openCompetition } from "@/utils/openCompetition";
import { openRemovedReels, removedReelOf } from "@/utils/openRemovedReels";
import ReportHost from "@/components/ReportHost/ReportHost";

// Push payloads from the backend carry ids (competitionId, reelId, fromUserId), not a type.
const openFromPush = (data: Record<string, any> | undefined) => {
  if (!data) return;
  // Reel removed by an admin, or its appeal refused: the reel can't be played, so open the appeal screen.
  const removedReelId = removedReelOf(data.type, data);
  if (removedReelId !== null) return openRemovedReels(removedReelId);
  const competitionId = safeIdParam(data.competitionId);
  const reelId = safeIdParam(data.reelId);
  if (competitionId) openCompetition(competitionId);
  else if (reelId) router.push({ pathname: "/(main)/reel", params: { startReelId: reelId } } as any);
  else router.push("/(main)/settings/notifications" as any);
};

export default function MainLayout() {
  const [isReady, setIsReady] = useState(false);
  const [showNotifPrompt, setShowNotifPrompt] = useState(false);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    (async () => {
      try {
        if (await getAuthToken()) {
          // Explain first, then ask (once) for notification permission, now that the user is signed in.
          setTimeout(async () => {
            if (await askForNotificationsOnce()) setShowNotifPrompt(true);
          }, 1500);
          socketChatService.connect();
          unsubscribe = setupNotificationListeners(undefined, (content) => openFromPush(content.data as any));
        }
      } finally {
        setIsReady(true);
      }
    })();
    return () => unsubscribe?.();
  }, []);

  if (!isReady) return null;

  return (
    <>
    <ReportHost />
    <ConfirmPopup
      visible={showNotifPrompt}
      icon="notifications-outline"
      title={NOTIFICATION_PROMPT.title}
      message={NOTIFICATION_PROMPT.message}
      confirmText={NOTIFICATION_PROMPT.confirmText}
      cancelText={NOTIFICATION_PROMPT.cancelText}
      onConfirm={() => {
        setShowNotifPrompt(false);
        registerPushTokenWithBackend({ prompt: true });
      }}
      onCancel={() => setShowNotifPrompt(false)}
    />
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#3C2610' },
      }}
    >
      {/* Bottom-nav destinations: switch with no animation so tabs cut instantly, no fade/slide flash */}
      <Stack.Screen name="home" options={{ headerShown: false, animation: 'none' }} />
      <Stack.Screen name="reel" options={{ headerShown: false, animation: 'none' }} />
      <Stack.Screen name="profile" options={{ headerShown: false }} />
      <Stack.Screen name="search" options={{ headerShown: false, animation: 'none' }} />
      <Stack.Screen name="inbox" options={{ headerShown: false }} />

      {/* Camera screen: transparent background with disabled animation */}
      <Stack.Screen
        name="camera"
        options={{
          headerShown: false,
          contentStyle: { backgroundColor: 'transparent' },
          animation: 'none',
        }}
      />
    </Stack>
    </>
  );
}

// Contains a crash to this section instead of taking down the whole app.
export { RouteErrorBoundary as ErrorBoundary } from "@/components/RouteErrorBoundary";
