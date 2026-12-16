'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { confirmDialog, notify } from '@/components/Feedback';
import { deleteFilter, listFilters, saveFilter, setFilterActive, type AdminFilter, type FilterInput } from '@/lib/editorApi';
import { RECIPE_FIELDS, readRecipe, recipeCss, type FilterRecipe, type RecipeKey } from '@/lib/editorContent';
import starter from '@/lib/editorStarter.json';
import { Banner, SAMPLE_FRAME, Section, Slider, buttonCls, ghostCls, inputCls } from './editor/ui';

interface Draft {
  id?: string;
  name: string;
  category: string;
  sortOrder: number;
  isActive: boolean;
  values: Record<RecipeKey, number>;
  tintOn: boolean;
  tintColor: string;
  tintAlpha: number;
  thumbnail: File | null;
  thumbnailUrl: string;
}

const neutral = () => Object.fromEntries(RECIPE_FIELDS.map((f) => [f.key, f.neutral])) as Record<RecipeKey, number>;

const emptyDraft = (sortOrder: number): Draft => ({
  name: '',
  category: '',
  sortOrder,
  isActive: true,
  values: neutral(),
  tintOn: false,
  tintColor: '#FF8C28',
  tintAlpha: 0.1,
  thumbnail: null,
  thumbnailUrl: '',
});

const draftOf = (f: AdminFilter): Draft => ({
  id: f.id,
  name: f.name,
  category: f.category,
  sortOrder: f.sortOrder,
  isActive: f.isActive,
  values: { ...neutral(), ...Object.fromEntries(RECIPE_FIELDS.map((x) => [x.key, f.recipe?.[x.key] ?? x.neutral])) },
  tintOn: !!f.recipe?.tint,
  tintColor: f.recipe?.tint?.color ?? '#FF8C28',
  tintAlpha: f.recipe?.tint?.alpha ?? 0.1,
  thumbnail: null,
  thumbnailUrl: f.thumbnail,
});

const recipeOf = (d: Draft): FilterRecipe | null =>
  readRecipe({ ...d.values, tint: d.tintOn ? { color: d.tintColor, alpha: d.tintAlpha } : undefined });

/** The sample frame with the recipe applied, as the app's preview does (CSS filter + tint layer). */
function FilterSwatch({ recipe, image, className = 'h-40 w-24' }: { recipe: FilterRecipe | null; image?: string; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-md ${className}`}>
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ background: image ? `center / cover no-repeat url("${image}")` : SAMPLE_FRAME, filter: recipeCss(recipe) }}
      />
      {recipe?.tint && <div className="absolute inset-0" style={{ background: recipe.tint.color, opacity: recipe.tint.alpha }} />}
    </div>
  );
}

/**
 * App Content > Filters: colour filters for the camera (Effects) and the editor. Each filter is
 * a recipe of colour adjustments, so the app previews it live and the export matches exactly.
 */
export default function FiltersManager() {
  const [items, setItems] = useState<AdminFilter[]>([]);
  const [adminList, setAdminList] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsBackend, setNeedsBackend] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sampleUrl, setSampleUrl] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const r = await listFilters();
    setLoading(false);
    if (!r.success || !r.data) return setError(r.message || 'Could not load filters.');
    setItems(r.data.items);
    setAdminList(r.data.adminList);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Object URLs for local images are released when replaced.
  useEffect(() => () => void (sampleUrl && URL.revokeObjectURL(sampleUrl)), [sampleUrl]);
  const thumbPreview = useMemo(() => (draft?.thumbnail ? URL.createObjectURL(draft.thumbnail) : ''), [draft?.thumbnail]);
  useEffect(() => () => void (thumbPreview && URL.revokeObjectURL(thumbPreview)), [thumbPreview]);

  const categories = useMemo(() => Array.from(new Set(items.map((f) => f.category).filter(Boolean))).sort(), [items]);
  const nextOrder = (items.reduce((m, f) => Math.max(m, f.sortOrder), 0) || 0) + 10;
  const recipe = draft ? recipeOf(draft) : null;

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return notify.error('Give the filter a name.');
    if (!recipe) return notify.error('Move at least one slider: this filter would not change the picture.');
    const input: FilterInput = { name: draft.name, category: draft.category, sortOrder: draft.sortOrder, isActive: draft.isActive, recipe };
    setSaving(true);
    const r = await saveFilter(input, draft.thumbnail, draft.id);
    setSaving(false);
    if (!r.success) {
      if (r.needsBackend) setNeedsBackend(true);
      return notify.error(r.message || 'Save failed.');
    }
    notify.success(draft.id ? 'Filter updated.' : 'Filter added.');
    setDraft(null);
    void load();
  };

  const toggle = async (f: AdminFilter) => {
    setBusyId(f.id);
    const r = await setFilterActive(f.id, !f.isActive);
    setBusyId(null);
    if (!r.success) return notify.error(r.message || 'Update failed.');
    void load();
  };

  const remove = async (f: AdminFilter) => {
    if (!(await confirmDialog(`Delete the filter "${f.name}"? It disappears from the app; posts already made keep their look.`))) return;
    setBusyId(f.id);
    const r = await deleteFilter(f.id);
    setBusyId(null);
    if (!r.success) return notify.error(r.message || 'Delete failed.');
    void load();
  };

  const addStarters = async () => {
    const existing = new Set(items.map((f) => f.name.toLowerCase()));
    const todo = starter.filters.filter((f) => !existing.has(f.name.toLowerCase()));
    if (!todo.length) return notify.success('The starter filters are already there.');
    if (!(await confirmDialog(`Add ${todo.length} starter filters (${todo.map((f) => f.name).join(', ')})?`))) return;
    setSaving(true);
    for (const f of todo) {
      const r = await saveFilter({ name: f.name, category: f.category, sortOrder: f.sortOrder, isActive: true, recipe: readRecipe(f.recipe)! }, null);
      if (!r.success) {
        setSaving(false);
        if (r.needsBackend) setNeedsBackend(true);
        void load();
        return notify.error(r.message || `Could not add ${f.name}.`);
      }
    }
    setSaving(false);
    notify.success('Starter filters added.');
    void load();
  };

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Filters</h2>
          <p className="text-xs text-gray-500 mt-1">Colour filters in the camera&apos;s Effects and the editor&apos;s Filters tool. The app previews them live and exports exactly what it shows.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={ghostCls} onClick={addStarters} disabled={saving || loading}>
            Add starter filters
          </button>
          <button type="button" className={buttonCls} onClick={() => setDraft(emptyDraft(nextOrder))} disabled={!!draft}>
            New filter
          </button>
        </div>
      </div>

      {needsBackend && (
        <Banner kind="warn">
          The server can&apos;t store filter recipes yet (it still expects an uploaded asset file and drops the recipe, category and order). See
          root-files/BACKEND_EDITOR_CONTENT.md, part 2.
        </Banner>
      )}
      {!adminList && (
        <Banner kind="info">Hidden filters aren&apos;t listed: the server has no admin filter list yet, so only filters the app can see are shown.</Banner>
      )}
      {error && (
        <Banner kind="error">
          {error}{' '}
          <button type="button" className="underline" onClick={load}>
            Retry
          </button>
        </Banner>
      )}

      {draft && (
        <Section title={draft.id ? `Edit "${draft.name || 'filter'}"` : 'New filter'} hint="Drag the sliders; the preview shows the result at full strength. Creators can lower the strength in the app.">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[auto_1fr]">
            <div className="space-y-2">
              <div className="flex gap-3">
                <div className="text-center">
                  <FilterSwatch recipe={null} image={sampleUrl} />
                  <span className="text-[11px] text-gray-500">Original</span>
                </div>
                <div className="text-center">
                  <FilterSwatch recipe={recipe} image={sampleUrl} />
                  <span className="text-[11px] text-gray-500">Filtered</span>
                </div>
              </div>
              <label className="block text-[11px] text-gray-500">
                Try it on your own photo
                <input
                  type="file"
                  accept="image/*"
                  className="mt-1 block w-48 text-[11px]"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    setSampleUrl(f ? URL.createObjectURL(f) : '');
                  }}
                />
              </label>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <input className={inputCls} placeholder="Filter name (shown in the app)" maxLength={30} value={draft.name} onChange={(e) => set({ name: e.target.value })} />
              <div className="flex gap-2">
                <input className={inputCls} list="filter-categories" placeholder="Category (optional, e.g. classic)" maxLength={30} value={draft.category} onChange={(e) => set({ category: e.target.value })} />
                <datalist id="filter-categories">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
                <input className={`${inputCls} w-24`} type="number" title="Order (lower shows first)" value={draft.sortOrder} onChange={(e) => set({ sortOrder: Number(e.target.value) || 0 })} />
              </div>
              {RECIPE_FIELDS.map((f) => (
                <Slider
                  key={f.key}
                  label={f.label}
                  value={draft.values[f.key]}
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  format={(v) => (v === f.neutral ? 'off' : v.toFixed(2))}
                  onChange={(v) => set({ values: { ...draft.values, [f.key]: v } })}
                />
              ))}
              <div className="flex items-end gap-2">
                <label className="flex items-center gap-1 pb-1 text-xs text-gray-600">
                  <input type="checkbox" className="accent-primary-600" checked={draft.tintOn} onChange={(e) => set({ tintOn: e.target.checked })} />
                  Tint
                </label>
                {draft.tintOn && (
                  <>
                    <input type="color" value={draft.tintColor} onChange={(e) => set({ tintColor: e.target.value.toUpperCase() })} className="h-8 w-10 rounded border border-gray-300" />
                    <div className="flex-1">
                      <Slider label="Tint strength" value={draft.tintAlpha} min={0.01} max={0.6} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set({ tintAlpha: v })} />
                    </div>
                  </>
                )}
              </div>
              <label className="block text-xs text-gray-600">
                Thumbnail (optional; the app shows a live preview when there is none)
                <input type="file" accept="image/*" className="mt-1 block w-full text-xs" onChange={(e) => set({ thumbnail: e.target.files?.[0] ?? null })} />
                {(thumbPreview || draft.thumbnailUrl) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbPreview || draft.thumbnailUrl} alt="" className="mt-1 h-12 w-12 rounded object-cover" />
                )}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="accent-primary-600" checked={draft.isActive} onChange={(e) => set({ isActive: e.target.checked })} />
                Shown in the app
              </label>
              <div className="md:col-span-2 flex justify-end gap-2">
                <button type="button" className={ghostCls} onClick={() => setDraft(null)} disabled={saving}>
                  Cancel
                </button>
                <button type="button" className={buttonCls} onClick={save} disabled={saving}>
                  {saving ? 'Saving...' : draft.id ? 'Save changes' : 'Add filter'}
                </button>
              </div>
            </div>
          </div>
        </Section>
      )}

      <div className="rounded-lg border border-gray-200 bg-white">
        {loading ? (
          <div className="px-4 py-6 text-center text-sm text-gray-500">Loading...</div>
        ) : items.length === 0 ? (
          <div className="px-4 py-6 text-center text-sm text-gray-500">No filters yet. The app shows &quot;No filters yet&quot; until you add some.</div>
        ) : (
          <div className="divide-y divide-gray-200">
            {items.map((f) => (
              <div key={f.id} className={`flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${f.isActive ? '' : 'opacity-60'}`}>
                <div className="flex min-w-0 items-center gap-3">
                  {f.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={f.thumbnail} alt={f.name} className="h-14 w-9 rounded-md object-cover" />
                  ) : (
                    <FilterSwatch recipe={f.recipe} className="h-14 w-9" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-gray-900">{f.name}</p>
                    <p className="truncate text-xs text-gray-500">
                      {[f.category, `order ${f.sortOrder}`, f.isActive ? 'shown' : 'hidden'].filter(Boolean).join(' · ')}
                    </p>
                    {f.legacy && <p className="text-xs text-amber-700">Old asset-only filter: the app skips it until you edit it and set a recipe.</p>}
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs font-medium">
                  <button type="button" onClick={() => setDraft(draftOf(f))} className="text-primary-600 hover:text-primary-700">
                    Edit
                  </button>
                  <button type="button" disabled={busyId === f.id} onClick={() => toggle(f)} className="text-gray-600 hover:text-gray-900 disabled:opacity-60">
                    {f.isActive ? 'Hide' : 'Show'}
                  </button>
                  <button type="button" disabled={busyId === f.id} onClick={() => remove(f)} className="text-red-600 hover:text-red-700 disabled:opacity-60">
                    {busyId === f.id ? '...' : 'Delete'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
