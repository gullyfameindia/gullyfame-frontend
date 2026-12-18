'use client';

import { useEffect, useMemo, useState } from 'react';
import { Type, Save, RotateCcw, Search, Smartphone } from 'lucide-react';
import { notify, confirmDialog } from '@/components/Feedback';
import { APP_ICONS, TEXT_SECTIONS, getAppContent, saveAppContent, type CatalogItem } from '@/lib/appContentApi';

/**
 * App Text & Icon: change the app's headings, descriptions and buttons, and pick its home-screen
 * icon. A field left empty shows the app's built-in text (shown greyed as the placeholder).
 */
export default function AppTextSettings() {
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [appIcon, setAppIcon] = useState('default');
  const [savedIcon, setSavedIcon] = useState('default');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const res = await getAppContent();
      if (res.success) {
        const t = res.data?.texts || {};
        setTexts(t);
        setSaved(t);
        setAppIcon(res.data?.appIcon || 'default');
        setSavedIcon(res.data?.appIcon || 'default');
        setUpdatedAt(res.data?.updatedAt || null);
      } else {
        notify.error(res.message || 'Could not load app text');
      }
      setLoading(false);
    })();
  }, []);

  const dirty = useMemo(() => {
    if (appIcon !== savedIcon) return true;
    const keys = Object.keys(texts).concat(Object.keys(saved));
    for (const k of keys) if ((texts[k] || '').trim() !== (saved[k] || '').trim()) return true;
    return false;
  }, [texts, saved, appIcon, savedIcon]);

  const changedCount = Object.values(texts).filter((v) => v.trim()).length;

  const q = query.trim().toLowerCase();
  const matches = (item: CatalogItem) =>
    !q ||
    item.label.toLowerCase().includes(q) ||
    item.default.toLowerCase().includes(q) ||
    (texts[item.key] || '').toLowerCase().includes(q) ||
    item.key.toLowerCase().includes(q);

  const save = async () => {
    setSaving(true);
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(texts)) if (v.trim()) clean[k] = v.trim();
    const res = await saveAppContent({ texts: clean, appIcon });
    setSaving(false);
    if (!res.success || !res.data) {
      notify.error(res.message || 'Could not save');
      return;
    }
    setTexts(res.data.texts || {});
    setSaved(res.data.texts || {});
    setSavedIcon(res.data.appIcon || 'default');
    setAppIcon(res.data.appIcon || 'default');
    setUpdatedAt(res.data.updatedAt || null);
    notify.success('Saved. Users see it the next time they open the app.');
  };

  const resetAll = async () => {
    const ok = await confirmDialog('Reset every text to the app\'s built-in text? Save to apply.', { confirmLabel: 'Reset' });
    if (ok) setTexts({});
  };

  if (loading) {
    return <div className="p-6 text-sm text-gray-500">Loading…</div>;
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center space-x-2">
          <Type className="h-5 w-5 text-primary-600" />
          <h2 className="text-lg font-semibold text-gray-900">App Text &amp; Icon</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetAll}
            disabled={changedCount === 0}
            className="flex items-center gap-1 px-3 py-2 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" /> Reset all
          </button>
          <button
            type="button"
            onClick={save}
            disabled={!dirty || saving}
            className="flex items-center gap-1 px-4 py-2 text-sm rounded-lg bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-40"
          >
            <Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>

      <p className="text-sm text-gray-500">
        Leave a field empty to use the app&apos;s built-in text (shown in grey). Changes reach users the next time they
        open the app; no app update is needed. {changedCount} text{changedCount === 1 ? '' : 's'} changed
        {updatedAt ? ` · last saved ${new Date(updatedAt).toLocaleString()}` : ''}.
      </p>

      {/* App icon */}
      <section className="rounded-xl border border-gray-200 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-primary-600" />
          <h3 className="font-semibold text-gray-800">App icon</h3>
        </div>
        <p className="text-xs text-gray-500">
          Only icons built into the app can be picked. A new design must be added to the app and released in an app
          update before it shows here. On iPhone, the system shows a short &quot;icon changed&quot; notice when it switches.
        </p>
        <select
          value={appIcon}
          onChange={(e) => setAppIcon(e.target.value)}
          className="w-full sm:w-80 rounded-lg border border-gray-300 px-3 py-2 text-sm"
        >
          {APP_ICONS.map((i) => (
            <option key={i.name} value={i.name}>
              {i.label}
            </option>
          ))}
          {!APP_ICONS.some((i) => i.name === appIcon) && <option value={appIcon}>{appIcon} (not in this panel)</option>}
        </select>
      </section>

      {/* Texts */}
      <div className="relative">
        <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search texts…"
          className="w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm"
        />
      </div>

      {TEXT_SECTIONS.map((section) => {
        const items = section.items.filter(matches);
        if (!items.length) return null;
        return (
          <section key={section.id} className="rounded-xl border border-gray-200 p-4 space-y-4">
            <h3 className="font-semibold text-gray-800">{section.title}</h3>
            {items.map((item) => {
              const value = texts[item.key] || '';
              const changed = value.trim() !== '';
              const common = {
                id: item.key,
                value,
                placeholder: item.default,
                maxLength: 2000,
                onChange: (e: { target: { value: string } }) => setTexts((prev) => ({ ...prev, [item.key]: e.target.value })),
                className: `w-full rounded-lg border px-3 py-2 text-sm placeholder:text-gray-400 ${
                  changed ? 'border-primary-400 bg-primary-50/30' : 'border-gray-300'
                }`,
              };
              return (
                <div key={item.key} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor={item.key} className="text-sm font-medium text-gray-700">
                      {item.label}
                    </label>
                    {changed && (
                      <button
                        type="button"
                        onClick={() => setTexts((prev) => ({ ...prev, [item.key]: '' }))}
                        className="text-xs text-gray-500 hover:text-gray-800"
                      >
                        Use built-in text
                      </button>
                    )}
                  </div>
                  {item.multiline ? <textarea rows={2} {...common} /> : <input type="text" {...common} />}
                  {item.help && <p className="text-xs text-gray-500">{item.help}</p>}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
