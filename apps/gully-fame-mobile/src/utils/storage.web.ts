// Web version of storage.ts: the browser has no Keychain, so tokens go in localStorage.
// Same three functions as the native file, so callers do not change.
// Note: localStorage is readable by any script on the page; keep the site free of
// third-party scripts that are not trusted.

const store = (): Storage | null => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null; // Disabled storage (e.g. some private modes).
  }
};

export const getItemAsync = async (key: string): Promise<string | null> => store()?.getItem(key) ?? null;

export const setItemAsync = async (key: string, value: string): Promise<void> => {
  store()?.setItem(key, value);
};

export const deleteItemAsync = async (key: string): Promise<void> => {
  store()?.removeItem(key);
};
