'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Calendar,
  Clapperboard,
  Coins,
  ExternalLink,
  Heart,
  Loader2,
  MessageCircle,
  Music2,
  Play,
  RefreshCw,
  Search,
  Share2,
  Bookmark,
  ThumbsUp,
  Trash2,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import DashboardLayout from '@/components/DashboardLayout';
import Pagination from '@/components/Pagination';
import PostLinkBox from '@/components/PostLinkBox';
import { notify, confirmDialog } from '@/components/Feedback';
import { getUserRole } from '@/lib/auth';
import { formatDate, formatNumber } from '@/lib/utils';
import { useBusyActions, useDebouncedValue } from '@/lib/hooks';
import { linkHost } from '@/lib/postLink';
import {
  getAdminReels,
  removeAdminReel,
  type AdminReel,
  type AdminReelsResponse,
  type ReelSort,
  type ReelStatusFilter,
} from '@/lib/reelsApi';

const PAGE_SIZE = 24;

const STATUS_OPTIONS: Array<{ value: ReelStatusFilter; label: string }> = [
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Drafts' },
  { value: 'removed', label: 'Removed' },
  { value: 'all', label: 'All' },
];

const SORT_OPTIONS: Array<{ value: ReelSort; label: string }> = [
  { value: 'recent', label: 'Newest' },
  { value: 'likes', label: 'Most liked' },
  { value: 'votes', label: 'Most voted' },
  { value: 'comments', label: 'Most commented' },
];

function creatorName(reel: AdminReel): string {
  const a = reel.author;
  const full = `${a?.firstName || ''} ${a?.lastName || ''}`.trim();
  return reel.authorName || full || a?.username || a?.email || 'Unknown creator';
}

function isRemoved(reel: AdminReel): boolean {
  return reel.isDeleted || reel.status === 'removed';
}

function reelDate(reel: AdminReel): string {
  const d = reel.publishedAt || reel.createdAt;
  return d ? formatDate(d) : '-';
}

function Avatar({ reel, size = 'h-6 w-6' }: { reel: AdminReel; size?: string }) {
  const name = creatorName(reel);
  const src = reel.author?.profileImage;
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={`${size} flex-shrink-0 rounded-full object-cover ring-1 ring-white/10`} />;
  }
  return (
    <span
      className={`${size} flex flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary-400 to-primary-800 text-[10px] font-semibold text-[#1a1206]`}
    >
      {(name.trim()[0] || '?').toUpperCase()}
    </span>
  );
}

function StatusBadge({ reel }: { reel: AdminReel }) {
  if (isRemoved(reel)) return <span className="badge bg-red-100 text-red-400">Removed</span>;
  if (reel.status === 'draft') return <span className="badge bg-yellow-100 text-yellow-400">Draft</span>;
  return <span className="badge bg-green-100 text-green-400">Published</span>;
}

function ReelCard({ reel, onOpen }: { reel: AdminReel; onOpen: () => void }) {
  const removed = isRemoved(reel);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="card card-interactive group flex flex-col overflow-hidden text-left focus:outline-none focus:ring-2 focus:ring-primary-500/40"
    >
      <div className="relative aspect-[9/16] w-full overflow-hidden bg-app-raised">
        {reel.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={reel.thumbnailUrl}
            alt=""
            loading="lazy"
            className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${removed ? 'opacity-40 grayscale' : ''}`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-white/[0.04] to-transparent">
            <Clapperboard className="h-10 w-10 text-gray-400/60" />
          </div>
        )}
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-transform group-hover:scale-110">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </span>
        <span className="absolute left-2 top-2">
          <StatusBadge reel={reel} />
        </span>
        {reel.competitionTitle && (
          <span className="absolute bottom-2 left-2 right-2 truncate rounded-md bg-black/60 px-2 py-1 text-[11px] text-white backdrop-blur-sm">
            <Trophy className="mr-1 inline h-3 w-3 text-primary-400" />
            {reel.competitionTitle}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar reel={reel} />
          <span className="truncate text-xs font-medium text-gray-800">{creatorName(reel)}</span>
        </div>
        <p className="line-clamp-2 min-h-[2.5em] text-xs text-gray-600">{reel.caption || <span className="italic text-gray-400">No caption</span>}</p>
        {reel.ctaLink && (
          <p className="flex items-center gap-1 text-[11px] text-blue-400" title={`Link button: ${reel.ctaLink.url}`}>
            <ExternalLink className="h-3 w-3 flex-shrink-0" />
            <span className="truncate">{linkHost(reel.ctaLink.url)}</span>
          </p>
        )}
        {removed && reel.deleteReason && (
          <p className="line-clamp-2 text-[11px] text-red-400">Reason: {reel.deleteReason}</p>
        )}
        <div className="mt-auto flex items-center justify-between gap-2 text-[11px] text-gray-500 tabular-nums">
          <span className="flex items-center gap-2.5">
            <span className="flex items-center gap-1" title="Likes"><Heart className="h-3 w-3" />{formatNumber(reel.stats.likes)}</span>
            <span className="flex items-center gap-1" title="Votes"><ThumbsUp className="h-3 w-3" />{formatNumber(reel.stats.votes)}</span>
            <span className="flex items-center gap-1" title="Comments"><MessageCircle className="h-3 w-3" />{formatNumber(reel.stats.comments)}</span>
          </span>
          <span className="truncate">{reelDate(reel)}</span>
        </div>
      </div>
    </button>
  );
}

function ReelModal({
  reel,
  onClose,
  onRemoved,
}: {
  reel: AdminReel;
  onClose: () => void;
  onRemoved: () => void;
}) {
  const [reason, setReason] = useState('');
  const { run, isBusy } = useBusyActions();
  const removed = isRemoved(reel);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleRemove = async () => {
    const why = reason.trim();
    const ok = await confirmDialog(
      `The reel disappears from the app, and the creator can appeal. ${why ? `The creator gets this reason: "${why}"` : 'The creator is told that it was removed, without a reason.'}`,
      { title: 'Remove this reel?', confirmLabel: 'Remove reel', danger: true }
    );
    if (!ok) return;
    await run('remove', async () => {
      const result = await removeAdminReel(reel.id, why);
      if (result.success) {
        notify.success('Reel removed');
        onRemoved();
      } else {
        notify.error(result.message || 'Failed to remove reel');
      }
    });
  };

  const stats: Array<{ label: string; value: number; icon: typeof Heart }> = [
    { label: 'Likes', value: reel.stats.likes, icon: Heart },
    { label: 'Votes', value: reel.stats.votes, icon: ThumbsUp },
    { label: 'Comments', value: reel.stats.comments, icon: MessageCircle },
    { label: 'Shares', value: reel.stats.shares, icon: Share2 },
    { label: 'Saves', value: reel.stats.saves, icon: Bookmark },
    { label: 'Tips', value: reel.stats.tips, icon: Coins },
  ];

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Reel details"
        className="card flex max-h-[92vh] w-full max-w-4xl animate-scale-in flex-col overflow-hidden md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-center bg-black md:w-[46%]">
          {reel.videoUrl ? (
            <video
              key={reel.id}
              controls
              playsInline
              preload="metadata"
              poster={reel.thumbnailUrl || undefined}
              src={reel.videoUrl}
              className="max-h-[50vh] w-full bg-black object-contain md:max-h-[92vh]"
            />
          ) : (
            <div className="flex aspect-[9/16] max-h-[50vh] w-full items-center justify-center text-sm text-gray-500">No video file</div>
          )}
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="card-header">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar reel={reel} size="h-9 w-9" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-gray-900">{creatorName(reel)}</p>
                <p className="truncate text-xs text-gray-500">
                  {reel.author?.username ? `@${reel.author.username}` : reel.author?.email || ''}
                </p>
              </div>
            </div>
            <button type="button" aria-label="Close" onClick={onClose} className="btn btn-ghost btn-sm">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge reel={reel} />
              <span className="flex items-center gap-1 text-xs text-gray-500">
                <Calendar className="h-3.5 w-3.5" />
                {reelDate(reel)}
              </span>
              {reel.competitionTitle && (
                <span className="badge bg-primary-100 text-primary-400">
                  <Trophy className="h-3 w-3" />
                  {reel.competitionTitle}
                </span>
              )}
              {reel.madeWithAi && <span className="badge bg-blue-100 text-blue-400">Made with AI</span>}
              {reel.music.name && (
                <span className="badge bg-purple-100 text-purple-400">
                  <Music2 className="h-3 w-3" />
                  {reel.music.name}
                </span>
              )}
            </div>

            {removed && (
              <div className="rounded-lg border border-red-200 bg-red-100 p-3 text-xs text-red-400">
                Removed{reel.deletedByRole ? ` by ${reel.deletedByRole}` : ''}
                {reel.deletedAt ? ` on ${formatDate(reel.deletedAt)}` : ''}
                {reel.deleteReason ? `. Reason: ${reel.deleteReason}` : '.'}
              </div>
            )}

            <div>
              <p className="label">Caption</p>
              <p className="whitespace-pre-wrap break-words text-sm text-gray-800">
                {reel.caption || <span className="italic text-gray-400">No caption</span>}
              </p>
            </div>

            <PostLinkBox link={reel.ctaLink} />

            <div className="grid grid-cols-3 gap-2">
              {stats.map(({ label, value, icon: Icon }) => (
                <div key={label} className="rounded-lg border border-app-border bg-white/[0.02] p-2.5">
                  <p className="flex items-center gap-1 text-[11px] text-gray-500">
                    <Icon className="h-3 w-3" />
                    {label}
                  </p>
                  <p className="mt-0.5 text-base font-semibold text-gray-900 tabular-nums">{formatNumber(value)}</p>
                </div>
              ))}
            </div>

            {reel.authorId && (
              <Link href={`/users/${reel.authorId}`} className="btn btn-secondary w-full">
                <UserIcon className="h-4 w-4" />
                View creator profile
              </Link>
            )}

            {!removed && (
              <div className="space-y-2 border-t border-app-border pt-4">
                <label htmlFor="remove-reason" className="label">
                  Reason for removal (optional, the creator gets this text)
                </label>
                <textarea
                  id="remove-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  maxLength={300}
                  placeholder="e.g. Violates community guidelines"
                  className="input resize-none"
                />
                <button type="button" onClick={handleRemove} disabled={isBusy('remove')} className="btn btn-danger w-full">
                  {isBusy('remove') ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  Remove reel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ReelsPage() {
  const userRole = getUserRole();
  const [data, setData] = useState<AdminReelsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ReelStatusFilter>('published');
  const [sort, setSort] = useState<ReelSort>('recent');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AdminReel | null>(null);
  const debouncedSearch = useDebouncedValue(search, 400);
  // Only the newest request may update state (typing/filtering can overlap requests).
  const latestRequest = useRef(0);

  const fetchReels = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    setError(null);
    try {
      const result = await getAdminReels({ page, limit: PAGE_SIZE, q: debouncedSearch, status, sort });
      if (requestId !== latestRequest.current) return;
      if (result.success && result.data) {
        setData(result.data);
      } else {
        setError(result.message || 'Failed to load reels');
        setData(null);
      }
    } catch (err: any) {
      if (requestId !== latestRequest.current) return;
      setError(err?.message || 'Failed to load reels');
      setData(null);
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [page, debouncedSearch, status, sort]);

  useEffect(() => {
    if (userRole === 'admin') fetchReels();
  }, [fetchReels, userRole]);

  if (userRole !== 'admin') {
    return (
      <DashboardLayout>
        <div className="p-6">
          <p className="text-gray-600">Access Denied. Reels are only available for platform admins.</p>
        </div>
      </DashboardLayout>
    );
  }

  const items = data?.items ?? [];
  const summary = data?.summary;
  const pagination = data?.pagination;

  return (
    <DashboardLayout>
      <div className="space-y-6 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Reels</h1>
            <p className="mt-1 text-sm text-gray-500">Browse and watch every reel</p>
            {summary && (
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="badge bg-green-100 text-green-400">Published {formatNumber(summary.published)}</span>
                <span className="badge bg-yellow-100 text-yellow-400">Drafts {formatNumber(summary.drafts)}</span>
                <span className="badge bg-red-100 text-red-400">Removed {formatNumber(summary.removed)}</span>
              </div>
            )}
          </div>
          <button type="button" onClick={fetchReels} disabled={loading} className="btn btn-secondary">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="card p-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="md:col-span-2">
              <label htmlFor="reels-search" className="label">Search</label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  id="reels-search"
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Caption, creator name, username or email"
                  className="input pl-9"
                />
              </div>
            </div>
            <div>
              <label htmlFor="reels-status" className="label">Status</label>
              <select
                id="reels-status"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as ReelStatusFilter);
                  setPage(1);
                }}
                className="input"
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="reels-sort" className="label">Sort</label>
              <select
                id="reels-sort"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as ReelSort);
                  setPage(1);
                }}
                className="input"
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {loading && !data ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="card overflow-hidden">
                <div className="skeleton aspect-[9/16] w-full" />
                <div className="space-y-2 p-3">
                  <div className="skeleton h-3 w-2/3 rounded" />
                  <div className="skeleton h-3 w-full rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="card p-10 text-center">
            <AlertCircle className="mx-auto mb-4 h-12 w-12 text-red-400" />
            <p className="mb-2 text-red-400">{error}</p>
            <button type="button" onClick={fetchReels} className="btn btn-secondary btn-sm">Retry</button>
          </div>
        ) : items.length === 0 ? (
          <div className="card p-12 text-center">
            <Clapperboard className="mx-auto mb-4 h-12 w-12 text-gray-400" />
            <p className="text-gray-600">No reels found</p>
          </div>
        ) : (
          <div className={`grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 ${loading ? 'opacity-60' : ''}`}>
            {items.map((reel) => (
              <ReelCard key={reel.id} reel={reel} onOpen={() => setSelected(reel)} />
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
        <ReelModal
          reel={selected}
          onClose={() => setSelected(null)}
          onRemoved={() => {
            setSelected(null);
            fetchReels();
          }}
        />
      )}
    </DashboardLayout>
  );
}
