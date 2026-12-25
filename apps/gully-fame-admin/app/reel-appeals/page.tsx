'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clapperboard,
  Clock,
  Gavel,
  Loader2,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  ShieldX,
  User as UserIcon,
  X,
} from 'lucide-react';
import DashboardLayout from '@/components/DashboardLayout';
import Pagination from '@/components/Pagination';
import PostLinkBox from '@/components/PostLinkBox';
import { notify, confirmDialog } from '@/components/Feedback';
import { getUserRole } from '@/lib/auth';
import { formatDate, formatNumber } from '@/lib/utils';
import { useBusyActions } from '@/lib/hooks';
import {
  decideReelAppeal,
  getReelAppeals,
  type AppealState,
  type AppealStatusFilter,
  type ReelAppeal,
  type ReelAppealsResponse,
} from '@/lib/reelAppealsApi';

const PAGE_SIZE = 20;

const TABS: Array<{ value: AppealStatusFilter; label: string; hint: string }> = [
  { value: 'pending', label: 'Pending review', hint: 'Creators appealed and are waiting for a decision (oldest first)' },
  { value: 'awaiting', label: 'Not appealed yet', hint: 'Removed reels still inside the appeal window' },
  { value: 'restored', label: 'Restored', hint: 'Reels put back after an appeal or a review' },
  { value: 'upheld', label: 'Upheld', hint: 'Appeals refused; the reel stays hidden for the 180 days the law requires, then it is deleted' },
  { value: 'all', label: 'All', hint: 'Every admin removal and its outcome' },
];

const STATE_BADGE: Record<AppealState, { label: string; className: string }> = {
  appealed: { label: 'Appeal pending', className: 'bg-yellow-100 text-yellow-400' },
  removed: { label: 'Removed, not appealed', className: 'bg-red-100 text-red-400' },
  restored: { label: 'Restored', className: 'bg-green-100 text-green-400' },
  upheld: { label: 'Removal upheld', className: 'bg-gray-100 text-gray-500' },
  expired: { label: 'Appeal window passed', className: 'bg-gray-100 text-gray-500' },
};

function StateBadge({ state }: { state: AppealState }) {
  const s = STATE_BADGE[state] ?? STATE_BADGE.removed;
  return <span className={`badge ${s.className}`}>{s.label}</span>;
}

function creatorName(a: ReelAppeal): string {
  const full = `${a.author?.firstName || ''} ${a.author?.lastName || ''}`.trim();
  return a.authorName || full || a.author?.username || a.author?.email || 'Unknown creator';
}

const when = (d: string | null) => (d ? formatDate(d) : '-');

function Thumb({ appeal, className }: { appeal: ReelAppeal; className: string }) {
  if (appeal.thumbnailUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={appeal.thumbnailUrl} alt="" loading="lazy" className={`${className} object-cover`} />;
  }
  return (
    <div className={`${className} flex items-center justify-center bg-app-raised`}>
      <Clapperboard className="h-6 w-6 text-gray-400/60" />
    </div>
  );
}

function AppealModal({ appeal, onClose, onDecided }: { appeal: ReelAppeal; onClose: () => void; onDecided: () => void }) {
  const [note, setNote] = useState('');
  const { run, isBusy } = useBusyActions();
  const canRestore = appeal.state === 'appealed' || appeal.state === 'removed';
  const canUphold = appeal.state === 'appealed';
  const busy = isBusy('restore') || isBusy('uphold');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const decide = async (action: 'restore' | 'uphold') => {
    const ok = await confirmDialog(
      action === 'restore'
        ? 'Restore this reel? It goes back on the creator’s profile and in feeds exactly as it was, and the creator is notified.'
        : 'Keep this reel removed? The decision is final and the creator is notified. The reel stays hidden for the 180 days the law requires, then it is deleted.',
      action === 'restore'
        ? { title: 'Restore reel', confirmLabel: 'Restore reel' }
        : { title: 'Uphold removal', confirmLabel: 'Keep removed', danger: true }
    );
    if (!ok) return;
    await run(action, async () => {
      const result = await decideReelAppeal(appeal.reelId, action, note);
      if (result.success) {
        notify.success(action === 'restore' ? 'Reel restored' : 'Removal upheld');
        onDecided();
      } else {
        notify.error(result.message || 'Failed to save the decision');
      }
    });
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Appeal details"
        className="card flex max-h-[92vh] w-full max-w-4xl animate-scale-in flex-col overflow-hidden md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-center bg-black md:w-[42%]">
          {appeal.videoUrl ? (
            <video
              key={appeal.reelId}
              controls
              playsInline
              preload="metadata"
              poster={appeal.thumbnailUrl || undefined}
              src={appeal.videoUrl}
              className="max-h-[45vh] w-full bg-black object-contain md:max-h-[92vh]"
            />
          ) : (
            <div className="flex aspect-[9/16] max-h-[45vh] w-full items-center justify-center p-6 text-center text-sm text-gray-500">
              Video deleted (the removal is final)
            </div>
          )}
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="card-header">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-900">{creatorName(appeal)}</p>
              <p className="truncate text-xs text-gray-500">
                {appeal.author?.username ? `@${appeal.author.username}` : appeal.author?.email || ''}
              </p>
            </div>
            <button type="button" aria-label="Close" onClick={onClose} className="btn btn-ghost btn-sm">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            <div className="flex flex-wrap items-center gap-2">
              <StateBadge state={appeal.state} />
              <span className="flex items-center gap-1 text-xs text-gray-500">
                <Calendar className="h-3.5 w-3.5" />
                Removed {when(appeal.removedAt)}
              </span>
            </div>

            <div>
              <p className="label">Caption</p>
              <p className="whitespace-pre-wrap break-words text-sm text-gray-800">
                {appeal.caption || <span className="italic text-gray-400">No caption</span>}
              </p>
            </div>

            <PostLinkBox link={appeal.ctaLink} />

            <div className="rounded-lg border border-red-200 bg-red-100 p-3">
              <p className="mb-1 text-xs font-semibold text-red-400">Removal reason</p>
              <p className="whitespace-pre-wrap break-words text-sm text-red-400">{appeal.reason || 'No reason recorded'}</p>
            </div>

            {appeal.appealMessage ? (
              <div className="rounded-lg border border-yellow-200 bg-yellow-100 p-3">
                <p className="mb-1 text-xs font-semibold text-yellow-400">Creator&apos;s appeal · {when(appeal.appealedAt)}</p>
                <p className="whitespace-pre-wrap break-words text-sm text-gray-800">{appeal.appealMessage}</p>
              </div>
            ) : appeal.state === 'removed' ? (
              <p className="text-xs text-gray-500">
                The creator hasn&apos;t appealed yet and can do so until {when(appeal.purgeAfter)}. After that the removal is final.
              </p>
            ) : null}

            {appeal.filesDeletedOn && (
              <p className="text-xs text-gray-500">
                The law requires us to keep removed videos for 180 days. This one is hidden from everyone except admins and
                is deleted on {when(appeal.filesDeletedOn)}
                {appeal.state === 'removed' ? ', unless it is restored' : ''}.
              </p>
            )}

            {appeal.decidedAt && (
              <div className="rounded-lg border border-app-border bg-white/[0.02] p-3">
                <p className="mb-1 text-xs font-semibold text-gray-600">Decision · {when(appeal.decidedAt)}</p>
                <p className="whitespace-pre-wrap break-words text-sm text-gray-800">
                  {appeal.decisionNote || <span className="italic text-gray-400">No note</span>}
                </p>
              </div>
            )}

            {appeal.authorId && (
              <Link href={`/users/${appeal.authorId}`} className="btn btn-secondary w-full">
                <UserIcon className="h-4 w-4" />
                View creator profile
              </Link>
            )}

            {(canRestore || canUphold) && (
              <div className="space-y-3 border-t border-app-border pt-4">
                <div>
                  <label htmlFor="decision-note" className="label">
                    Note to the creator (optional, sent with the decision)
                  </label>
                  <textarea
                    id="decision-note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    maxLength={500}
                    placeholder="e.g. We checked again and the reel follows our guidelines."
                    className="input resize-none"
                    disabled={busy}
                  />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  {canRestore && (
                    <button type="button" onClick={() => decide('restore')} disabled={busy} className="btn btn-primary flex-1">
                      {isBusy('restore') ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                      Restore reel
                    </button>
                  )}
                  {canUphold && (
                    <button type="button" onClick={() => decide('uphold')} disabled={busy} className="btn btn-danger flex-1">
                      {isBusy('uphold') ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldX className="h-4 w-4" />}
                      Keep removed
                    </button>
                  )}
                </div>
                {!canUphold && (
                  <p className="text-xs text-gray-500">
                    &quot;Keep removed&quot; becomes available once the creator appeals. Restore now if this removal was a mistake.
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

export default function ReelAppealsPage() {
  const userRole = getUserRole();
  const [data, setData] = useState<ReelAppealsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<AppealStatusFilter>('pending');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ReelAppeal | null>(null);
  // Only the newest request may update state (tab/page changes can overlap).
  const latestRequest = useRef(0);

  const fetchAppeals = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    setError(null);
    try {
      const result = await getReelAppeals({ status, page, limit: PAGE_SIZE });
      if (requestId !== latestRequest.current) return;
      if (result.success && result.data) {
        setData(result.data);
      } else {
        setError(result.message || 'Failed to load appeals');
        setData(null);
      }
    } catch (err: any) {
      if (requestId !== latestRequest.current) return;
      setError(err?.message || 'Failed to load appeals');
      setData(null);
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [status, page]);

  useEffect(() => {
    if (userRole === 'admin') fetchAppeals();
  }, [fetchAppeals, userRole]);

  if (userRole !== 'admin') {
    return (
      <DashboardLayout>
        <div className="p-6">
          <p className="text-gray-600">Access Denied. Appeals are only available for platform admins.</p>
        </div>
      </DashboardLayout>
    );
  }

  const items = data?.items ?? [];
  const summary = data?.summary;
  const pagination = data?.pagination;
  const activeTab = TABS.find((t) => t.value === status) ?? TABS[0];
  const tabCount = (v: AppealStatusFilter) =>
    v === 'pending' ? summary?.pending : v === 'awaiting' ? summary?.awaiting : undefined;

  return (
    <DashboardLayout>
      <div className="space-y-6 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Reel Appeals</h1>
            <p className="mt-1 text-sm text-gray-500">Creators asking to restore reels an admin removed</p>
            {summary && (
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="badge bg-yellow-100 text-yellow-400">Pending review {formatNumber(summary.pending)}</span>
                <span className="badge bg-red-100 text-red-400">Not appealed yet {formatNumber(summary.awaiting)}</span>
              </div>
            )}
          </div>
          <button type="button" onClick={fetchAppeals} disabled={loading} className="btn btn-secondary">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="card p-2">
          <div role="tablist" aria-label="Appeal status" className="flex flex-wrap gap-1">
            {TABS.map((t) => {
              const count = tabCount(t.value);
              const active = t.value === status;
              return (
                <button
                  key={t.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStatus(t.value);
                    setPage(1);
                  }}
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-ghost'}`}
                >
                  {t.label}
                  {count ? <span className="ml-1 rounded-full bg-black/20 px-1.5 text-[11px] tabular-nums">{count}</span> : null}
                </button>
              );
            })}
          </div>
          <p className="px-2 pb-1 pt-2 text-xs text-gray-500">{activeTab.hint}</p>
        </div>

        {loading && !data ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="card flex gap-4 p-4">
                <div className="skeleton h-24 w-16 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-3 w-1/3 rounded" />
                  <div className="skeleton h-3 w-2/3 rounded" />
                  <div className="skeleton h-3 w-1/2 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="card p-10 text-center">
            <AlertCircle className="mx-auto mb-4 h-12 w-12 text-red-400" />
            <p className="mb-2 text-red-400">{error}</p>
            <button type="button" onClick={fetchAppeals} className="btn btn-secondary btn-sm">Retry</button>
          </div>
        ) : items.length === 0 ? (
          <div className="card p-12 text-center">
            {status === 'pending' ? (
              <>
                <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-green-400" />
                <p className="text-gray-600">No appeals waiting for review</p>
              </>
            ) : (
              <>
                <Gavel className="mx-auto mb-4 h-12 w-12 text-gray-400" />
                <p className="text-gray-600">Nothing here</p>
              </>
            )}
          </div>
        ) : (
          <div className={`space-y-3 ${loading ? 'opacity-60' : ''}`}>
            {items.map((a) => (
              <button
                key={a.reelId}
                type="button"
                onClick={() => setSelected(a)}
                className="card card-interactive flex w-full gap-4 p-4 text-left focus:outline-none focus:ring-2 focus:ring-primary-500/40"
              >
                <Thumb appeal={a} className="h-24 w-16 flex-shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StateBadge state={a.state} />
                    <span className="truncate text-sm font-medium text-gray-900">{creatorName(a)}</span>
                  </div>
                  <p className="line-clamp-1 text-xs text-gray-600">{a.caption || <span className="italic text-gray-400">No caption</span>}</p>
                  <p className="line-clamp-1 text-xs text-red-400">Reason: {a.reason || 'No reason recorded'}</p>
                  {a.appealMessage && (
                    <p className="flex items-start gap-1 text-xs text-gray-800">
                      <MessageSquareText className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-yellow-400" />
                      <span className="line-clamp-2">{a.appealMessage}</span>
                    </p>
                  )}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-500 tabular-nums">
                    <span>Removed {when(a.removedAt)}</span>
                    {a.appealedAt && <span>Appealed {when(a.appealedAt)}</span>}
                    {a.decidedAt && <span>Decided {when(a.decidedAt)}</span>}
                    {a.state === 'removed' && a.purgeAfter && (
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        Appeal window ends {when(a.purgeAfter)}
                      </span>
                    )}
                  </div>
                </div>
                <span className="hidden self-center text-xs font-medium text-primary-400 sm:block">
                  {a.state === 'appealed' ? 'Review' : 'View'}
                </span>
              </button>
            ))}
          </div>
        )}

        {pagination && (
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            pageSize={pagination.limit}
            onPageChange={setPage}
            disabled={loading}
          />
        )}
      </div>

      {selected && (
        <AppealModal
          appeal={selected}
          onClose={() => setSelected(null)}
          onDecided={() => {
            setSelected(null);
            fetchAppeals();
          }}
        />
      )}
    </DashboardLayout>
  );
}
