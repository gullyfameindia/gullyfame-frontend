// Secure key-value storage for tokens (Android and iOS).
// Wraps expo-secure-store (Keychain / Keystore). The web build uses storage.web.ts instead,
// because expo-secure-store has no web support.
import * as SecureStore from "expo-secure-store";

export const getItemAsync = (key: string): Promise<string | null> => SecureStore.getItemAsync(key);

export const setItemAsync = (key: string, value: string): Promise<void> =>
  SecureStore.setItemAsync(key, value);

export const deleteItemAsync = (key: string): Promise<void> => SecureStore.deleteItemAsync(key);
