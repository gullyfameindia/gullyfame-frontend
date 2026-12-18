import { useCallback, useSyncExternalStore } from "react";
import { appText, getAppContent, subscribeAppContent, type AppTextKey } from "@/config/appContent";

/**
 * Text the admin panel can change. `t("signin.title")` returns the admin's version, or the
 * built-in one from src/content/appTextCatalog.json. Re-renders when the admin's texts arrive.
 * To make a new text editable, add it to the catalog (and the admin panel's copy) first.
 */
export function useAppText(): (key: AppTextKey) => string {
  const content = useSyncExternalStore(subscribeAppContent, getAppContent, getAppContent);
  return useCallback((key: AppTextKey) => appText(key, content), [content]);
}
