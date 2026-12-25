import { useEffect, useState } from "react";
import { getUnreadChatSummary } from "@/api/services/chatService";
import { getUnreadNotificationCount } from "@/api/services/notificationIntegrationService";
import { socketChatService } from "@/api/services/socketChatService";
import { getAuthToken } from "@/api/client";

/** Unread chats and notifications for the side menu's dots. Refreshed on each screen change, on a new message and every 30 s. */
export function useUnreadCounts(path: string) {
  const [chats, setChats] = useState(0);
  const [alerts, setAlerts] = useState(0);

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      try {
        if (!(await getAuthToken())) {
          if (alive) {
            setChats(0);
            setAlerts(0);
          }
          return;
        }
        const [summary, result] = await Promise.all([getUnreadChatSummary(), getUnreadNotificationCount()]);
        if (!alive) return;
        setChats(summary.chats);
        if (result.success && result.data) setAlerts(result.data.count);
      } catch {
        // Offline: keep what is shown.
      }
    };
    refresh();
    const every = setInterval(refresh, 30000);
    const off = socketChatService.onMessage(() => setTimeout(refresh, 600));
    return () => {
      alive = false;
      clearInterval(every);
      off();
    };
  }, [path]);

  return { chats, alerts };
}
