import type { ApiResponse } from './apiTypes';
import { apiRequest, type HttpResult } from './http';
import {
  EMPTY_CONFIG,
  editorConfigBody,
  readEditorConfig,
  readLensRect,
  readRecipe,
  type EditorConfig,
  type FilterRecipe,
  type LensRect,
} from './editorContent';

/**
 * Video editor content: editor config, filters (colour recipes) and camera lenses.
 * Endpoints and fields: root-files/BACKEND_EDITOR_CONTENT.md. Until the backend ships a route,
 * the calls answer with `needsBackend` so the page can say so instead of failing silently.
 */

export interface EditorResult<T> extends ApiResponse<T> {
  /** The server does not have this endpoint yet. */
  needsBackend?: boolean;
}

const DOC = 'root-files/BACKEND_EDITOR_CONTENT.md';
const missing = (r: HttpResult<unknown>) => r.status === 404 || r.status === 405;

function fail<T>(r: HttpResult<unknown>, part: string, fallback: string): EditorResult<T> {
  if (missing(r)) {
    return { success: false, needsBackend: true, message: `The server doesn't support this yet (${DOC}, ${part}).` };
  }
  return { success: false, message: r.message || fallback, error: r.error };
}

const idOf = (x: any): string => x?._id?.toString?.() || x?.id?.toString?.() || '';
const listOf = (data: any, key: string): any[] =>
  Array.isArray(data) ? data : Array.isArray(data?.[key]) ? data[key] : Array.isArray(data?.items) ? data.items : [];
const order = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/**
 * GET admin/<kind>, which also returns hidden items. Before the backend adds it, the public list
 * (active items only) is shown and `adminList` is false so the page can explain hidden items are missing.
 */
async function listWithFallback(adminPath: string, publicPath: string, key: string) {
  const a = await apiRequest('GET', adminPath);
  if (a.success) return { ok: true as const, items: listOf(a.data, key), adminList: true };
  if (!missing(a)) return { ok: false as const, r: a };
  const p = await apiRequest('GET', publicPath, { auth: 'none' });
  if (p.success) return { ok: true as const, items: listOf(p.data, key), adminList: false };
  return { ok: false as const, r: p };
}

/* ------------------------------ Editor config ------------------------------ */

export interface LoadedEditorConfig {
  config: EditorConfig;
  /** false when nothing has been saved yet (the app then shows every tool and empty lists). */
  saved: boolean;
  updatedAt?: string;
}

export async function getEditorConfig(): Promise<EditorResult<LoadedEditorConfig>> {
  const r = await apiRequest('GET', 'admin/editor-config');
  if (r.success) {
    const d = r.data && typeof r.data === 'object' ? r.data : null;
    return { success: true, data: { config: d ? readEditorConfig(d) : EMPTY_CONFIG, saved: !!d, updatedAt: d?.updatedAt } };
  }
  return fail(r, 'part 1', 'Could not load the editor settings.');
}

export async function saveEditorConfig(cfg: EditorConfig): Promise<EditorResult<LoadedEditorConfig>> {
  const r = await apiRequest('PUT', 'admin/editor-config', { body: editorConfigBody(cfg) });
  if (!r.success) return fail(r, 'part 1', 'Could not save the editor settings.');
  const d = r.data && typeof r.data === 'object' ? r.data : null;
  return { success: true, data: { config: d ? readEditorConfig(d) : cfg, saved: true, updatedAt: d?.updatedAt } };
}

/* --------------------------------- Filters --------------------------------- */

export interface AdminFilter {
  id: string;
  name: string;
  category: string;
  thumbnail: string;
  recipe: FilterRecipe | null;
  sortOrder: number;
  isActive: boolean;
  /** An old asset-only filter: the app skips it until it gets a recipe. */
  legacy: boolean;
}

const toFilter = (x: any): AdminFilter => {
  const recipe = readRecipe(x?.recipe);
  return {
    id: idOf(x),
    name: x?.name || '',
    category: x?.category || '',
    thumbnail: x?.thumbnail || '',
    recipe,
    sortOrder: order(x?.sortOrder),
    isActive: x?.isActive !== false,
    legacy: !recipe,
  };
};

export async function listFilters(): Promise<EditorResult<{ items: AdminFilter[]; adminList: boolean }>> {
  const r = await listWithFallback('admin/filters', 'public/filters', 'filters');
  if (!r.ok) return fail(r.r, 'part 2', 'Could not load filters.');
  const items = r.items.map(toFilter).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  return { success: true, data: { items, adminList: r.adminList } };
}

export interface FilterInput {
  name: string;
  category: string;
  sortOrder: number;
  isActive: boolean;
  recipe: FilterRecipe;
}

/** Creates a filter, or updates it when `id` is given. Multipart only when a thumbnail is attached. */
export async function saveFilter(input: FilterInput, thumbnail: File | null, id?: string): Promise<EditorResult<null>> {
  const fields = { ...input, name: input.name.trim(), category: input.category.trim().toLowerCase() };
  const path = id ? `admin/filters/${id}` : 'admin/filters';
  const method = id ? 'PUT' : 'POST';
  let r: HttpResult<unknown>;
  if (thumbnail) {
    const form = new FormData();
    form.append('name', fields.name);
    form.append('category', fields.category);
    form.append('sortOrder', String(fields.sortOrder));
    form.append('isActive', String(fields.isActive));
    form.append('recipe', JSON.stringify(fields.recipe));
    form.append('thumbnail', thumbnail);
    r = await apiRequest(method, path, { formData: form });
  } else {
    r = await apiRequest(method, path, { body: fields });
  }
  if (r.success) return { success: true, data: null };
  // The current backend demands an uploaded asset file and drops unknown fields.
  if (r.message === 'filter_asset_required') {
    return { success: false, needsBackend: true, message: `The server still expects an asset file instead of a recipe (${DOC}, part 2).` };
  }
  return fail(r, 'part 2', 'Could not save the filter.');
}

export async function setFilterActive(id: string, isActive: boolean): Promise<EditorResult<null>> {
  const r = await apiRequest('PUT', `admin/filters/${id}`, { body: { isActive } });
  return r.success ? { success: true, data: null } : fail(r, 'part 2', 'Could not update the filter.');
}

export async function deleteFilter(id: string): Promise<EditorResult<null>> {
  const r = await apiRequest('DELETE', `admin/filters/${id}`);
  return r.success ? { success: true, data: null } : fail(r, 'part 2', 'Could not delete the filter.');
}

/* ---------------------------------- Lenses --------------------------------- */

export interface AdminLens {
  id: string;
  name: string;
  iconUrl: string;
  overlayUrl: string;
  /** null = full frame */
  overlayRect: LensRect | null;
  hintText: string;
  category: string;
  sortOrder: number;
  isActive: boolean;
}

const toLens = (x: any): AdminLens => ({
  id: idOf(x),
  name: x?.name || '',
  iconUrl: x?.iconUrl || '',
  overlayUrl: x?.overlayUrl || '',
  overlayRect: readLensRect(x?.overlayRect),
  hintText: x?.hintText || '',
  category: x?.category || '',
  sortOrder: order(x?.sortOrder),
  isActive: x?.isActive !== false,
});

export async function listLenses(): Promise<EditorResult<{ items: AdminLens[]; adminList: boolean }>> {
  const r = await listWithFallback('admin/lenses', 'public/lenses', 'lenses');
  if (!r.ok) return fail(r.r, 'part 3', 'Could not load lenses.');
  const items = r.items.map(toLens).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  return { success: true, data: { items, adminList: r.adminList } };
}

export interface LensInput {
  name: string;
  hintText: string;
  category: string;
  sortOrder: number;
  isActive: boolean;
  overlayRect: LensRect | null;
}

/** Creates a lens (overlay image required), or updates it when `id` is given. */
export async function saveLens(
  input: LensInput,
  files: { overlay: File | null; icon: File | null },
  id?: string
): Promise<EditorResult<null>> {
  const fields = { ...input, name: input.name.trim(), hintText: input.hintText.trim(), category: input.category.trim().toLowerCase() };
  const path = id ? `admin/lenses/${id}` : 'admin/lenses';
  const method = id ? 'PUT' : 'POST';
  let r: HttpResult<unknown>;
  if (files.overlay || files.icon) {
    const form = new FormData();
    form.append('name', fields.name);
    form.append('hintText', fields.hintText);
    form.append('category', fields.category);
    form.append('sortOrder', String(fields.sortOrder));
    form.append('isActive', String(fields.isActive));
    form.append('overlayRect', fields.overlayRect ? JSON.stringify(fields.overlayRect) : '');
    if (files.overlay) form.append('overlay', files.overlay);
    if (files.icon) form.append('icon', files.icon);
    r = await apiRequest(method, path, { formData: form });
  } else {
    r = await apiRequest(method, path, { body: fields });
  }
  return r.success ? { success: true, data: null } : fail(r, 'part 3', 'Could not save the lens.');
}

export async function setLensActive(id: string, isActive: boolean): Promise<EditorResult<null>> {
  const r = await apiRequest('PUT', `admin/lenses/${id}`, { body: { isActive } });
  return r.success ? { success: true, data: null } : fail(r, 'part 3', 'Could not update the lens.');
}

export async function deleteLens(id: string): Promise<EditorResult<null>> {
  const r = await apiRequest('DELETE', `admin/lenses/${id}`);
  return r.success ? { success: true, data: null } : fail(r, 'part 3', 'Could not delete the lens.');
}

/* ----------------------------- Google font catalogue ----------------------------- */

export interface CatalogFont {
  family: string;
  category: string;
  weights: number[];
  italic: boolean;
  hindi: boolean;
}

let catalog: Promise<CatalogFont[]> | null = null;

/** Every Google font (Fontsource catalogue, ~2,000 families), fetched once per page load. */
export function getFontCatalog(): Promise<CatalogFont[]> {
  if (!catalog) {
    catalog = fetch('https://api.fontsource.org/v1/fonts?type=google')
      .then((res) => {
        if (!res.ok) throw new Error(`Font catalogue: HTTP ${res.status}`);
        return res.json();
      })
      .then((list: any[]) =>
        (Array.isArray(list) ? list : [])
          .filter((f) => typeof f?.family === 'string')
          .map((f) => ({
            family: f.family as string,
            category: String(f.category || ''),
            weights: (Array.isArray(f.weights) ? f.weights : []).filter((w: unknown) => typeof w === 'number'),
            italic: Array.isArray(f.styles) && f.styles.includes('italic'),
            hindi: Array.isArray(f.subsets) && f.subsets.includes('devanagari'),
          }))
      )
      .catch((e) => {
        catalog = null;
        throw e;
      });
  }
  return catalog;
}

/**
 * Google Fonts CSS for previewing one family in the panel. One URL per family: Google rejects the
 * whole request when any listed weight doesn't exist, so one bad entry can't break the others.
 */
export function googleFontCssUrl(font: { family: string; weights: number[]; italic: boolean }): string | null {
  if (!font.family.trim() || !font.weights.length) return null;
  const name = encodeURIComponent(font.family.trim()).replace(/%20/g, '+');
  const w = Array.from(new Set(font.weights)).sort((a, b) => a - b);
  const spec = font.italic ? `ital,wght@${[...w.map((x) => `0,${x}`), ...w.map((x) => `1,${x}`)].join(';')}` : `wght@${w.join(';')}`;
  return `https://fonts.googleapis.com/css2?family=${name}:${spec}&display=swap`;
}
