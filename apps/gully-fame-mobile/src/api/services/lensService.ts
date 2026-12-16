import { apiGet } from "../client";

/**
 * GET public/lenses -> every active camera lens, set in the admin panel (App Content > Lenses).
 * A lens is a picture laid over the camera (a frame, or a prop at a set spot) while recording.
 */

export interface LensRect {
  /** Normalized 0..1 to the camera preview. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LibraryLens {
  id: string;
  name: string;
  /** Small picture in the lens carousel. */
  iconUrl: string;
  /** Picture drawn over the camera. */
  overlayUrl: string;
  /** Where the overlay sits; undefined = the whole frame. */
  overlayRect?: LensRect;
  hintText: string;
  category: string;
  sortOrder: number;
}

interface BackendLens {
  _id: string;
  name?: string;
  iconUrl?: string;
  overlayUrl?: string;
  overlayRect?: Partial<LensRect>;
  hintText?: string;
  category?: string;
  sortOrder?: number;
  isActive?: boolean;
}

const unit = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null);

/** The placement from the server, or undefined for full frame (also when it doesn't fit inside the frame). */
export function parseLensRect(raw: unknown): LensRect | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const [x, y, width, height] = [unit(r.x), unit(r.y), unit(r.width), unit(r.height)];
  if (x === null || y === null || !width || !height || x + width > 1.0001 || y + height > 1.0001) return undefined;
  if (x === 0 && y === 0 && width === 1 && height === 1) return undefined;
  return { x, y, width, height };
}

const https = (v: unknown) => (typeof v === "string" && /^https?:\/\//i.test(v) ? v : "");

export async function fetchLenses(): Promise<LibraryLens[]> {
  const list = await apiGet<BackendLens[]>("public/lenses", { skipAuth: true });
  return (Array.isArray(list) ? list : [])
    .filter((l) => l && l._id && l.isActive !== false && https(l.overlayUrl))
    .map((l) => ({
      id: String(l._id),
      name: (l.name || "Lens").trim(),
      overlayUrl: https(l.overlayUrl),
      iconUrl: https(l.iconUrl) || https(l.overlayUrl),
      overlayRect: parseLensRect(l.overlayRect),
      hintText: (l.hintText || "").trim(),
      category: (l.category || "").trim(),
      sortOrder: typeof l.sortOrder === "number" ? l.sortOrder : Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export const LENSES_CACHE_KEY = "@gullyfame_lenses_v1";
