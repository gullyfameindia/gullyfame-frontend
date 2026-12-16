'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { googleFontCssUrl } from '@/lib/editorApi';
import { isHex } from '@/lib/editorContent';

export const inputCls =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500';
export const buttonCls =
  'rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-60';
export const ghostCls =
  'rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60';

export function Section({ title, hint, children, right }: { title: string; hint?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="rounded-lg border border-gray-200 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
          {hint && <p className="text-xs text-gray-500 mt-0.5">{hint}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Banner({ kind, children }: { kind: 'error' | 'warn' | 'info'; children: ReactNode }) {
  const cls =
    kind === 'error'
      ? 'border-red-200 bg-red-50 text-red-700'
      : kind === 'warn'
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : 'border-blue-200 bg-blue-50 text-blue-800';
  return <div className={`rounded-lg border px-3 py-2 text-xs ${cls}`}>{children}</div>;
}

/** A labelled slider with its value; `onChange` gets a number. */
export function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  return (
    <label className="block text-xs text-gray-600">
      <span className="flex justify-between">
        <span>{props.label}</span>
        <span className="tabular-nums text-gray-900">{props.format ? props.format(props.value) : props.value}</span>
      </span>
      <input
        type="range"
        className="w-full accent-primary-600"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  );
}

/** Ordered list of #RRGGBB colours: add with a picker or by typing, remove, move. */
export function ColorListEditor({ colors, onChange, max = 32 }: { colors: string[]; onChange: (c: string[]) => void; max?: number }) {
  const [draft, setDraft] = useState('#FFFFFF');
  const valid = isHex(draft);
  const exists = colors.some((c) => c.toLowerCase() === draft.toLowerCase());
  const add = () => {
    if (!valid || exists || colors.length >= max) return;
    onChange([...colors, draft.toUpperCase()]);
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= colors.length) return;
    const next = [...colors];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {colors.length === 0 && <span className="text-xs text-gray-500">No colours yet: the app hides this colour row.</span>}
        {colors.map((c, i) => (
          <div key={c} className="group relative flex items-center gap-1 rounded-md border border-gray-200 bg-white px-1.5 py-1">
            <button type="button" title="Move left" onClick={() => move(i, -1)} className="text-[10px] text-gray-400 hover:text-gray-700" disabled={i === 0}>
              ‹
            </button>
            <span className="h-5 w-5 rounded border border-gray-300" style={{ background: c }} />
            <span className="text-[11px] font-mono text-gray-700">{c}</span>
            <button type="button" title="Move right" onClick={() => move(i, 1)} className="text-[10px] text-gray-400 hover:text-gray-700" disabled={i === colors.length - 1}>
              ›
            </button>
            <button type="button" title={`Remove ${c}`} onClick={() => onChange(colors.filter((x) => x !== c))} className="text-gray-400 hover:text-red-600">
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input type="color" value={valid && draft.length === 7 ? draft : '#ffffff'} onChange={(e) => setDraft(e.target.value.toUpperCase())} className="h-9 w-10 cursor-pointer rounded border border-gray-300" />
        <input className={`${inputCls} max-w-[9rem] font-mono`} value={draft} onChange={(e) => setDraft(e.target.value.trim())} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="#RRGGBB" />
        <button type="button" className={ghostCls} onClick={add} disabled={!valid || exists || colors.length >= max}>
          Add colour
        </button>
        {!valid && draft && <span className="text-xs text-red-600">Use #RRGGBB</span>}
        {exists && <span className="text-xs text-gray-500">Already in the list</span>}
      </div>
    </div>
  );
}

/** Loads Google Fonts CSS for the given families so previews draw in the real typeface. */
export function useGoogleFonts(fonts: { family: string; weights: number[]; italic: boolean }[]) {
  const key = fonts.map((f) => `${f.family}|${f.weights.join(',')}|${f.italic}`).join(';');
  useEffect(() => {
    for (const f of fonts) {
      const url = googleFontCssUrl(f);
      if (!url || document.querySelector(`link[data-gf="${CSS.escape(url)}"]`)) continue;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = url;
      link.dataset.gf = url;
      document.head.appendChild(link);
    }
    // Links are kept for the page's lifetime: removing them would re-download on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** A 9:16 sample "video frame" for previews (no external image needed). */
export const SAMPLE_FRAME =
  'linear-gradient(160deg, #1d4ed8 0%, #0ea5e9 30%, #fde68a 55%, #f97316 75%, #7f1d1d 100%)';
