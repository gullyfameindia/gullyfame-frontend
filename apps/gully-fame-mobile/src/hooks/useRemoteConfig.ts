import { useSyncExternalStore } from "react";
import {
  getRemoteConfig,
  remoteFeatureOn,
  subscribeRemoteConfig,
  type RemoteConfig,
  type RemoteFeature,
} from "@/config/remoteConfig";

/** The admin-controlled app config; re-renders when it changes. */
export function useRemoteConfig(): RemoteConfig {
  return useSyncExternalStore(subscribeRemoteConfig, getRemoteConfig, getRemoteConfig);
}

/** `builtOn` is the switch in src/config/features.ts; the admin panel can only turn a feature off. */
export function useFeature(key: RemoteFeature, builtOn = true): boolean {
  const cfg = useRemoteConfig();
  return builtOn && remoteFeatureOn(key, cfg);
}
