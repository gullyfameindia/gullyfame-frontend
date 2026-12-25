'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, RefreshCw, RotateCcw, Save, Info } from 'lucide-react';
import DashboardLayout from '@/components/DashboardLayout';
import { confirmDialog, notify } from '@/components/Feedback';
import { getUserRole } from '@/lib/auth';
import { formatDate } from '@/lib/utils';
import {
  DEFAULT_SETTINGS,
  getSettings,
  saveSettings,
  validateSetting,
  type SettingField,
  type SettingValue,
  type SettingsData,
} from '@/lib/settingsApi';

/**
 * Platform settings (A.3): business rules, feature switches, maintenance and app versions.
 * The page is drawn from what GET admin/settings returns, so a new server setting shows up
 * without a panel release. Only changed fields are sent.
 */

const LONG_TEXT = /message/i;

function sameValue(a: SettingValue, b: SettingValue) {
  return a === b || (a === '' && b === null) || (a === null && b === '');
}

function display(value: SettingValue) {
  if (value === null || value === '') return 'empty';
  if (typeof value === 'boolean') return value ? 'On' : 'Off';
  const text = String(value);
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

export default function SettingsPage() {
  const role = getUserRole();
  const [data, setData] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notBuilt, setNotBuilt] = useState(false);
  const [draft, setDraft] = useState<Record<string, SettingValue>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await getSettings();
    if (res.success && res.data) {
      setData(res.data);
      setDraft({});
      setNotBuilt(false);
    } else if (res.status === 404) {
      // Server has no settings yet: show the agreed list at its defaults (preview only).
      setData(DEFAULT_SETTINGS);
      setDraft({});
      setNotBuilt(true);
    } else {
      setError(res.message || 'Could not load settings');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const fields = useMemo(() => data?.groups.flatMap((g) => g.fields) ?? [], [data]);
  const byKey = useMemo(() => new Map(fields.map((f) => [f.key, f])), [fields]);
  const changedKeys = Object.keys(draft).filter((k) => byKey.has(k) && !sameValue(draft[k], byKey.get(k)!.value));
  const errors = Object.fromEntries(
    changedKeys.map((k) => [k, validateSetting(byKey.get(k)!, draft[k])]).filter(([, e]) => e)
  ) as Record<string, string>;

  const valueOf = (f: SettingField) => (f.key in draft ? draft[f.key] : f.value);
  const set = (key: string, value: SettingValue) => setDraft((d) => ({ ...d, [key]: value }));

  const save = async () => {
    if (notBuilt || !changedKeys.length || Object.keys(errors).length) return;
    const values = Object.fromEntries(changedKeys.map((k) => [k, draft[k]]));
    const lines = changedKeys.map((k) => `• ${byKey.get(k)!.label}: ${display(byKey.get(k)!.value)} → ${display(values[k])}`);
    const turningOnMaintenance = values.maintenanceMode === true;
    const ok = await confirmDialog(
      `${turningOnMaintenance ? 'Maintenance mode blocks every user in the app until you turn it off.\n\n' : ''}Save these changes?\n\n${lines.join('\n')}`,
      { title: 'Save settings', confirmLabel: 'Save changes', danger: turningOnMaintenance }
    );
    if (!ok) return;
    setSaving(true);
    const res = await saveSettings(values);
    setSaving(false);
    if (res.success && res.data) {
      setData(res.data);
      setDraft({});
      notify.success('Settings saved. The app picks them up the next time users open it.');
    } else {
      notify.error(res.message || 'Could not save settings');
    }
  };

  const resetField = (f: SettingField) => set(f.key, null);

  if (role !== 'admin') {
    return (
      <DashboardLayout>
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">Only admins can change settings.</div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 pb-24">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
            <p className="text-sm text-gray-600">
              Rules and switches for the whole app. Changes reach users the next time they open Gully Fame.
            </p>
          </div>
          <button
            onClick={load}
            className="flex items-center gap-2 self-start rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
        </div>

        {notBuilt && !loading && (
          <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <Info className="mt-0.5 h-5 w-5 flex-shrink-0" />
            <div>
              <p className="font-medium">Preview: showing default values</p>
              <p className="mt-1">
                The server doesn&apos;t store settings yet (<code>GET/PUT admin/settings</code>, BACKEND_CHANGES.md A.3), so
                saving is off. The app already uses these defaults. Once the backend is updated, changes here reach users
                without an app update.
              </p>
            </div>
          </div>
        )}

        {error && <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-primary-600" />
          </div>
        ) : (
          data?.groups.map((group) => (
            <section key={group.id} className="rounded-xl border border-gray-200 bg-white">
              <header className="border-b border-gray-100 px-5 py-4">
                <h2 className="font-semibold text-gray-900">{group.label}</h2>
                {group.description && <p className="mt-0.5 text-sm text-gray-500">{group.description}</p>}
              </header>
              <div className="divide-y divide-gray-100">
                {group.fields.map((f) => {
                  const value = valueOf(f);
                  const changed = changedKeys.includes(f.key);
                  const id = `setting-${f.key}`;
                  return (
                    <div key={f.key} className="grid gap-3 px-5 py-4 md:grid-cols-[1fr_minmax(0,320px)] md:items-center">
                      <div>
                        <label htmlFor={id} className="text-sm font-medium text-gray-900">
                          {f.label}
                          {changed && <span className="ml-2 rounded bg-primary-100 px-1.5 py-0.5 text-xs text-primary-800">Changed</span>}
                          {!changed && !f.overridden && (
                            <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600">Default</span>
                          )}
                        </label>
                        {f.help && <p className="mt-0.5 text-sm text-gray-500">{f.help}</p>}
                        {f.status && <p className="mt-1 text-sm text-gray-800">{f.status}</p>}
                        {errors[f.key] && <p className="mt-1 text-sm text-red-700">{errors[f.key]}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        {f.type === 'bool' ? (
                          <button
                            id={id}
                            type="button"
                            role="switch"
                            aria-checked={value === true}
                            onClick={() => set(f.key, !(value === true))}
                            className={`relative h-6 w-11 rounded-full transition-colors ${value === true ? 'bg-primary-600' : 'bg-gray-300'}`}
                          >
                            <span
                              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${value === true ? 'left-[22px]' : 'left-0.5'}`}
                            />
                          </button>
                        ) : f.type === 'text' || (f.type === 'string' && LONG_TEXT.test(f.key)) ? (
                          <textarea
                            id={id}
                            rows={f.type === 'text' ? 5 : 2}
                            maxLength={f.type === 'text' ? f.max : 300}
                            value={value === null ? '' : String(value)}
                            onChange={(e) => set(f.key, e.target.value)}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                          />
                        ) : (
                          <div className="relative w-full">
                            <input
                              id={id}
                              type={f.type === 'int' ? 'number' : 'text'}
                              inputMode={f.type === 'int' ? 'numeric' : undefined}
                              min={f.min}
                              max={f.max}
                              placeholder={f.type === 'version' ? '1.2.0' : f.type === 'url' ? 'https://' : undefined}
                              value={value === null ? '' : String(value)}
                              onChange={(e) =>
                                set(
                                  f.key,
                                  f.type === 'int' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value
                                )
                              }
                              className={`w-full rounded-lg border px-3 py-2 text-sm ${errors[f.key] ? 'border-red-400' : 'border-gray-300'} ${f.unit ? 'pr-16' : ''}`}
                            />
                            {f.unit && (
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500">
                                {f.unit}
                              </span>
                            )}
                          </div>
                        )}
                        {f.overridden && (
                          <button
                            type="button"
                            onClick={() => resetField(f)}
                            title={`Back to default (${display(f.default)})`}
                            aria-label={`Reset ${f.label} to default`}
                            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}

        {!!data?.history.length && (
          <section className="rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="font-semibold text-gray-900">Recent changes</h2>
            <ul className="mt-3 space-y-2 text-sm text-gray-700">
              {data.history.map((h, i) => (
                <li key={i}>
                  <span className="text-gray-500">
                    {formatDate(h.at)} · {h.by?.name || h.by?.email || 'Admin'}:
                  </span>{' '}
                  {Object.entries(h.changes || {})
                    .map(([k, c]) => `${byKey.get(k)?.label ?? k} ${display(c.from)} → ${display(c.to)}`)
                    .join(', ')}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {changedKeys.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-app-strong bg-app-raised/95 px-4 py-3 backdrop-blur md:left-[260px]">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
            <p className="text-sm text-gray-700">
              {changedKeys.length} unsaved {changedKeys.length === 1 ? 'change' : 'changes'}
              {notBuilt && <span className="text-gray-500"> · saving needs the server update</span>}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setDraft({})}
                disabled={saving}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                Discard
              </button>
              <button
                onClick={save}
                disabled={notBuilt || saving || Object.keys(errors).length > 0}
                className="flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
