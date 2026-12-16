'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { confirmDialog, notify } from '@/components/Feedback';
import { getEditorConfig, getFontCatalog, saveEditorConfig, type CatalogFont } from '@/lib/editorApi';
import {
  EDITOR_TOOLS,
  EMPTY_CONFIG,
  FONT_CATEGORIES,
  LIMITS,
  VOICE_EFFECTS,
  WEIGHTS,
  fontCategoryOf,
  readEditorConfig,
  validateEditorConfig,
  type EditorConfig,
  type FeaturedFont,
  type LookStyle,
  type TextLook,
} from '@/lib/editorContent';
import starter from '@/lib/editorStarter.json';
import LookPreview from './editor/LookPreview';
import { Banner, ColorListEditor, Section, Slider, buttonCls, ghostCls, inputCls, useGoogleFonts } from './editor/ui';

const move = <T,>(list: T[], i: number, d: number): T[] => {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};

/**
 * App Content > Video Editor: everything the editor offers that isn't a media file. The app
 * reads it from GET public/editor-config (cached on the phone, refreshed on launch).
 */
export default function EditorSettings() {
  const [cfg, setCfg] = useState<EditorConfig>(EMPTY_CONFIG);
  const [savedJson, setSavedJson] = useState(JSON.stringify(EMPTY_CONFIG));
  const [saved, setSaved] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [needsBackend, setNeedsBackend] = useState(false);
  const [catalog, setCatalog] = useState<CatalogFont[] | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const r = await getEditorConfig();
    setLoading(false);
    if (!r.success || !r.data) {
      setNeedsBackend(!!r.needsBackend);
      setLoadError(r.message || 'Could not load the editor settings.');
      return;
    }
    setNeedsBackend(false);
    setCfg(r.data.config);
    setSavedJson(JSON.stringify(r.data.config));
    setSaved(r.data.saved);
    setUpdatedAt(r.data.updatedAt);
  }, []);

  useEffect(() => {
    void load();
    getFontCatalog().then(setCatalog, (e) => setCatalogError(e?.message || 'Could not load the Google Fonts list.'));
  }, [load]);

  const dirty = JSON.stringify(cfg) !== savedJson;
  const errors = useMemo(() => validateEditorConfig(cfg), [cfg]);
  const text = cfg.text;
  const setText = (patch: Partial<EditorConfig['text']>) => setCfg((c) => ({ ...c, text: { ...c.text, ...patch } }));

  useGoogleFonts(text.fonts);
  // Look fonts that aren't featured still preview (regular weight).
  useGoogleFonts(
    text.looks
      .map((l) => l.style.fontFamily)
      .filter((f): f is string => !!f && !text.fonts.some((x) => x.family.toLowerCase() === f.toLowerCase()))
      .map((family) => ({ family, weights: [400], italic: false }))
  );

  const save = async () => {
    if (errors.length) return notify.error('Fix the problems listed above first.');
    setSaving(true);
    const r = await saveEditorConfig(cfg);
    setSaving(false);
    if (!r.success || !r.data) {
      if (r.needsBackend) setNeedsBackend(true);
      return notify.error(r.message || 'Save failed.');
    }
    setCfg(r.data.config);
    setSavedJson(JSON.stringify(r.data.config));
    setSaved(true);
    setUpdatedAt(r.data.updatedAt);
    notify.success('Editor settings saved. Phones pick them up on next launch.');
  };

  const loadStarter = async () => {
    if (saved || dirty) {
      if (!(await confirmDialog('Replace the settings on this page with the starter set? Nothing is saved until you press Save.'))) return;
    }
    setCfg(readEditorConfig(starter.editorConfig));
  };

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading editor settings...</div>;

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Video Editor</h2>
          <p className="text-xs text-gray-500 mt-1">
            Tools, fonts, text looks, colours, link buttons and voice effects offered in the app&apos;s video editor.
            {updatedAt && ` Last saved ${new Date(updatedAt).toLocaleString()}.`}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={ghostCls} onClick={loadStarter}>
            Load starter set
          </button>
          <button type="button" className={ghostCls} onClick={() => setCfg(JSON.parse(savedJson))} disabled={!dirty || saving}>
            Discard changes
          </button>
          <button type="button" className={buttonCls} onClick={save} disabled={!dirty || saving || needsBackend}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      {needsBackend && (
        <Banner kind="warn">
          {loadError || 'The server does not have the editor settings endpoint yet.'} You can prepare the settings here, but they can&apos;t be saved
          until the backend adds GET/PUT admin/editor-config and GET public/editor-config.
        </Banner>
      )}
      {loadError && !needsBackend && (
        <Banner kind="error">
          {loadError}{' '}
          <button type="button" className="underline" onClick={load}>
            Retry
          </button>
        </Banner>
      )}
      {!saved && !needsBackend && !loadError && (
        <Banner kind="info">
          Nothing has been saved yet, so the app shows every tool with empty font, look and colour lists. Press &quot;Load starter set&quot; for a
          ready-made selection, adjust it, then Save.
        </Banner>
      )}
      {errors.length > 0 && (
        <Banner kind="error">
          <ul className="list-disc pl-4 space-y-0.5">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Banner>
      )}

      <Section title="Tools" hint="Switch a tool off to hide it in the editor and camera. New tools added to the app later stay on until you switch them off.">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {EDITOR_TOOLS.map((t) => {
            const on = cfg.tools[t.id] !== false;
            return (
              <label key={t.id} className={`flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 ${on ? 'border-primary-300 bg-primary-50' : 'border-gray-200'}`}>
                <input type="checkbox" className="mt-0.5 accent-primary-600" checked={on} onChange={(e) => setCfg((c) => ({ ...c, tools: { ...c.tools, [t.id]: e.target.checked } }))} />
                <span>
                  <span className="block text-sm font-medium text-gray-900">{t.label}</span>
                  <span className="block text-[11px] text-gray-500">{t.hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </Section>

      <FontsSection cfg={cfg} setText={setText} catalog={catalog} catalogError={catalogError} />

      <Section title="Text colours" hint="The colour row in the text editor, in this order.">
        <ColorListEditor colors={text.colors} onChange={(colors) => setText({ colors })} max={LIMITS.colors} />
      </Section>

      <LooksSection cfg={cfg} setText={setText} />

      <Section title="Caption colours" hint="Colours offered for auto captions.">
        <ColorListEditor colors={cfg.captions.colors} onChange={(colors) => setCfg((c) => ({ ...c, captions: { colors } }))} max={LIMITS.colors} />
      </Section>

      <Section title="Drawing colours" hint="Brush colours for the Draw tool. The brush starts on the first one.">
        <ColorListEditor colors={cfg.draw.colors} onChange={(colors) => setCfg((c) => ({ ...c, draw: { colors } }))} max={LIMITS.colors} />
      </Section>

      <LabelsSection labels={cfg.link.labels} onChange={(labels) => setCfg((c) => ({ ...c, link: { labels } }))} />

      <Section title="Voice effects" hint="Effects offered for voiceovers and sound tracks. 'None' is always offered.">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-primary-600"
            checked={cfg.voiceEffects === null}
            onChange={(e) => setCfg((c) => ({ ...c, voiceEffects: e.target.checked ? null : VOICE_EFFECTS.map((v) => v.id) }))}
          />
          Offer every effect the app supports (including ones added in future app versions)
        </label>
        {cfg.voiceEffects && (
          <div className="flex flex-wrap gap-2">
            {VOICE_EFFECTS.filter((v) => v.id !== 'none').map((v) => {
              const on = cfg.voiceEffects!.includes(v.id);
              return (
                <label key={v.id} className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm ${on ? 'border-primary-300 bg-primary-50' : 'border-gray-200'}`}>
                  <input
                    type="checkbox"
                    className="accent-primary-600"
                    checked={on}
                    onChange={(e) =>
                      setCfg((c) => ({
                        ...c,
                        voiceEffects: e.target.checked ? [...(c.voiceEffects ?? []), v.id] : (c.voiceEffects ?? []).filter((x) => x !== v.id),
                      }))
                    }
                  />
                  {v.label}
                </label>
              );
            })}
          </div>
        )}
      </Section>
    </div>
  );
}

/* ---------------------------------- Fonts ---------------------------------- */

function FontsSection({
  cfg,
  setText,
  catalog,
  catalogError,
}: {
  cfg: EditorConfig;
  setText: (p: Partial<EditorConfig['text']>) => void;
  catalog: CatalogFont[] | null;
  catalogError: string | null;
}) {
  const text = cfg.text;
  const [query, setQuery] = useState('');
  const byName = useMemo(() => new Map((catalog ?? []).map((f) => [f.family.toLowerCase(), f])), [catalog]);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !catalog) return [];
    return catalog.filter((f) => f.family.toLowerCase().includes(q)).slice(0, 8);
  }, [query, catalog]);

  const fonts = text.fonts;
  const setFonts = (next: FeaturedFont[]) => setText({ fonts: next });
  const update = (i: number, patch: Partial<FeaturedFont>) => setFonts(fonts.map((f, j) => (j === i ? { ...f, ...patch } : f)));

  const add = (c: CatalogFont) => {
    if (fonts.some((f) => f.family.toLowerCase() === c.family.toLowerCase())) return notify.error(`${c.family} is already featured.`);
    if (fonts.length >= LIMITS.fonts) return notify.error(`At most ${LIMITS.fonts} featured fonts.`);
    const weights = c.weights.filter((w) => (WEIGHTS as readonly number[]).includes(w));
    // Offer regular and bold by default when the family has them; the admin can tick more.
    const pick = weights.filter((w) => w === 400 || w === 700);
    setFonts([...fonts, { family: c.family, category: fontCategoryOf(c.category), hindi: c.hindi, weights: pick.length ? pick : weights.slice(0, 1), italic: false }]);
    setQuery('');
  };

  const remove = async (f: FeaturedFont) => {
    const usedBy = text.looks.filter((l) => l.style.fontFamily?.toLowerCase() === f.family.toLowerCase()).map((l) => l.label);
    const isDefault = text.defaultFont?.family.toLowerCase() === f.family.toLowerCase();
    if (usedBy.length || isDefault) {
      const why = [isDefault && 'it is the default font', usedBy.length && `looks use it: ${usedBy.join(', ')}`].filter(Boolean).join('; ');
      if (!(await confirmDialog(`Remove ${f.family}? (${why})`))) return;
    }
    setText({ fonts: fonts.filter((x) => x !== f), defaultFont: isDefault ? null : text.defaultFont });
  };

  const def = text.defaultFont;
  const defFont = def ? fonts.find((f) => f.family.toLowerCase() === def.family.toLowerCase()) : undefined;

  return (
    <Section
      title="Fonts"
      hint="The font picker in the text editor, in this order. Fonts the app ships with show instantly; others download on first use."
      right={<span className="text-xs text-gray-500">{fonts.length} / {LIMITS.fonts}</span>}
    >
      <div className="relative">
        <input
          className={inputCls}
          placeholder={catalog ? 'Add a Google font: type a name (e.g. Poppins, Baloo 2, Lobster)' : catalogError ? 'Font list unavailable' : 'Loading Google Fonts list...'}
          value={query}
          disabled={!catalog}
          onChange={(e) => setQuery(e.target.value)}
        />
        {matches.length > 0 && (
          <div className="absolute z-10 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg">
            {matches.map((m) => (
              <button key={m.family} type="button" onClick={() => add(m)} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-gray-50">
                <span>{m.family}</span>
                <span className="text-[11px] text-gray-500">
                  {fontCategoryOf(m.category)} · {m.weights.length} weights{m.italic ? ' + italic' : ''}{m.hindi ? ' · Hindi' : ''}
                </span>
              </button>
            ))}
          </div>
        )}
        {catalogError && <p className="mt-1 text-xs text-red-600">{catalogError}</p>}
      </div>

      {fonts.length === 0 ? (
        <p className="text-xs text-gray-500">No featured fonts: the app shows only fonts each creator downloaded themselves.</p>
      ) : (
        <div className="divide-y divide-gray-100 rounded-md border border-gray-200">
          {fonts.map((f, i) => {
            const known = byName.get(f.family.toLowerCase());
            const available = known ? known.weights : [...WEIGHTS];
            return (
              <div key={f.family} className="grid grid-cols-1 gap-2 px-3 py-2 lg:grid-cols-[1.4fr_auto_2fr_auto] lg:items-center">
                <div className="min-w-0">
                  <div className="truncate text-lg" style={{ fontFamily: `"${f.family}", sans-serif`, fontWeight: f.weights.includes(700) ? 700 : f.weights[0] }}>
                    {f.family}
                  </div>
                  {catalog && !known && <div className="text-[11px] text-red-600">Not found in Google Fonts: check the spelling.</div>}
                </div>
                <div className="flex items-center gap-2">
                  <select className="rounded-md border border-gray-300 px-2 py-1 text-xs" value={f.category} onChange={(e) => update(i, { category: e.target.value as FeaturedFont['category'] })}>
                    {FONT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1 text-xs text-gray-600" title="Shown under the Hindi filter">
                    <input type="checkbox" className="accent-primary-600" checked={f.hindi} onChange={(e) => update(i, { hindi: e.target.checked })} />
                    Hindi
                  </label>
                  <label className={`flex items-center gap-1 text-xs ${known && !known.italic ? 'text-gray-300' : 'text-gray-600'}`}>
                    <input type="checkbox" className="accent-primary-600" checked={f.italic} disabled={!!known && !known.italic} onChange={(e) => update(i, { italic: e.target.checked })} />
                    Italic
                  </label>
                </div>
                <div className="flex flex-wrap gap-1">
                  {WEIGHTS.map((w) => {
                    const ok = available.includes(w);
                    const on = f.weights.includes(w);
                    return (
                      <button
                        key={w}
                        type="button"
                        disabled={!ok}
                        title={ok ? `Weight ${w}` : `${f.family} has no ${w} weight`}
                        onClick={() => update(i, { weights: on ? f.weights.filter((x) => x !== w) : [...f.weights, w].sort((a, b) => a - b) })}
                        className={`rounded px-1.5 py-0.5 text-[11px] tabular-nums ${!ok ? 'text-gray-300' : on ? 'bg-primary-600 text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50'}`}
                      >
                        {w}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1 justify-self-end">
                  <button type="button" title="Move up" onClick={() => setFonts(move(fonts, i, -1))} disabled={i === 0} className="p-1 text-gray-500 hover:text-gray-900 disabled:opacity-30">
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button type="button" title="Move down" onClick={() => setFonts(move(fonts, i, 1))} disabled={i === fonts.length - 1} className="p-1 text-gray-500 hover:text-gray-900 disabled:opacity-30">
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button type="button" title={`Remove ${f.family}`} onClick={() => remove(f)} className="p-1 text-gray-400 hover:text-red-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <span className="text-xs font-medium text-gray-700">Default font for new text</span>
          <div className="flex gap-2">
            <select
              className={inputCls}
              value={def?.family ?? ''}
              onChange={(e) => {
                const f = fonts.find((x) => x.family === e.target.value);
                setText({ defaultFont: f ? { family: f.family, weight: f.weights.includes(700) ? 700 : f.weights[0] } : null });
              }}
            >
              <option value="">App default (Rubik Bold)</option>
              {fonts.map((f) => (
                <option key={f.family} value={f.family}>
                  {f.family}
                </option>
              ))}
            </select>
            {defFont && (
              <select className="rounded-lg border border-gray-300 px-2 text-sm" value={def!.weight} onChange={(e) => setText({ defaultFont: { family: defFont.family, weight: Number(e.target.value) } })}>
                {defFont.weights.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        <label className="flex items-start gap-2 self-end text-sm">
          <input type="checkbox" className="mt-1 accent-primary-600" checked={text.googleFonts} onChange={(e) => setText({ googleFonts: e.target.checked })} />
          <span>
            Let creators browse and download any Google font
            <span className="block text-[11px] text-gray-500">Shows &quot;More fonts&quot; in the font picker (about 2,000 families).</span>
          </span>
        </label>
      </div>
    </Section>
  );
}

/* ---------------------------------- Looks ---------------------------------- */

const NEW_LOOK: TextLook = { id: '', label: '', style: { fontWeight: 700, color: '#FFFFFF' } };

function LooksSection({ cfg, setText }: { cfg: EditorConfig; setText: (p: Partial<EditorConfig['text']>) => void }) {
  const looks = cfg.text.looks;
  const [open, setOpen] = useState<number | null>(null);
  const setLooks = (next: TextLook[]) => setText({ looks: next });
  const update = (i: number, patch: Partial<TextLook>) => setLooks(looks.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const setStyle = (i: number, patch: Partial<LookStyle>) => {
    const s: LookStyle = { ...looks[i].style, ...patch };
    // Undefined means "keep the creator's current value" in the app, so unset keys are removed.
    for (const k of Object.keys(s) as (keyof LookStyle)[]) if (s[k] === undefined || s[k] === '') delete s[k];
    update(i, { style: s });
  };

  return (
    <Section
      title="Text looks"
      hint="One-tap styles in the text editor. Anything left on 'keep' keeps the creator's current choice."
      right={
        <button
          type="button"
          className={ghostCls}
          disabled={looks.length >= LIMITS.looks}
          onClick={() => {
            setLooks([...looks, { ...NEW_LOOK, id: `look-${looks.length + 1}`, label: 'New look' }]);
            setOpen(looks.length);
          }}
        >
          <Plus className="mr-1 inline h-4 w-4" />
          Add look
        </button>
      }
    >
      {looks.length === 0 && <p className="text-xs text-gray-500">No looks: the Looks tab in the app shows only &quot;Plain&quot;.</p>}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {looks.map((l, i) => (
          <div key={i} className={`rounded-md border ${open === i ? 'border-primary-400' : 'border-gray-200'} p-2 space-y-2`}>
            <LookPreview style={l.style} text={l.label || 'Look'} />
            <div className="flex items-center justify-between gap-2">
              <button type="button" className="min-w-0 truncate text-left text-sm font-medium text-gray-900" onClick={() => setOpen(open === i ? null : i)}>
                {l.label || '(no label)'} <span className="text-xs text-gray-400">#{l.id}</span>
              </button>
              <div className="flex items-center">
                <button type="button" title="Move earlier" onClick={() => setLooks(move(looks, i, -1))} disabled={i === 0} className="p-1 text-gray-500 disabled:opacity-30">
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button type="button" title="Move later" onClick={() => setLooks(move(looks, i, 1))} disabled={i === looks.length - 1} className="p-1 text-gray-500 disabled:opacity-30">
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button type="button" className="px-2 text-xs font-medium text-primary-600" onClick={() => setOpen(open === i ? null : i)}>
                  {open === i ? 'Close' : 'Edit'}
                </button>
                <button
                  type="button"
                  title="Remove look"
                  onClick={async () => {
                    if (await confirmDialog(`Remove the look "${l.label}"?`)) {
                      setLooks(looks.filter((_, j) => j !== i));
                      setOpen(null);
                    }
                  }}
                  className="p-1 text-gray-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            {open === i && <LookForm look={l} fonts={cfg.text.fonts} onChange={(p) => update(i, p)} onStyle={(p) => setStyle(i, p)} />}
          </div>
        ))}
      </div>
    </Section>
  );
}

function LookForm({
  look,
  fonts,
  onChange,
  onStyle,
}: {
  look: TextLook;
  fonts: FeaturedFont[];
  onChange: (p: Partial<TextLook>) => void;
  onStyle: (p: Partial<LookStyle>) => void;
}) {
  const s = look.style;
  const font = fonts.find((f) => f.family.toLowerCase() === s.fontFamily?.toLowerCase());
  const tri = (v: boolean | undefined) => (v === undefined ? '' : v ? 'yes' : 'no');
  const fromTri = (v: string) => (v === '' ? undefined : v === 'yes');
  const small = 'rounded-md border border-gray-300 px-2 py-1 text-xs w-full';
  return (
    <div className="grid grid-cols-2 gap-2 text-xs">
      <label className="space-y-0.5">
        <span className="text-gray-600">Label</span>
        <input className={small} value={look.label} maxLength={LIMITS.lookLabel} onChange={(e) => onChange({ label: e.target.value })} />
      </label>
      <label className="space-y-0.5">
        <span className="text-gray-600">Id (stable, saved in drafts)</span>
        <input className={`${small} font-mono`} value={look.id} maxLength={LIMITS.lookId} onChange={(e) => onChange({ id: e.target.value.replace(/[^a-z0-9-_]/gi, '').toLowerCase() })} />
      </label>
      <label className="col-span-2 space-y-0.5">
        <span className="text-gray-600">Font</span>
        <select className={small} value={s.fontFamily ?? ''} onChange={(e) => onStyle({ fontFamily: e.target.value || undefined, fontWeight: undefined, italic: undefined })}>
          <option value="">Keep creator&apos;s font</option>
          {fonts.map((f) => (
            <option key={f.family} value={f.family}>
              {f.family}
            </option>
          ))}
          {s.fontFamily && !font && <option value={s.fontFamily}>{s.fontFamily} (not featured)</option>}
        </select>
      </label>
      <label className="space-y-0.5">
        <span className="text-gray-600">Weight</span>
        <select className={small} value={s.fontWeight ?? ''} onChange={(e) => onStyle({ fontWeight: e.target.value ? Number(e.target.value) : undefined })}>
          <option value="">Keep</option>
          {(font?.weights ?? [...WEIGHTS]).map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-0.5">
        <span className="text-gray-600">Italic</span>
        <select className={small} value={tri(s.italic)} onChange={(e) => onStyle({ italic: fromTri(e.target.value) })}>
          <option value="">Keep</option>
          <option value="yes">Italic</option>
          <option value="no">Upright</option>
        </select>
      </label>
      <label className="space-y-0.5">
        <span className="text-gray-600">Text colour</span>
        <div className="flex gap-1">
          <select className={small} value={s.color ? 'set' : ''} onChange={(e) => onStyle({ color: e.target.value ? '#FFFFFF' : undefined })}>
            <option value="">Keep</option>
            <option value="set">Set</option>
          </select>
          {s.color && <input type="color" value={s.color.slice(0, 7)} onChange={(e) => onStyle({ color: e.target.value.toUpperCase() })} className="h-7 w-9 rounded border border-gray-300" />}
        </div>
      </label>
      <label className="space-y-0.5">
        <span className="text-gray-600">Box</span>
        <select className={small} value={s.background ?? ''} onChange={(e) => onStyle({ background: (e.target.value || undefined) as LookStyle['background'] })}>
          <option value="">Keep</option>
          <option value="none">No box</option>
          <option value="solid">Solid (text colour)</option>
          <option value="translucent">Dark see-through</option>
        </select>
      </label>
      <label className="space-y-0.5">
        <span className="text-gray-600">Upper case</span>
        <select className={small} value={tri(s.uppercase)} onChange={(e) => onStyle({ uppercase: fromTri(e.target.value) })}>
          <option value="">Keep</option>
          <option value="yes">UPPER CASE</option>
          <option value="no">As typed</option>
        </select>
      </label>
      <label className="space-y-0.5">
        <span className="text-gray-600">Shadow / glow</span>
        <div className="flex gap-1">
          <select className={small} value={s.effect ?? ''} onChange={(e) => onStyle({ effect: (e.target.value || undefined) as LookStyle['effect'], effectColor: undefined })}>
            <option value="">Keep</option>
            <option value="none">None</option>
            <option value="shadow">Shadow</option>
            <option value="glow">Glow</option>
          </select>
          {(s.effect === 'shadow' || s.effect === 'glow') && (
            <input
              type="color"
              title="Effect colour (leave as is for the default)"
              value={(s.effectColor ?? (s.effect === 'glow' ? s.color ?? '#FFFFFF' : '#000000')).slice(0, 7)}
              onChange={(e) => onStyle({ effectColor: e.target.value.toUpperCase() })}
              className="h-7 w-9 rounded border border-gray-300"
            />
          )}
        </div>
      </label>
      <div className="col-span-2 grid grid-cols-[1fr_auto] items-end gap-2">
        <Slider label="Outline" value={s.outlineWidth ?? 0} min={0} max={0.15} step={0.005} format={(v) => (v ? v.toFixed(3) : 'off')} onChange={(v) => onStyle({ outlineWidth: v || undefined, outlineColor: v ? s.outlineColor ?? '#000000' : undefined })} />
        {s.outlineWidth ? <input type="color" value={(s.outlineColor ?? '#000000').slice(0, 7)} onChange={(e) => onStyle({ outlineColor: e.target.value.toUpperCase() })} className="h-7 w-9 rounded border border-gray-300" /> : <span />}
      </div>
      <div className="col-span-2">
        <Slider label="Letter spacing" value={s.letterSpacing ?? 0} min={-0.1} max={0.3} step={0.01} format={(v) => (s.letterSpacing === undefined ? 'keep' : v.toFixed(2))} onChange={(v) => onStyle({ letterSpacing: v })} />
      </div>
      <div className="col-span-2">
        <Slider label="Line height" value={s.lineHeight ?? 1.2} min={0.8} max={2.4} step={0.05} format={(v) => (s.lineHeight === undefined ? 'keep' : v.toFixed(2))} onChange={(v) => onStyle({ lineHeight: v })} />
      </div>
      <button type="button" className="col-span-2 text-left text-[11px] text-gray-500 underline" onClick={() => onStyle({ letterSpacing: undefined, lineHeight: undefined })}>
        Reset spacing to &quot;keep&quot;
      </button>
    </div>
  );
}

/* ---------------------------------- Labels --------------------------------- */

function LabelsSection({ labels, onChange }: { labels: string[]; onChange: (l: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim();
    if (!v || labels.some((l) => l.toLowerCase() === v.toLowerCase()) || labels.length >= LIMITS.labels) return;
    onChange([...labels, v]);
    setDraft('');
  };
  return (
    <Section title="Link button texts" hint="Suggestions for the Link tool's button. Creators can also type their own. The first one is the default.">
      <div className="flex flex-wrap gap-2">
        {labels.length === 0 && <span className="text-xs text-gray-500">No suggestions: creators type the button text.</span>}
        {labels.map((l, i) => (
          <span key={l} className="flex items-center gap-1 rounded-full border border-gray-300 px-3 py-1 text-xs">
            <button type="button" title="Move earlier" disabled={i === 0} onClick={() => onChange(move(labels, i, -1))} className="text-gray-400 disabled:opacity-30">
              ‹
            </button>
            {l}
            <button type="button" title={`Remove ${l}`} onClick={() => onChange(labels.filter((x) => x !== l))} className="text-gray-400 hover:text-red-600">
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input className={`${inputCls} max-w-xs`} value={draft} maxLength={LIMITS.labelLength} placeholder="e.g. Shop now" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button type="button" className={ghostCls} onClick={add} disabled={!draft.trim() || labels.length >= LIMITS.labels}>
          Add
        </button>
      </div>
    </Section>
  );
}
