import { useCallback, useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { getErrorMessage } from "@/api/client";

/** Lists already fetched this session, so reopening a panel shows them at once. */
const memory = new Map<string, unknown[]>();

/**
 * A server list (admin-managed content) kept on the device: the last copy shows at once,
 * then the server's answer replaces it. Offline, the cached copy stays; with no copy at all
 * the error is returned for the panel to show with a retry.
 */
export function useCachedList<T>(cacheKey: string, fetcher: () => Promise<T[]>) {
  const [items, setItems] = useState<T[]>(() => (memory.get(cacheKey) as T[]) ?? []);
  const [loading, setLoading] = useState(!memory.has(cacheKey));
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const load = useCallback(async () => {
    let haveCopy = memory.has(cacheKey);
    if (!haveCopy) {
      try {
        const raw = await AsyncStorage.getItem(cacheKey);
        if (raw) {
          const cached = JSON.parse(raw) as T[];
          if (Array.isArray(cached)) {
            memory.set(cacheKey, cached);
            setItems(cached);
            setLoading(false);
            haveCopy = true;
          }
        }
      } catch {
        // A broken cache is ignored; the fetch below replaces it.
      }
    }
    try {
      const fresh = await fetcherRef.current();
      memory.set(cacheKey, fresh);
      setItems(fresh);
      setError(null);
      AsyncStorage.setItem(cacheKey, JSON.stringify(fresh)).catch(() => undefined);
    } catch (e) {
      if (!haveCopy) setError(getErrorMessage(e, "Couldn't load. Check your connection."));
    } finally {
      setLoading(false);
    }
  }, [cacheKey]);

  useEffect(() => {
    // load() sets state only after its first await, never synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const reload = useCallback(() => {
    setError(null);
    setLoading(!memory.has(cacheKey));
    return load();
  }, [cacheKey, load]);

  return { items, loading, error, reload };
}
