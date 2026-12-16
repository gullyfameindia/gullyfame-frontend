'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { confirmDialog, notify } from '@/components/Feedback';
import { deleteLens, listLenses, saveLens, setLensActive, type AdminLens } from '@/lib/editorApi';
import type { LensRect } from '@/lib/editorContent';
import { Banner, SAMPLE_FRAME, Section, Slider, buttonCls, ghostCls, inputCls } from './editor/ui';

interface Draft {
  id?: string;
  name: string;
  hintText: string;
  category: string;
  sortOrder: number;
  isActive: boolean;
  fullFrame: boolean;
  rect: LensRect;
  overlay: File | null;
  icon: File | null;
  overlayUrl: string;
  iconUrl: string;
}

const DEFAULT_RECT: LensRect = { x: 0.1, y: 0.05, width: 0.8, height: 0.3 };
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const emptyDraft = (sortOrder: number): Draft => ({
  name: '',
  hintText: '',
  category: '',
  sortOrder,
  isActive: true,
  fullFrame: true,
  rect: DEFAULT_RECT,
  overlay: null,
  icon: null,
  overlayUrl: '',
  iconUrl: '',
});

const draftOf = (l: AdminLens): Draft => ({
  id: l.id,
  name: l.name,
  hintText: l.hintText,
  category: l.category,
  sortOrder: l.sortOrder,
  isActive: l.isActive,
  fullFrame: !l.overlayRect,
  rect: l.overlayRect ?? DEFAULT_RECT,
  overlay: null,
  icon: null,
  overlayUrl: l.overlayUrl,
  iconUrl: l.iconUrl,
});

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** A 9:16 frame with the overlay placed as the app places it (full frame = stretched, box = fitted). */
function LensFrame({ src, rect, hint, className = 'w-48' }: { src: string; rect: LensRect | null; hint?: string; className?: string }) {
  const r = rect ?? { x: 0, y: 0, width: 1, height: 1 };
  return (
    <div className={`relative aspect-[9/16] overflow-hidden rounded-lg ${className}`} style={{ background: SAMPLE_FRAME }}>
      {rect && (
        <div className="absolute border border-dashed border-white/70" style={{ left: pct(r.x), top: pct(r.y), width: pct(r.width), height: pct(r.height) }} />
      )}
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          className="absolute"
          style={{ left: pct(r.x), top: pct(r.y), width: pct(r.width), height: pct(r.height), objectFit: rect ? 'contain' : 'fill' }}
        />
      )}
      {hint && (
        <div className="absolute inset-x-2 bottom-[18%] text-center text-sm font-bold text-white" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.7)' }}>
          {hint}
        </div>
      )}
    </div>
  );
}

/**
 * App Content > Lenses: picture overlays (frames, badges, props) creators can record with.
 * Shown in the camera's lens carousel and burned into the clip.
 */
export default function LensesManager() {
  const [items, setItems] = useState<AdminLens[]>([]);
  const [adminList, setAdminList] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsBackend, setNeedsBackend] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const r = await listLenses();
    setLoading(false);
    if (!r.success || !r.data) {
      setNeedsBackend(!!r.needsBackend);
      return setError(r.message || 'Could not load lenses.');
    }
    setItems(r.data.items);
    setAdminList(r.data.adminList);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const overlayPreview = useMemo(() => (draft?.overlay ? URL.createObjectURL(draft.overlay) : ''), [draft?.overlay]);
  const iconPreview = useMemo(() => (draft?.icon ? URL.createObjectURL(draft.icon) : ''), [draft?.icon]);
  useEffect(() => () => void (overlayPreview && URL.revokeObjectURL(overlayPreview)), [overlayPreview]);
  useEffect(() => () => void (iconPreview && URL.revokeObjectURL(iconPreview)), [iconPreview]);

  const categories = useMemo(() => Array.from(new Set(items.map((l) => l.category).filter(Boolean))).sort(), [items]);
  const nextOrder = (items.reduce((m, l) => Math.max(m, l.sortOrder), 0) || 0) + 10;
  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const setRect = (patch: Partial<LensRect>) =>
    setDraft((d) => {
      if (!d) return d;
      const r = { ...d.rect, ...patch };
      // Keep the box inside the frame.
      r.width = Math.min(r.width, 1 - r.x);
      r.height = Math.min(r.height, 1 - r.y);
      return { ...d, rect: r };
    });

  const pickImage = (key: 'overlay' | 'icon', file: File | null) => {
    if (file && file.size > MAX_IMAGE_BYTES) return notify.error('Images must be 5 MB or smaller.');
    if (file && !/^image\/(png|webp|jpeg)$/.test(file.type)) return notify.error('Use a PNG or WebP (transparent) or JPEG image.');
    set({ [key]: file } as Partial<Draft>);
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return notify.error('Give the lens a name.');
    if (!draft.id && !draft.overlay) return notify.error('Choose the overlay image.');
    if (!draft.fullFrame && (draft.rect.width < 0.05 || draft.rect.height < 0.05)) return notify.error('The placement box is too small.');
    setSaving(true);
    const r = await saveLens(
      {
        name: draft.name,
        hintText: draft.hintText,
        category: draft.category,
        sortOrder: draft.sortOrder,
        isActive: draft.isActive,
        overlayRect: draft.fullFrame ? null : draft.rect,
      },
      { overlay: draft.overlay, icon: draft.icon },
      draft.id
    );
    setSaving(false);
    if (!r.success) {
      if (r.needsBackend) setNeedsBackend(true);
      return notify.error(r.message || 'Save failed.');
    }
    notify.success(draft.id ? 'Lens updated.' : 'Lens added.');
    setDraft(null);
    void load();
  };

  const toggle = async (l: AdminLens) => {
    setBusyId(l.id);
    const r = await setLensActive(l.id, !l.isActive);
    setBusyId(null);
    if (!r.success) return notify.error(r.message || 'Update failed.');
    void load();
  };

  const remove = async (l: AdminLens) => {
    if (!(await confirmDialog(`Delete the lens "${l.name}"? It disappears from the camera; videos already recorded keep it.`))) return;
    setBusyId(l.id);
    const r = await deleteLens(l.id);
    setBusyId(null);
    if (!r.success) return notify.error(r.message || 'Delete failed.');
    void load();
  };

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Lenses</h2>
          <p className="text-xs text-gray-500 mt-1">
            Picture overlays (frames, badges, props) in the camera&apos;s lens carousel. The lens button only appears in the app once at least one lens is shown.
          </p>
        </div>
        <button type="button" className={buttonCls} onClick={() => setDraft(emptyDraft(nextOrder))} disabled={!!draft || needsBackend}>
          New lens
        </button>
      </div>

      {needsBackend && (
        <Banner kind="warn">
          The server has no lens endpoints yet (GET public/lenses, admin/lenses CRUD with image uploads). See root-files/BACKEND_EDITOR_CONTENT.md, part 3.
        </Banner>
      )}
      {!adminList && <Banner kind="info">Hidden lenses aren&apos;t listed: the server has no admin lens list yet, so only lenses the app can see are shown.</Banner>}
      {error && !needsBackend && (
        <Banner kind="error">
          {error}{' '}
          <button type="button" className="underline" onClick={load}>
            Retry
          </button>
        </Banner>
      )}

      {draft && (
        <Section title={draft.id ? `Edit "${draft.name || 'lens'}"` : 'New lens'} hint="Transparent PNG or WebP works best. The preview shows the camera frame.">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[auto_1fr]">
            <LensFrame src={overlayPreview || draft.overlayUrl} rect={draft.fullFrame ? null : draft.rect} hint={draft.hintText} />
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 content-start">
              <input className={inputCls} placeholder="Lens name" maxLength={30} value={draft.name} onChange={(e) => set({ name: e.target.value })} />
              <div className="flex gap-2">
                <input className={inputCls} list="lens-categories" placeholder="Category (optional)" maxLength={30} value={draft.category} onChange={(e) => set({ category: e.target.value })} />
                <datalist id="lens-categories">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
                <input className={`${inputCls} w-24`} type="number" title="Order (lower shows first)" value={draft.sortOrder} onChange={(e) => set({ sortOrder: Number(e.target.value) || 0 })} />
              </div>
              <input
                className={`${inputCls} md:col-span-2`}
                placeholder="Hint shown while the lens is on (optional, e.g. Show your best shot!)"
                maxLength={60}
                value={draft.hintText}
                onChange={(e) => set({ hintText: e.target.value })}
              />
              <label className="block text-xs text-gray-600">
                Overlay image {draft.id ? '(leave empty to keep the current one)' : ''}
                <input type="file" accept="image/png,image/webp,image/jpeg" className="mt-1 block w-full text-xs" onChange={(e) => pickImage('overlay', e.target.files?.[0] ?? null)} />
              </label>
              <label className="block text-xs text-gray-600">
                Carousel icon (optional; the overlay is used when empty)
                <input type="file" accept="image/png,image/webp,image/jpeg" className="mt-1 block w-full text-xs" onChange={(e) => pickImage('icon', e.target.files?.[0] ?? null)} />
                {(iconPreview || draft.iconUrl) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={iconPreview || draft.iconUrl} alt="" className="mt-1 h-10 w-10 rounded-full border border-gray-200 object-contain" />
                )}
              </label>
              <label className="flex items-center gap-2 text-sm md:col-span-2">
                <input type="checkbox" className="accent-primary-600" checked={draft.fullFrame} onChange={(e) => set({ fullFrame: e.target.checked })} />
                Cover the whole frame (stretched to fit)
              </label>
              {!draft.fullFrame && (
                <div className="grid grid-cols-2 gap-3 md:col-span-2">
                  <Slider label="Left" value={draft.rect.x} min={0} max={0.95} step={0.01} format={pct} onChange={(x) => setRect({ x })} />
                  <Slider label="Top" value={draft.rect.y} min={0} max={0.95} step={0.01} format={pct} onChange={(y) => setRect({ y })} />
                  <Slider label="Width" value={draft.rect.width} min={0.05} max={1 - draft.rect.x} step={0.01} format={pct} onChange={(width) => setRect({ width })} />
                  <Slider label="Height" value={draft.rect.height} min={0.05} max={1 - draft.rect.y} step={0.01} format={pct} onChange={(height) => setRect({ height })} />
                  <p className="col-span-2 text-[11px] text-gray-500">The image keeps its shape inside the dashed box.</p>
                </div>
              )}
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="accent-primary-600" checked={draft.isActive} onChange={(e) => set({ isActive: e.target.checked })} />
                Shown in the app
              </label>
              <div className="md:col-span-2 flex justify-end gap-2">
                <button type="button" className={ghostCls} onClick={() => setDraft(null)} disabled={saving}>
                  Cancel
                </button>
                <button type="button" className={buttonCls} onClick={save} disabled={saving}>
                  {saving ? 'Saving...' : draft.id ? 'Save changes' : 'Add lens'}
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
          <div className="px-4 py-6 text-center text-sm text-gray-500">No lenses yet. The camera hides the lens button until you add one.</div>
        ) : (
          <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 lg:grid-cols-5">
            {items.map((l) => (
              <div key={l.id} className={`space-y-2 ${l.isActive ? '' : 'opacity-60'}`}>
                <LensFrame src={l.overlayUrl} rect={l.overlayRect} className="w-full" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gray-900">{l.name}</p>
                  <p className="truncate text-xs text-gray-500">{[l.category, `order ${l.sortOrder}`, l.isActive ? 'shown' : 'hidden'].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="flex gap-3 text-xs font-medium">
                  <button type="button" onClick={() => setDraft(draftOf(l))} className="text-primary-600 hover:text-primary-700">
                    Edit
                  </button>
                  <button type="button" disabled={busyId === l.id} onClick={() => toggle(l)} className="text-gray-600 hover:text-gray-900 disabled:opacity-60">
                    {l.isActive ? 'Hide' : 'Show'}
                  </button>
                  <button type="button" disabled={busyId === l.id} onClick={() => remove(l)} className="text-red-600 hover:text-red-700 disabled:opacity-60">
                    Delete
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
