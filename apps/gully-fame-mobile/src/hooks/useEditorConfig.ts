import { useEffect, useSyncExternalStore } from "react";
import { getEditorConfig, subscribeEditorConfig, type EditorConfig } from "@/config/editorConfig";
import { loadCachedEditorConfig, refreshEditorConfig } from "@/api/services/editorConfigService";

/**
 * The admin-controlled editor config; re-renders when it changes.
 * Mounting reads the cached copy and refreshes from the server (at most once a minute).
 */
export function useEditorConfig(): EditorConfig {
  useEffect(() => {
    void loadCachedEditorConfig().then(() => refreshEditorConfig());
  }, []);
  return useSyncExternalStore(subscribeEditorConfig, getEditorConfig, getEditorConfig);
}
