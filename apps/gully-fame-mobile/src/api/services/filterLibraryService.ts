import { apiGet } from "../client";
import type { FilterRecipe } from "@/types/editor.types";

/**
 * GET public/filters -> every active filter, set in the admin panel (App Content > Filters).
 * A filter is a recipe the phone draws itself (live and in the export), so no asset is downloaded.
 * Filters without a usable recipe are left out: the phone can't draw them.
 */

export interface LibraryFilter {
  id: string;
  name: string;
  category: string;
  /** Optional picture for the picker; the picker otherwise shows the user's own frame filtered. */
  thumbnail?: string;
  recipe: FilterRecipe;
  sortOrder: number;
}

interface BackendFilter {
  _id: string;
  name?: string;
  category?: string;
  thumbnail?: string;
  recipe?: unknown;
  sortOrder?: number;
  isActive?: boolean;
}

const clamp = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined;

/** The recipe from the server, or null when nothing in it changes the picture. */
export function parseFilterRecipe(raw: unknown): FilterRecipe | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const recipe: FilterRecipe = {};
  const grayscale = clamp(r.grayscale, 0, 1);
  const sepia = clamp(r.sepia, 0, 1);
  const saturate = clamp(r.saturate, 0, 3);
  const brightness = clamp(r.brightness, 0, 2);
  const contrast = clamp(r.contrast, 0, 2);
  if (grayscale) recipe.grayscale = grayscale;
  if (sepia) recipe.sepia = sepia;
  if (saturate !== undefined && saturate !== 1) recipe.saturate = saturate;
  if (brightness !== undefined && brightness !== 1) recipe.brightness = brightness;
  if (contrast !== undefined && contrast !== 1) recipe.contrast = contrast;
  const tint = r.tint && typeof r.tint === "object" ? (r.tint as Record<string, unknown>) : null;
  const hex = typeof tint?.color === "string" && /^#[0-9a-f]{6}$/i.test(tint.color) ? tint.color : null;
  const alpha = clamp(tint?.alpha, 0, 1);
  if (hex && alpha) {
    const n = parseInt(hex.slice(1), 16);
    recipe.tint = { rgb: [(n >> 16) & 255, (n >> 8) & 255, n & 255], alpha };
  }
  return Object.keys(recipe).length ? recipe : null;
}

export async function fetchFilters(): Promise<LibraryFilter[]> {
  const list = await apiGet<BackendFilter[]>("public/filters", { skipAuth: true });
  return (Array.isArray(list) ? list : [])
    .filter((f) => f && f.isActive !== false)
    .map((f) => ({ f, recipe: parseFilterRecipe(f.recipe) }))
    .filter((x): x is { f: BackendFilter; recipe: FilterRecipe } => !!x.recipe && !!x.f._id)
    .map(({ f, recipe }) => ({
      id: String(f._id),
      name: (f.name || "Filter").trim(),
      category: (f.category || "").trim().toLowerCase(),
      thumbnail: f.thumbnail || undefined,
      recipe,
      sortOrder: typeof f.sortOrder === "number" ? f.sortOrder : Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/** Cache key for useCachedList. */
export const FILTERS_CACHE_KEY = "@gullyfame_filters_v2";
