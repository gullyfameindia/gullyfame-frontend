'use client';

import { notify, confirmDialog } from '@/components/Feedback';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import DashboardLayout from '@/components/DashboardLayout';
import PostLinkBox from '@/components/PostLinkBox';
import { AlertCircle, Calendar, Check, Eye, RefreshCw, Loader2, Search, FileText, Trash2, User, X } from 'lucide-react';
import { getUserRole } from '@/lib/auth';
import {
  decideReport,
  getReports,
  outcomeOf,
  REASON_LABEL,
  type Report,
  type ReportDecision,
  type ReportsListParams,
} from '@/lib/reportsApi';
import { formatDate } from '@/lib/utils';
import { useBusyActions } from '@/lib/hooks';

// The server's words for a report, and what they mean for the video.
const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  PENDING: { label: 'Waiting', className: 'bg-yellow-100 text-yellow-800' },
  RESOLVED: { label: 'Video removed', className: 'bg-red-100 text-red-800' },
  REJECTED: { label: 'Video kept', className: 'bg-green-100 text-green-800' },
};

function StatusBadge({ status }: { status: string }) {
  const s = STATUS_BADGE[status] ?? STATUS_BADGE.PENDING;
  return <span className={`px-2 py-1 rounded-full text-xs font-semibold ${s.className}`}>{s.label}</span>;
}

const reasonOf = (report: Report) => REASON_LABEL[report.reason || ''] || report.reason || '-';

/** The reported video and the decision about it. */
function ReportModal({ report, onClose, onDecided }: { report: Report; onClose: () => void; onDecided: () => void }) {
  const [note, setNote] = useState('');
  const [unplayable, setUnplayable] = useState(false);
  const { run, isBusy, anyBusy } = useBusyActions();
  const { video, reportedUser: creator, reportedBy: reporter } = report;
  const waiting = report.status === 'PENDING';
  const deleted = !video || video.isDeleted;

  // The window stays open while the question is asked and the decision is saved.
  const close = useCallback(() => {
    if (!anyBusy) onClose();
  }, [anyBusy, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  const decide = (decision: ReportDecision) =>
    run(decision, async () => {
      const why = note.trim();
      if (decision === 'remove' && !deleted) {
        const told = why ? `The creator gets this reason: "${why}"` : `The creator only reads that it was reported (${reasonOf(report)}).`;
        const ok = await confirmDialog(`The video disappears from the app, and the creator can appeal. ${told}`, {
          title: 'Remove this video?',
          confirmLabel: 'Remove the video',
          danger: true,
        });
        if (!ok) return;
      }
      const result = await decideReport(report.id, decision, why);
      if (!result.success) {
        notify.error(result.message || 'Could not save the decision');
        return;
      }
      if (decision === 'keep') notify.success(report.openReports > 1 ? 'Video kept. All waiting reports on it are closed.' : 'Video kept. The report is closed.');
      else if (result.data?.reelRemoved) notify.success('Video removed. The creator has been told.');
      else notify.success('The video was deleted already. The report is closed.');
      onDecided();
    });

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Report"
        className="card flex max-h-[92vh] w-full max-w-4xl animate-scale-in flex-col overflow-hidden md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative flex items-center justify-center bg-black md:w-[42%]">
          {video?.videoUrl ? (
            <video
              controls
              playsInline
              preload="metadata"
              poster={video.thumbnailUrl || undefined}
              src={video.videoUrl}
              onError={() => setUnplayable(true)}
              className="max-h-[45vh] w-full bg-black object-contain md:max-h-[92vh]"
            />
          ) : (
            <p className="p-6 text-center text-sm text-gray-500">The video is deleted</p>
          )}
          {unplayable && (
            <p className="absolute inset-x-0 top-0 bg-black/80 p-3 text-center text-sm text-gray-800">
              This video can&apos;t be played here. It may be deleted.{' '}
              <a href={video?.videoUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
                Open the file
              </a>
            </p>
          )}
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="card-header">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-900">Video by {creator?.name || 'a deleted account'}</p>
              {creator?.username && <p className="truncate text-xs text-gray-500">@{creator.username}</p>}
            </div>
            <button type="button" aria-label="Close" onClick={close} className="btn btn-ghost btn-sm">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={report.status} />
              <span className="flex items-center gap-1 text-xs text-gray-500">
                <Calendar className="h-3.5 w-3.5" />
                Reported {report.createdAt ? formatDate(report.createdAt) : '-'}
              </span>
            </div>

            <div className="rounded-lg border border-yellow-200 bg-yellow-100 p-3">
              <p className="text-xs font-semibold text-yellow-400">Reported for: {reasonOf(report)}</p>
              {report.description && (
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-800">{report.description}</p>
              )}
              <p className="mt-1 text-xs text-gray-500">
                By {reporter?.name || 'a deleted account'}
                {reporter?.username ? ` (@${reporter.username})` : ''}
              </p>
            </div>

            <div>
              <p className="label">Caption</p>
              <p className="whitespace-pre-wrap break-words text-sm text-gray-800">
                {video?.caption || <span className="italic text-gray-400">No caption</span>}
              </p>
            </div>

            <PostLinkBox link={video?.ctaLink} />

            {creator?.id && (
              <Link href={`/users/${creator.id}`} className="btn btn-secondary w-full">
                <User className="h-4 w-4" />
                View creator profile
              </Link>
            )}

            {!waiting && (
              <div className="rounded-lg border border-app-border bg-white/[0.02] p-3">
                <p className="mb-1 text-xs font-semibold text-gray-600">
                  Decision{report.reviewedAt ? ` · ${formatDate(report.reviewedAt)}` : ''}
                </p>
                <p className="whitespace-pre-wrap break-words text-sm text-gray-800">{outcomeOf(report)}</p>
              </div>
            )}

            {waiting && deleted && (
              <div className="space-y-3 border-t border-app-border pt-4">
                <p className="text-sm text-gray-800">The video is deleted already, so there is nothing to decide.</p>
                <button type="button" onClick={() => decide('remove')} disabled={anyBusy} className="btn btn-primary w-full">
                  {anyBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  Close the report
                </button>
              </div>
            )}

            {waiting && !deleted && (
              <div className="space-y-3 border-t border-app-border pt-4">
                <div>
                  <label htmlFor="report-note" className="label">
                    Note (optional)
                  </label>
                  <textarea
                    id="report-note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    maxLength={500}
                    placeholder="e.g. Selling followers is not allowed"
                    className="input resize-none"
                    disabled={anyBusy}
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    If you remove the video, the creator gets this text as the reason. If you keep it, only admins see it.
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button type="button" onClick={() => decide('keep')} disabled={anyBusy} className="btn btn-secondary flex-1">
                    {isBusy('keep') ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    Keep the video
                  </button>
                  <button type="button" onClick={() => decide('remove')} disabled={anyBusy} className="btn btn-danger flex-1">
                    {isBusy('remove') ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    Remove the video
                  </button>
                </div>
                {report.openReports > 1 && (
                  <p className="text-xs text-gray-500">
                    {report.openReports} reports on this video are waiting. Your decision closes all of them.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const [userRole, setUserRole] = useState<'admin' | 'sponsor'>('admin');
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [limit] = useState(20);
  
  
  const [statusFilter, setStatusFilter] = useState<'all' | 'PENDING' | 'RESOLVED' | 'REJECTED'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selected, setSelected] = useState<Report | null>(null);

  // Only the newest request may update state (filter/page changes can overlap).
  const latestRequest = useRef(0);

  useEffect(() => {
    const role = getUserRole();
    if (role) setUserRole(role);
  }, []);

  const fetchReports = useCallback(async () => {
    const requestId = ++latestRequest.current;
    try {
      setLoading(true);
      setError(null);

      const params: ReportsListParams = {
        page,
        limit,
      };

      if (statusFilter !== 'all') {
        params.status = statusFilter;
      }

      const result = await getReports(params);
      if (requestId !== latestRequest.current) return;

      if (result.success && result.data) {
        setReports(result.data.reports || []);
        setTotal(result.data.pagination?.total || 0);
        setTotalPages(result.data.pagination?.totalPages || 1);
      } else {
        setError(result.message || 'Failed to fetch reports');
        setReports([]);
      }
    } catch (err: any) {
      if (requestId !== latestRequest.current) return;
      console.error('Error fetching reports:', err);
      setError(err.message || 'Failed to load reports');
      setReports([]);
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [page, limit, statusFilter]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const filteredReports = reports.filter(report => {
    if (!searchTerm) return true;
    const searchLower = searchTerm.toLowerCase();
    return (
      reasonOf(report).toLowerCase().includes(searchLower) ||
      report.description?.toLowerCase().includes(searchLower) ||
      report.reportedBy?.name?.toLowerCase().includes(searchLower) ||
      report.reportedBy?.email?.toLowerCase().includes(searchLower)
    );
  });

  if (userRole !== 'admin') {
    return (
      <DashboardLayout>
        <div className="p-6">
          <p className="text-gray-600">Access Denied. Reports management is only available for admins.</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Reports Management</h1>
            <p className="mt-2 text-sm text-gray-500">Videos that people reported in the app</p>
          </div>
          <button
            onClick={fetchReports}
            disabled={loading}
            className="flex items-center space-x-2 px-4 py-2 rounded-lg border border-gray-300 hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {}
        <div className="rounded-lg bg-white shadow-sm border border-gray-200 p-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Search</label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search reports..."
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 pl-9 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as any);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
              >
                <option value="all">All Status</option>
                <option value="PENDING">Waiting</option>
                <option value="RESOLVED">Video removed</option>
                <option value="REJECTED">Video kept</option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                onClick={() => {
                  setStatusFilter('all');
                  setSearchTerm('');
                  setPage(1);
                }}
                className="w-full px-4 py-2 rounded-lg border border-gray-300 hover:bg-gray-50 text-sm font-medium text-gray-700 transition-colors"
              >
                Clear Filters
              </button>
            </div>
          </div>
        </div>

        {}
        <div className="rounded-lg bg-white shadow-sm border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary-600" />
            </div>
          ) : error ? (
            <div className="p-6 text-center">
              <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
              <p className="text-red-600 mb-2">{error}</p>
              <button
                onClick={fetchReports}
                className="text-sm text-primary-600 hover:text-primary-800 underline"
              >
                Retry
              </button>
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="p-12 text-center">
              <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600">No reports found</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr className="bg-inherit">
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">Reason</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">Description</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">Status</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">Reported By</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">Date</th>
                      {/* Stays in view when the table is wider than the screen. */}
                      <th className="sticky right-0 bg-inherit px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredReports.map((report) => (
                      <tr key={report.id || report._id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3 text-sm text-gray-900 max-w-xs truncate">
                          {reasonOf(report)}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600 max-w-md truncate">
                          {report.description || '-'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusBadge status={report.status} />
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">
                          {report.reportedBy?.name || report.reportedBy?.email || 'Unknown'}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">
                          {report.createdAt ? formatDate(report.createdAt) : '-'}
                        </td>
                        <td className="sticky right-0 bg-app-surface px-4 py-3 whitespace-nowrap">
                          <button
                            onClick={() => setSelected(report)}
                            className="text-primary-600 hover:text-primary-900 text-sm font-medium flex items-center space-x-1 transition-colors"
                          >
                            <Eye className="h-4 w-4" />
                            <span>{report.status === 'PENDING' ? 'Review' : 'View'}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {}
              {totalPages > 1 && (
                <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between">
                  <div className="text-sm text-gray-600">
                    Showing {((page - 1) * limit) + 1} to {Math.min(page * limit, total)} of {total} reports
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="px-3 py-1 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Previous
                    </button>
                    <button
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                      className="px-3 py-1 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {selected && (
        <ReportModal
          report={selected}
          onClose={() => setSelected(null)}
          onDecided={() => {
            setSelected(null);
            fetchReports();
          }}
        />
      )}
    </DashboardLayout>
  );
}
