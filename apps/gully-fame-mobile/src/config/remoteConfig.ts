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
  /** Numbers the server applies and the app shows (admin panel > Settings). */
  rules: RemoteRules;
}

export interface RemoteRules {
  /** Coins credited per ₹1 paid. */
  coinsPerRupee: number;
  /** Smallest and largest recharge, in ₹. */
  walletMinRecharge: number;
  walletMaxRecharge: number;
  /** Fewest earned coins a user can withdraw. */
  withdrawMinCoins: number;
  /** How old an account must be to vote, tip or get a referral reward (0 = no wait). */
  minAccountAgeHours: number;
  /** Youngest age allowed to use the app; the server refuses a younger date of birth (never below 18). */
  minUserAge: number;
}

/** The server's defaults, used until it answers (and kept in step with the backend's .env defaults). */
export const DEFAULT_RULES: RemoteRules = {
  coinsPerRupee: 10,
  walletMinRecharge: 1,
  walletMaxRecharge: 100000,
  withdrawMinCoins: 1000,
  minAccountAgeHours: 72,
  minUserAge: 18,
};

export const DEFAULT_REMOTE_CONFIG: RemoteConfig = {
  maintenanceMode: false,
  maintenanceMessage: "",
  minAppVersion: "",
  latestAppVersion: "",
  updateMessage: "",
  androidStoreUrl: "",
  iosStoreUrl: "",
  features: {},
  rules: DEFAULT_RULES,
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

/** A whole number in [min, max], else the fallback. */
const whole = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : fallback;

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
    rules: parseRules(r),
  };
}

function parseRules(r: Record<string, unknown>): RemoteRules {
  const d = DEFAULT_RULES;
  const min = whole(r.walletMinRecharge, 1, 1000000, d.walletMinRecharge);
  const max = whole(r.walletMaxRecharge, 1, 1000000, d.walletMaxRecharge);
  return {
    coinsPerRupee: whole(r.coinsPerRupee, 1, 1000, d.coinsPerRupee),
    // A broken pair (min above max) keeps both defaults rather than blocking every recharge.
    walletMinRecharge: min <= max ? min : d.walletMinRecharge,
    walletMaxRecharge: min <= max ? max : d.walletMaxRecharge,
    withdrawMinCoins: whole(r.withdrawMinCoins, 1, 100000000, d.withdrawMinCoins),
    minAccountAgeHours: whole(r.minAccountAgeHours, 0, 720, d.minAccountAgeHours),
    minUserAge: whole(r.minUserAge, 18, 30, d.minUserAge),
  };
}

/** "3 days", "1 day", "12 hours": how long a new account waits, for messages. */
export function accountAgeText(hours: number): string {
  if (hours > 0 && hours % 24 === 0) {
    const days = hours / 24;
    return `${days} ${days === 1 ? "day" : "days"}`;
  }
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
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
