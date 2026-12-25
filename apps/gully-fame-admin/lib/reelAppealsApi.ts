import { apiRequest } from './http';
import type { ApiResponse } from './apiTypes';
import { parsePostLink, type PostLink } from './postLink';

/**
 * Reel removal appeals. Removing a reel (DELETE /admin/reels/:id) hides it and lets the creator
 * appeal once within the appeal window.
 *   GET   /admin/reel-appeals?status=pending|awaiting|restored|upheld|all&page&limit
 *   PATCH /admin/reel-appeals/:reelId { action: "restore" | "uphold", note? }
 *         restore: puts the reel back (also allowed before any appeal, to undo a mistake)
 *         uphold:  only after an appeal; the removal is final
 * The files of a removed reel are kept for 180 days (the law), out of public view, then deleted.
 * videoUrl and thumbnailUrl of a removed reel are links that work for a few minutes.
 */

/** removed: hidden, creator may still appeal. appealed: waiting for a decision. */
export type AppealState = 'removed' | 'appealed' | 'restored' | 'upheld' | 'expired';
export type AppealStatusFilter = 'pending' | 'awaiting' | 'restored' | 'upheld' | 'all';
export type AppealAction = 'restore' | 'uphold';

export interface ReelAppealAuthor {
  _id: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  email?: string;
  profileImage?: string;
}

export interface ReelAppeal {
  reelId: string;
  caption: string;
  ctaLink: PostLink | null;
  videoUrl: string;
  thumbnailUrl: string;
  authorId: string;
  author: ReelAppealAuthor | null;
  authorName: string;
  stats: { votes: number; likes: number; comments: number; shares: number; saves: number; tips: number };
  state: AppealState;
  reason: string;
  removedAt: string | null;
  appealMessage: string;
  appealedAt: string | null;
  decidedAt: string | null;
  decisionNote: string;
  /** While "removed": the last day the creator can appeal. */
  purgeAfter: string | null;
  /** When the hidden files are deleted; null while an appeal is open and once they are gone. */
  filesDeletedOn: string | null;
}

export interface ReelAppealsResponse {
  items: ReelAppeal[];
  summary: { pending: number; awaiting: number };
  pagination: { total: number; page: number; limit: number; totalPages: number };
}

const EMPTY_STATS = { votes: 0, likes: 0, comments: 0, shares: 0, saves: 0, tips: 0 };

function normalize(r: any): ReelAppeal {
  return {
    reelId: String(r?.reelId || r?._id || ''),
    caption: r?.caption || '',
    ctaLink: parsePostLink(r?.ctaLink),
    videoUrl: r?.videoUrl || '',
    thumbnailUrl: r?.thumbnailUrl || '',
    authorId: String(r?.authorId || r?.author?._id || ''),
    author: r?.author && typeof r.author === 'object' ? r.author : null,
    authorName: r?.authorName || '',
    stats: { ...EMPTY_STATS, ...(r?.stats || {}) },
    state: r?.state || 'removed',
    reason: r?.reason || '',
    removedAt: r?.removedAt || null,
    appealMessage: r?.appealMessage || '',
    appealedAt: r?.appealedAt || null,
    decidedAt: r?.decidedAt || null,
    decisionNote: r?.decisionNote || '',
    purgeAfter: r?.purgeAfter || null,
    filesDeletedOn: r?.filesDeletedOn || null,
  };
}

export async function getReelAppeals(
  params: { status?: AppealStatusFilter; page?: number; limit?: number } = {}
): Promise<ApiResponse<ReelAppealsResponse>> {
  const page = params.page || 1;
  const limit = params.limit || 20;
  const result = await apiRequest<any>('GET', 'admin/reel-appeals', {
    query: { status: params.status || 'pending', page, limit },
  });
  if (!result.success) {
    return { success: false, message: result.message || 'Failed to load appeals', error: result.error };
  }
  const data = result.data || {};
  const items = (Array.isArray(data.items) ? data.items : []).map(normalize);
  return {
    success: true,
    message: result.message,
    data: {
      items,
      summary: {
        pending: Number(data.summary?.pending) || 0,
        awaiting: Number(data.summary?.awaiting) || 0,
      },
      pagination: {
        total: Number(data.pagination?.total) || items.length,
        page: Number(data.pagination?.page) || page,
        limit: Number(data.pagination?.limit) || limit,
        totalPages: Math.max(1, Number(data.pagination?.totalPages) || 1),
      },
    },
  };
}

export async function decideReelAppeal(
  reelId: string,
  action: AppealAction,
  note?: string
): Promise<ApiResponse<{ reelId: string; state: AppealState; restored: boolean }>> {
  const result = await apiRequest<any>('PATCH', `admin/reel-appeals/${encodeURIComponent(reelId)}`, {
    body: { action, ...(note?.trim() ? { note: note.trim() } : {}) },
  });
  if (!result.success) {
    return { success: false, message: result.message || 'Failed to save the decision', error: result.error };
  }
  return { success: true, message: result.message, data: result.data };
}
