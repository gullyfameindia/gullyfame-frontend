import { apiRequest } from './http';
import type { ApiResponse } from './apiTypes';
import { parsePostLink, type PostLink } from './postLink';

/** Admin Reels browser: GET /admin/reels (list), GET /admin/reels/:id (one), DELETE /admin/reels/:id (remove). */

export type ReelStatus = 'published' | 'draft' | 'removed';
export type ReelStatusFilter = ReelStatus | 'all';
export type ReelSort = 'recent' | 'likes' | 'votes' | 'comments';

export interface AdminReelAuthor {
  _id: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  email?: string;
  profileImage?: string;
  isActive?: boolean;
}

export interface AdminReel {
  id: string;
  videoUrl: string;
  thumbnailUrl: string;
  caption: string;
  ctaLink: PostLink | null;
  /** The creator's own "Made with AI" label. */
  madeWithAi: boolean;
  status: ReelStatus | string;
  isDeleted: boolean;
  deleteReason: string;
  deletedByRole: string;
  deletedAt: string | null;
  authorId: string;
  authorName: string;
  author: AdminReelAuthor | null;
  competitionId: string | null;
  competitionTitle: string;
  music: { id: string; name: string };
  stats: { votes: number; likes: number; comments: number; shares: number; saves: number; tips: number };
  publishedAt: string | null;
  createdAt: string | null;
}

export interface AdminReelsParams {
  page?: number;
  limit?: number;
  q?: string;
  status?: ReelStatusFilter;
  sort?: ReelSort;
  authorId?: string;
  competitionId?: string;
}

export interface AdminReelsResponse {
  items: AdminReel[];
  summary: { published: number; drafts: number; removed: number };
  pagination: { total: number; page: number; limit: number; totalPages: number };
}

const EMPTY_STATS = { votes: 0, likes: 0, comments: 0, shares: 0, saves: 0, tips: 0 };

function normalizeReel(r: any): AdminReel {
  return {
    ...r,
    id: String(r?.id || r?._id || ''),
    videoUrl: r?.videoUrl || '',
    thumbnailUrl: r?.thumbnailUrl || '',
    caption: r?.caption || '',
    ctaLink: parsePostLink(r?.ctaLink),
    madeWithAi: Boolean(r?.madeWithAi),
    status: r?.status || (r?.isDeleted ? 'removed' : 'published'),
    isDeleted: Boolean(r?.isDeleted),
    deleteReason: r?.deleteReason || '',
    deletedByRole: r?.deletedByRole || '',
    deletedAt: r?.deletedAt || null,
    authorId: String(r?.authorId || r?.author?._id || ''),
    authorName: r?.authorName || '',
    author: r?.author || null,
    competitionId: r?.competitionId || null,
    competitionTitle: r?.competitionTitle || '',
    music: { id: r?.music?.id || '', name: r?.music?.name || '' },
    stats: { ...EMPTY_STATS, ...(r?.stats || {}) },
    publishedAt: r?.publishedAt || null,
    createdAt: r?.createdAt || null,
  };
}

export async function getAdminReels(params: AdminReelsParams = {}): Promise<ApiResponse<AdminReelsResponse>> {
  const page = params.page || 1;
  const limit = params.limit || 24;
  const result = await apiRequest<any>('GET', 'admin/reels', {
    query: {
      page,
      limit,
      q: params.q?.trim(),
      status: params.status || 'published',
      sort: params.sort || 'recent',
      authorId: params.authorId,
      competitionId: params.competitionId,
    },
  });
  if (!result.success) {
    return { success: false, message: result.message || 'Failed to load reels', error: result.error };
  }
  const data = result.data || {};
  const items = (Array.isArray(data.items) ? data.items : []).map(normalizeReel);
  return {
    success: true,
    message: result.message,
    data: {
      items,
      summary: {
        published: Number(data.summary?.published) || 0,
        drafts: Number(data.summary?.drafts) || 0,
        removed: Number(data.summary?.removed) || 0,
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

export async function getAdminReel(id: string): Promise<ApiResponse<AdminReel>> {
  const result = await apiRequest<any>('GET', `admin/reels/${encodeURIComponent(id)}`);
  if (!result.success || !result.data) {
    return { success: false, message: result.message || 'Failed to load reel', error: result.error };
  }
  return { success: true, data: normalizeReel(result.data), message: result.message };
}

export async function removeAdminReel(id: string, reason?: string): Promise<ApiResponse<null>> {
  const result = await apiRequest<any>('DELETE', `admin/reels/${encodeURIComponent(id)}`, {
    body: reason?.trim() ? { reason: reason.trim() } : undefined,
  });
  return result.success
    ? { success: true, data: null, message: result.message || 'Reel removed' }
    : { success: false, message: result.message || 'Failed to remove reel', error: result.error };
}
