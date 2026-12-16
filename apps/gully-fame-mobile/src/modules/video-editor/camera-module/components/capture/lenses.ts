import { useCallback, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { LENSES_CACHE_KEY, fetchLenses, type LensRect, type LibraryLens } from "@/api/services/lensService";
import { isToolEnabled } from "@/config/editorConfig";
import { useCachedList } from "@/hooks/useCachedList";
import { useEditorConfig } from "@/hooks/useEditorConfig";

export type { LensRect };

/** A lens from the admin panel (App Content > Lenses), plus whether this user saved it. */
export interface Lens extends LibraryLens {
  isSaved: boolean;
}

export const FULL_FRAME: LensRect = { x: 0, y: 0, width: 1, height: 1 };

/** Saved on this phone (favourites float to the "Saved" filter). */
const SAVED_LENSES_KEY = "camera.savedLensIds";

/**
 * The camera's lenses. Empty when the admin switched the Lenses tool off
 * (App Content > Video Editor) or hasn't added any.
 */
export function useLenses() {
  const cfg = useEditorConfig();
  const enabled = isToolEnabled(cfg, "lenses");
  const { items, loading, error, reload } = useCachedList<LibraryLens>(LENSES_CACHE_KEY, fetchLenses);
  const [saved, setSaved] = useState<string[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(SAVED_LENSES_KEY)
      .then((raw) => {
        const ids = JSON.parse(raw ?? "[]");
        if (Array.isArray(ids)) setSaved(ids.filter((id): id is string => typeof id === "string"));
      })
      .catch(() => undefined);
  }, []);

  const lenses = useMemo<Lens[]>(
    () => (enabled ? items.map((lens) => ({ ...lens, isSaved: saved.includes(lens.id) })) : []),
    [enabled, items, saved]
  );

  const toggleSaved = useCallback((id: string) => {
    setSaved((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      AsyncStorage.setItem(SAVED_LENSES_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);

  return { lenses, loading: enabled && loading && items.length === 0, error, reload, enabled, toggleSaved };
}
