/**
 * Settings the admin panel controls (GET public/app-config, see BACKEND_CHANGES.md A.3).
 *
 * Plain TypeScript (no React, no API client) so the API client, screens and tests can all use it.
 * Rules:
 *  - Until the server answers (or when it has no app-config yet) everything stays as built:
 *    no maintenance, no forced update, every feature on.
 *  - Feature switches can only turn a feature OFF. A feature that is off in the build
 *    (src/config/features.ts) never comes on from the server.
 */

export type RemoteFeature =
  | "tippingEnabled"
  | "withdrawalsEnabled"
  | "referralsEnabled"
  | "coinPurchaseEnabled"
  | "gamificationEnabled";

export interface RemoteConfig {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  minAppVersion: string;
  latestAppVersion: string;
  updateMessage: string;
  androidStoreUrl: string;
  iosStoreUrl: string;
  features: Partial<Record<RemoteFeature, boolean>>;
}

export const DEFAULT_REMOTE_CONFIG: RemoteConfig = {
  maintenanceMode: false,
  maintenanceMessage: "",
  minAppVersion: "",
  latestAppVersion: "",
  updateMessage: "",
  androidStoreUrl: "",
  iosStoreUrl: "",
  features: {},
};

const FEATURE_KEYS: RemoteFeature[] = [
  "tippingEnabled",
  "withdrawalsEnabled",
  "referralsEnabled",
  "coinPurchaseEnabled",
  "gamificationEnabled",
];

const VERSION = /^\d+(\.\d+){0,2}$/;
const text = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const version = (v: unknown) => {
  const s = text(v, 20);
  return VERSION.test(s) ? s : "";
};
const httpsUrl = (v: unknown) => {
  const s = text(v, 500);
  return /^https:\/\/[^\s]+$/i.test(s) ? s : "";
};

/** Reads the server's answer field by field; anything missing or of the wrong type keeps its default. */
export function parseRemoteConfig(raw: unknown): RemoteConfig {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const features: RemoteConfig["features"] = {};
  for (const key of FEATURE_KEYS) {
    if (typeof r[key] === "boolean") features[key] = r[key] as boolean;
  }
  return {
    maintenanceMode: r.maintenanceMode === true,
    maintenanceMessage: text(r.maintenanceMessage),
    minAppVersion: version(r.minAppVersion),
    latestAppVersion: version(r.latestAppVersion),
    updateMessage: text(r.updateMessage),
    androidStoreUrl: httpsUrl(r.androidStoreUrl),
    iosStoreUrl: httpsUrl(r.iosStoreUrl),
    features,
  };
}

/** -1 when a < b, 0 when equal, 1 when a > b. "1.2" equals "1.2.0". */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

/** "force": this version may no longer be used. "optional": a newer one exists. */
export function updateStatus(current: string, cfg: RemoteConfig): "force" | "optional" | "none" {
  if (!VERSION.test(current)) return "none";
  if (cfg.minAppVersion && compareVersions(current, cfg.minAppVersion) < 0) return "force";
  if (cfg.latestAppVersion && compareVersions(current, cfg.latestAppVersion) < 0) return "optional";
  return "none";
}

// ---- store ----

let current: RemoteConfig = DEFAULT_REMOTE_CONFIG;
const listeners = new Set<(cfg: RemoteConfig) => void>();

export const getRemoteConfig = () => current;

export function setRemoteConfig(next: RemoteConfig) {
  current = next;
  listeners.forEach((l) => l(current));
}

/** Called when any API answers 503 with `data.maintenance` (maintenance switched on mid-session). */
export function enterMaintenance(message: string) {
  setRemoteConfig({ ...current, maintenanceMode: true, maintenanceMessage: text(message) || current.maintenanceMessage });
}

export function subscribeRemoteConfig(listener: (cfg: RemoteConfig) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** False only when the admin has switched this feature off. */
export const remoteFeatureOn = (key: RemoteFeature, cfg: RemoteConfig = current) => cfg.features[key] !== false;
