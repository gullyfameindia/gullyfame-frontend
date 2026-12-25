import { apiRequest } from './http';
import type { ApiResponse } from './apiTypes';
import { parsePostLink, type PostLink } from './postLink';

/** Reports about videos. Accounts, comments and chats: lib/userReportsApi.ts. */

export const REASON_LABEL: Record<string, string> = {
  spam: 'Spam',
  nudity: 'Nudity',
  violence: 'Violence',
  hate: 'Hate',
  harassment: 'Harassment',
  self_harm: 'Self-harm',
  copyright: 'Copyright',
  misinformation: 'False info',
  other: 'Other',
};

export interface ReportedVideo {
  videoUrl: string;
  thumbnailUrl: string;
  caption: string;
  ctaLink: PostLink | null;
  /** Removed by an admin, or deleted by its creator. */
  isDeleted: boolean;
  /** Why an admin removed it, as the creator was told. */
  deleteReason: string;
}

export interface Report {
  id: string;
  _id?: string;
  userId?: string;
  reportedUserId?: string;
  reportedContentId?: string;
  reason?: string;
  description?: string;
  status: 'PENDING' | 'RESOLVED' | 'REJECTED' | string;
  resolutionNotes?: string;
  video: ReportedVideo | null;
  /** Reports on this video that wait for a decision (this one counts too while it waits). */
  openReports: number;
  reportedBy?: {
    id: string;
    name?: string;
    username?: string;
    email?: string;
  };
  /** The creator of the video. */
  reportedUser?: {
    id: string;
    name?: string;
    username?: string;
    email?: string;
  };
  createdAt?: string;
  reviewedAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface ReportsListParams {
  page?: number;
  limit?: number;
  status?: 'PENDING' | 'RESOLVED' | 'REJECTED';
  userId?: string;
}

export interface ReportsListResponse {
  reports: Report[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}








/**
 * Every request goes through lib/http.ts: base URL from lib/config.ts, admin token, timeout,
 * JSON guard and normalized errors. A success with no `data` (e.g. a DELETE) is still a success.
 */
async function makeRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  endpoint: string,
  body?: any
): Promise<ApiResponse<T>> {
  const result = await apiRequest<T>(method, endpoint, { body });
  return result.success
    ? { success: true, data: result.data as T, message: result.message }
    : { success: false, message: result.message, error: result.error };
}

const parseVideo = (reel: any): ReportedVideo | null =>
  reel && typeof reel === 'object'
    ? {
        videoUrl: reel.video_url || '',
        thumbnailUrl: reel.thumbnail_url || '',
        caption: reel.caption || '',
        ctaLink: parsePostLink(reel.ctaLink),
        isDeleted: reel.isDeleted === true,
        deleteReason: reel.deleteReason || '',
      }
    : null;

export async function getReports(
  params?: ReportsListParams
): Promise<ApiResponse<ReportsListResponse>> {
  const queryParams = new URLSearchParams();
  if (params?.page) queryParams.append('page', params.page.toString());
  if (params?.limit) queryParams.append('limit', params.limit.toString());
  if (params?.status) queryParams.append('status', params.status);
  if (params?.userId) queryParams.append('userId', params.userId);

  const endpoint = `admin/reports${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
  const response = await makeRequest<any>('GET', endpoint);

  if (response.success && response.data) {
    const reportsData = response.data.reports || response.data.items || (Array.isArray(response.data) ? response.data : []);
    const reports = reportsData.map((report: any) => ({
      ...report,
      id: report.id || report._id || '',
      userId: report.userId || report.reportedBy?._id || report.reportedBy?.id,
      reportedUserId: report.reportedUserId || report.reportedUser?._id || report.reportedUser?.id,
      video: parseVideo(report.reel),
      openReports: Number(report.openReportsForReel) || 0,
    }));

    const pagination = response.data.pagination || {
      total: reports.length,
      page: params?.page || 1,
      limit: params?.limit || 20,
      totalPages: Math.ceil(reports.length / (params?.limit || 20)),
    };

    return {
      success: true,
      data: {
        reports,
        pagination,
      },
      message: response.message || 'Reports fetched successfully',
    };
  }

  return {
    success: false,
    message: response.message || 'Failed to fetch reports',
    error: response.error || 'API returned unsuccessful response',
  };
}

export type ReportDecision = 'remove' | 'keep';

// The server's words: RESOLVED removes the video, REJECTED keeps it.
const STATUS_FOR: Record<ReportDecision, string> = { remove: 'RESOLVED', keep: 'REJECTED' };

/**
 * Decides about a reported video.
 *   remove: hides it and closes every open report on it. The creator gets the note and can appeal.
 *   keep:   closes every open report on it. Nobody is told; the note stays with the admins.
 * reelRemoved is false when there was nothing to remove (kept, or deleted already).
 */
export function decideReport(
  reportId: string,
  decision: ReportDecision,
  note = ''
): Promise<ApiResponse<{ reelRemoved?: boolean }>> {
  return makeRequest('PUT', `admin/reports/${reportId}/status`, {
    status: STATUS_FOR[decision],
    resolutionNotes: note.trim() || undefined,
  });
}

/** What became of the reported video, in words. Empty while the report waits for a decision. */
export function outcomeOf({ status, video, resolutionNotes }: Pick<Report, 'status' | 'video' | 'resolutionNotes'>): string {
  if (status === 'PENDING') return '';
  if (status === 'REJECTED') return resolutionNotes ? `Video kept. Note: ${resolutionNotes}` : 'Video kept.';
  if (video && !video.isDeleted) return 'Video removed, and put back later.';
  // The note of such a report only says that the video was deleted.
  return video?.deleteReason ? `Video removed. Reason: ${video.deleteReason}` : resolutionNotes || 'Video deleted.';
}
