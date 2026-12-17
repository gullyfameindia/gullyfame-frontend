import { apiGet, apiPost } from "../client";

/**
 * Reels an admin removed, and the creator's one appeal per removal.
 *   GET  /reels/removed           -> { items, appealWindowDays }
 *   GET  /reels/:reelId/removal   -> one item
 *   POST /reels/:reelId/appeal    { message } -> the updated item
 */

/** removed: can still appeal (until appealDeadline). appealed: waiting for an admin.
 *  upheld: the appeal was refused. expired: no appeal in time. */
export type RemovalState = "removed" | "appealed" | "restored" | "upheld" | "expired";

export interface RemovedReel {
  reelId: string;
  caption: string;
  /** Empty once the removal is final and the files are gone. */
  thumbnailUrl: string;
  state: RemovalState;
  reason: string;
  removedAt: string | null;
  canAppeal: boolean;
  appealDeadline: string | null;
  appeal: { message: string; at: string } | null;
  decision: { note: string; at: string } | null;
}

export interface RemovedReelsPage {
  items: RemovedReel[];
  appealWindowDays: number;
}

export const APPEAL_MESSAGE_MAX_LENGTH = 500;

const normalize = (r: any): RemovedReel => ({
  reelId: String(r?.reelId || ""),
  caption: r?.caption || "",
  thumbnailUrl: r?.thumbnailUrl || "",
  state: r?.state || "removed",
  reason: r?.reason || "",
  removedAt: r?.removedAt || null,
  canAppeal: Boolean(r?.canAppeal),
  appealDeadline: r?.appealDeadline || null,
  appeal: r?.appeal ? { message: r.appeal.message || "", at: r.appeal.at } : null,
  decision: r?.decision ? { note: r.decision.note || "", at: r.decision.at } : null,
});

export async function getRemovedReels(): Promise<RemovedReelsPage> {
  const data = await apiGet<any>("reels/removed");
  return {
    items: (Array.isArray(data?.items) ? data.items : []).map(normalize),
    appealWindowDays: Number(data?.appealWindowDays) || 14,
  };
}

export async function getReelRemoval(reelId: string): Promise<RemovedReel> {
  return normalize(await apiGet<any>(`reels/${reelId}/removal`));
}

export async function appealReelRemoval(reelId: string, message: string): Promise<RemovedReel> {
  const text = message.trim().slice(0, APPEAL_MESSAGE_MAX_LENGTH);
  return normalize(await apiPost<any>(`reels/${reelId}/appeal`, { message: text }));
}
