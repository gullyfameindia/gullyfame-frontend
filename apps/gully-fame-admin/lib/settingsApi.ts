import { apiRequest, type HttpResult } from './http';

/**
 * Platform settings (admin only), BACKEND_CHANGES.md A.3:
 *   GET admin/settings                       groups of fields, with current value and default
 *   PUT admin/settings { values: { key: value | null } }   null puts a field back to its default
 * The mobile app reads the public subset from GET public/app-config (maintenance, versions,
 * feature switches), so changes here reach users the next time they open the app.
 */

/** 'text' is long text shown in a large box; its `max` is the most characters. */
export type SettingType = 'bool' | 'int' | 'string' | 'text' | 'version' | 'url';
export type SettingValue = boolean | number | string | null;

export interface SettingField {
  key: string;
  type: SettingType;
  label: string;
  help?: string;
  /** What this setting did last, for example the last clean-up. */
  status?: string;
  unit?: string;
  min?: number;
  max?: number;
  value: SettingValue;
  default: SettingValue;
  overridden: boolean;
}

export interface SettingGroup {
  id: string;
  label: string;
  description?: string;
  fields: SettingField[];
}

export interface SettingsChange {
  at: string;
  by?: { email?: string; name?: string };
  changes: Record<string, { from: SettingValue; to: SettingValue }>;
}

export interface SettingsData {
  groups: SettingGroup[];
  updatedAt?: string;
  history: SettingsChange[];
}

const TYPES = new Set<SettingType>(['bool', 'int', 'string', 'text', 'version', 'url']);

/** Reads the server's answer defensively: unknown field types are dropped, never guessed. */
export function parseSettings(raw: any): SettingsData {
  const groups: SettingGroup[] = (Array.isArray(raw?.groups) ? raw.groups : []).map((g: any) => ({
    id: String(g?.id ?? ''),
    label: String(g?.label ?? g?.id ?? ''),
    description: g?.description ? String(g.description) : undefined,
    fields: (Array.isArray(g?.fields) ? g.fields : [])
      .filter((f: any) => f && typeof f.key === 'string' && TYPES.has(f.type))
      .map((f: any) => ({
        key: f.key,
        type: f.type,
        label: String(f.label ?? f.key),
        help: f.help ? String(f.help) : undefined,
        status: f.status ? String(f.status) : undefined,
        unit: f.unit ? String(f.unit) : undefined,
        min: typeof f.min === 'number' ? f.min : undefined,
        max: typeof f.max === 'number' ? f.max : undefined,
        value: f.value ?? null,
        default: f.default ?? null,
        overridden: Boolean(f.overridden),
      })),
  }));
  return {
    groups: groups.filter((g) => g.fields.length > 0),
    updatedAt: raw?.updatedAt ? String(raw.updatedAt) : undefined,
    history: Array.isArray(raw?.history) ? raw.history.slice(0, 20) : [],
  };
}

export async function getSettings(): Promise<HttpResult<SettingsData>> {
  const res = await apiRequest<any>('GET', 'admin/settings');
  return res.success ? { ...res, data: parseSettings(res.data) } : (res as HttpResult<SettingsData>);
}

export async function saveSettings(values: Record<string, SettingValue>): Promise<HttpResult<SettingsData>> {
  const res = await apiRequest<any>('PUT', 'admin/settings', { body: { values } });
  return res.success ? { ...res, data: parseSettings(res.data) } : (res as HttpResult<SettingsData>);
}

/** Checks one value before sending; returns a message, or null when it is fine. */
export function validateSetting(field: SettingField, value: SettingValue): string | null {
  if (value === null) return null;
  switch (field.type) {
    case 'bool':
      return typeof value === 'boolean' ? null : 'Choose on or off.';
    case 'int': {
      if (typeof value !== 'number' || !Number.isInteger(value)) return 'Enter a whole number.';
      if (field.min !== undefined && value < field.min) return `Must be at least ${field.min}.`;
      if (field.max !== undefined && value > field.max) return `Must be at most ${field.max}.`;
      return null;
    }
    case 'version':
      return value === '' || /^\d+(\.\d+){0,2}$/.test(String(value)) ? null : 'Use a version like 1.2.0.';
    case 'url':
      return value === '' || /^https:\/\/\S+$/i.test(String(value)) ? null : 'Use a full https:// link.';
    case 'string':
      return String(value).length <= 300 ? null : 'Keep it under 300 characters.';
    case 'text':
      return field.max === undefined || String(value).length <= field.max ? null : `Keep it under ${field.max} characters.`;
  }
}

type DefaultField = Omit<SettingField, 'value' | 'overridden'>;
const group = (id: string, label: string, description: string, fields: DefaultField[]): SettingGroup => ({
  id,
  label,
  description,
  fields: fields.map((f) => ({ ...f, value: f.default, overridden: false })),
});

/**
 * The agreed settings list (BACKEND_CHANGES.md A.3), each at its default value.
 * Shown while the server has no admin/settings endpoint, so admins can see what will be
 * managed here. Keep it in step with A.3 and the mobile app's src/config/remoteConfig.ts.
 */
export const DEFAULT_SETTINGS: SettingsData = {
  history: [],
  groups: [
    group('status', 'App status', 'Take the app offline for everyone while you fix something.', [
      { key: 'maintenanceMode', type: 'bool', label: 'Maintenance mode', help: 'Shows a full-screen notice in the app and blocks every screen.', default: false },
      { key: 'maintenanceMessage', type: 'string', label: 'Maintenance message', help: 'What users see. Leave empty for the standard message.', default: '' },
    ]),
    group('versions', 'App versions', 'Ask users to update, or require it.', [
      { key: 'minAppVersion', type: 'version', label: 'Minimum app version', help: 'Older apps must update before they can be used. Leave empty for no minimum.', default: '' },
      { key: 'latestAppVersion', type: 'version', label: 'Latest app version', help: 'Older apps get a one-time, skippable update prompt.', default: '' },
      { key: 'updateMessage', type: 'string', label: 'Update message', help: 'Shown on the update prompt and the forced-update screen.', default: '' },
      { key: 'androidStoreUrl', type: 'url', label: 'Play Store link', default: 'https://play.google.com/store/apps/details?id=com.gullyfame.mobile' },
      { key: 'iosStoreUrl', type: 'url', label: 'App Store link', help: 'Leave empty until the iOS app is live.', default: '' },
    ]),
    group('features', 'Features', 'Switch a feature off for everyone without an app update. A feature that is off in the app build stays off.', [
      { key: 'coinPurchaseEnabled', type: 'bool', label: 'Buying coins', default: false },
      { key: 'tippingEnabled', type: 'bool', label: 'Tipping', help: 'Sending coins to creators from reels and profiles.', default: true },
      { key: 'withdrawalsEnabled', type: 'bool', label: 'Withdrawals', help: 'When off, users see that withdrawals are paused.', default: true },
      { key: 'referralsEnabled', type: 'bool', label: 'Referrals', default: true },
      { key: 'gamificationEnabled', type: 'bool', label: 'Badges and streaks', default: false },
    ]),
    group('coins', 'Coins and recharge', 'Prices and limits for coins.', [
      { key: 'coinsPerRupee', type: 'int', label: 'Coins per rupee', unit: 'coins', min: 1, max: 1000, default: 10 },
      { key: 'walletMinRecharge', type: 'int', label: 'Smallest recharge', unit: '₹', min: 1, max: 100000, default: 1 },
      { key: 'walletMaxRecharge', type: 'int', label: 'Largest recharge', unit: '₹', min: 1, max: 1000000, default: 100000 },
      { key: 'tipDailyLimit', type: 'int', label: 'Tips per user per day', unit: 'tips', min: 0, max: 10000, default: 100 },
    ]),
    group('withdrawals', 'Withdrawals', 'Rules for turning coins into money.', [
      { key: 'withdrawCoinValuePaise', type: 'int', label: 'Value of one coin', unit: 'paise', min: 1, max: 10000, default: 10 },
      { key: 'withdrawMinCoins', type: 'int', label: 'Smallest withdrawal', unit: 'coins', min: 1, max: 10000000, default: 1000 },
      { key: 'withdrawMonthlyMaxCoins', type: 'int', label: 'Most per month', unit: 'coins', min: 1, max: 100000000, default: 100000 },
      { key: 'withdrawMinAccountDays', type: 'int', label: 'Account age needed', unit: 'days', min: 0, max: 365, default: 7 },
      { key: 'withdrawTdsPercent', type: 'int', label: 'Tax to deduct (TDS)', help: 'Taken off the money before it is paid. 0 = no tax. Ask your accountant for the rate, and turn it on only when the app version that shows the tax is out.', unit: '%', min: 0, max: 40, default: 0 },
      { key: 'withdrawTdsAboveRupees', type: 'int', label: 'Deduct tax only above', help: 'Withdrawals of this amount or less are paid in full. 0 = every withdrawal.', unit: '₹', min: 0, max: 1000000, default: 0 },
    ]),
    group('referrals', 'Referrals', 'Rewards for inviting friends.', [
      { key: 'referralReferrerCoins', type: 'int', label: 'Reward for the inviter', unit: 'coins', min: 0, max: 10000, default: 30 },
      { key: 'referralNewUserCoins', type: 'int', label: 'Reward for the new user', unit: 'coins', min: 0, max: 10000, default: 20 },
      { key: 'referralMonthlyLimit', type: 'int', label: 'Rewarded invites per month', unit: 'invites', min: 0, max: 1000, default: 5 },
      { key: 'referralApplyDays', type: 'int', label: 'Time to enter a code', help: 'Days after sign-up a new user can still enter a referral code.', unit: 'days', min: 0, max: 90, default: 7 },
    ]),
    group('safety', 'Safety', 'Limits that slow down fake accounts, and automatic checks of what people post.', [
      { key: 'minUserAge', type: 'int', label: 'Minimum user age', help: 'People younger than this cannot finish sign-up. Cannot be set below 18.', unit: 'years', min: 18, max: 30, default: 18 },
      { key: 'minAccountAgeHours', type: 'int', label: 'Account age to vote or tip', unit: 'hours', min: 0, max: 720, default: 72 },
      { key: 'blockedWords', type: 'text', label: 'Blocked words', help: 'Your own list, separated by commas. Captions, comments and names with these words are refused. Strong abuse and sexual words in English and Hindi are always blocked.', max: 2000, default: '' },
      { key: 'videoCheckEnabled', type: 'bool', label: 'Check videos automatically', help: 'Before a video is posted, Amazon Rekognition looks at its cover and 3 pictures from it for nudity, sexual content, gore and self-harm. A video that fails is hidden, and its creator can appeal. Costs about $0.004 per video and needs the AWS permission rekognition:DetectModerationLabels.', default: false },
    ]),
    group('storage', 'Storage', 'The files people upload.', [
      { key: 'deleteUnusedFiles', type: 'bool', label: 'Delete unused files every day', help: 'Old profile photos, replaced draft videos and uploads that were never posted. After 7 days they move to a private bin, and 30 days later they are deleted for good. If something still needs a file, it comes back by itself. Needs the AWS permission s3:ListBucket.', default: false },
    ]),
  ],
};
