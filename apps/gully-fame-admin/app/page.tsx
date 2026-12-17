'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Image as ImageIcon,
  Palette,
  HelpCircle,
  Music,
  Volume2,
  Smile,
  Sparkles,
  Camera,
  ChevronRight,
  Users,
  Trophy,
  Film,
  Coins,
  Building2,
  Radio,
  Banknote,
  Flag,
  ShieldAlert,
  Hourglass,
  CheckCircle2,
  ArrowUpRight,
  Plus,
  Megaphone,
  type LucideIcon,
} from 'lucide-react';
import { getQuickStats, getRecentActivity, type QuickStatsResponse, type RecentActivityResponse } from '@/lib/dashboardApi';
import { getUserRole } from '@/lib/auth';
import DashboardLayout from '@/components/DashboardLayout';
import StatCard from '@/components/StatCard';
import { getBanners } from '@/lib/bannerApi';
import { getCategories } from '@/lib/categoryApi';
import { getFaqs, listLibrary, type LibraryKind } from '@/lib/contentLibraryApi';
import { listFilters, listLenses } from '@/lib/editorApi';
import { getStoredAdmin } from '@/lib/authApi';
import { listWithdrawals } from '@/lib/financeApi';
import { getReports } from '@/lib/reportsApi';
import { listUserReports } from '@/lib/userReportsApi';
import { getCompetitions } from '@/lib/competitionApi';
import { formatNumber, formatTimeAgo, formatDate } from '@/lib/utils';

/* ---------------- App content tiles ---------------- */

interface Tile {
  key: string;
  title: string;
  tab: string;
  icon: LucideIcon;
  load: () => Promise<{ success: boolean; count: number }>;
}

const library = (kind: LibraryKind) => async () => {
  const r = await listLibrary(kind);
  return { success: r.success, count: r.data?.length ?? 0 };
};

const tiles: Tile[] = [
  {
    key: 'banners',
    title: 'Home banners',
    tab: 'banners',
    icon: ImageIcon,
    load: async () => {
      const r = await getBanners(1, 100);
      return { success: r.success, count: r.data?.total ?? r.data?.items.length ?? 0 };
    },
  },
  {
    key: 'categories',
    title: 'Categories',
    tab: 'categories',
    icon: Palette,
    load: async () => {
      const r = await getCategories(1, 100);
      return { success: r.success, count: r.data?.total ?? r.data?.items.length ?? 0 };
    },
  },
  {
    key: 'faqs',
    title: 'FAQs',
    tab: 'faqs',
    icon: HelpCircle,
    load: async () => {
      const r = await getFaqs(1, 100);
      return { success: r.success, count: r.data?.total ?? 0 };
    },
  },
  { key: 'music', title: 'Music tracks', tab: 'music', icon: Music, load: library('audio') },
  { key: 'soundfx', title: 'Sound effects', tab: 'soundfx', icon: Volume2, load: library('soundfx') },
  { key: 'stickers', title: 'Stickers', tab: 'stickers', icon: Smile, load: library('stickers') },
  {
    key: 'filters',
    title: 'Filters',
    tab: 'filters',
    icon: Sparkles,
    load: async () => {
      const r = await listFilters();
      return { success: r.success, count: r.data?.items.filter((f) => f.isActive && !f.legacy).length ?? 0 };
    },
  },
  {
    key: 'lenses',
    title: 'Camera lenses',
    tab: 'lenses',
    icon: Camera,
    load: async () => {
      const r = await listLenses();
      return { success: r.success, count: r.data?.items.filter((l) => l.isActive).length ?? 0 };
    },
  },
];

const PAGES: Array<[string, string]> = [
  ['branding', 'Logo & splash'],
  ['rules', 'Competition rules'],
  ['terms', 'Terms'],
  ['privacy', 'Privacy policy'],
  ['about', 'About us'],
  ['contact', 'Contact'],
];

/* ---------------- Needs attention ---------------- */

interface Queue {
  key: string;
  label: string;
  hint: string;
  href: string;
  icon: LucideIcon;
  count: number | null;
}

async function loadQueues(): Promise<Queue[]> {
  const [withdrawals, reelReports, userReports, pendingComps] = await Promise.all([
    listWithdrawals({ page: 1, limit: 1, status: 'PENDING' }),
    getReports({ status: 'open', page: 1, limit: 1 } as any),
    listUserReports({ status: 'open', page: 1, limit: 1 }),
    getCompetitions({ status: 'CREATED', page: 1, limit: 1 } as any),
  ]);
  const ws = withdrawals.success ? withdrawals.data?.summary : undefined;
  return [
    {
      key: 'comp',
      label: 'Competitions to approve',
      hint: 'Sponsor competitions waiting for review',
      href: '/competitions',
      icon: Hourglass,
      count: pendingComps.success ? pendingComps.data?.total ?? 0 : null,
    },
    {
      key: 'wd-pending',
      label: 'Withdrawals to review',
      hint: 'New payout requests',
      href: '/withdrawals',
      icon: Banknote,
      count: ws ? ws.pending ?? 0 : null,
    },
    {
      key: 'wd-approved',
      label: 'Approved, not yet paid',
      hint: 'Send the money, then mark as paid',
      href: '/withdrawals',
      icon: CheckCircle2,
      count: ws ? ws.approved ?? 0 : null,
    },
    {
      key: 'reel-reports',
      label: 'Open reel reports',
      hint: 'Reels flagged by the community',
      href: '/reports',
      icon: Flag,
      count: reelReports.success ? reelReports.data?.pagination?.total ?? 0 : null,
    },
    {
      key: 'user-reports',
      label: 'Open user reports',
      hint: 'Users, comments and chats',
      href: '/user-reports',
      icon: ShieldAlert,
      count: userReports.success ? (userReports.data as any)?.total ?? (userReports.data as any)?.pagination?.total ?? 0 : null,
    },
  ];
}

/* ---------------- Small pieces ---------------- */

function SectionCard({
  title,
  action,
  children,
  className = '',
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`card flex flex-col ${className}`}>
      <div className="card-header">
        <h2 className="card-title">{title}</h2>
        {action}
      </div>
      <div className="flex-1">{children}</div>
    </section>
  );
}

/** Makes a dashboard stat tile a link to its page. */
const TILE_LINK = 'block rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40';

function ViewAll({ href, label = 'View all' }: { href: string; label?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-primary-400">
      {label}
      <ArrowUpRight className="h-3.5 w-3.5" />
    </Link>
  );
}

const STATUS_TONE: Record<string, string> = {
  LIVE: 'bg-green-100 text-green-400',
  live: 'bg-green-100 text-green-400',
  UPCOMING: 'bg-blue-100 text-blue-400',
  APPROVED: 'bg-blue-100 text-blue-400',
  CREATED: 'bg-yellow-100 text-yellow-400',
  COMPLETED: 'bg-gray-100 text-gray-600',
  ENDED: 'bg-gray-100 text-gray-600',
  REJECTED: 'bg-red-100 text-red-400',
  CANCELLED: 'bg-red-100 text-red-400',
};
const statusLabel = (s: string) => (s === 'CREATED' ? 'Awaiting approval' : s.charAt(0) + s.slice(1).toLowerCase());

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} />;
}

/* ---------------- Page ---------------- */

export default function Dashboard() {
  const [role, setRole] = useState<'admin' | 'sponsor' | null>(null);
  const [name, setName] = useState('');
  const [stats, setStats] = useState<QuickStatsResponse | null>(null);
  const [activity, setActivity] = useState<RecentActivityResponse | null>(null);
  const [queues, setQueues] = useState<Queue[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [myComps, setMyComps] = useState<any[] | null>(null);

  useEffect(() => {
    const admin = getStoredAdmin();
    setName(admin?.name || (admin?.email ? admin.email.split('@')[0] : ''));
    const r = getUserRole();
    setRole(r);

    if (r === 'admin') {
      getQuickStats().then((res) => res.success && res.data && setStats(res.data));
      getRecentActivity().then((res) => res.success && res.data && setActivity(res.data));
      loadQueues().then(setQueues);
      tiles.forEach(async (t) => {
        const res = await t.load();
        setCounts((c) => ({ ...c, [t.key]: res.success ? res.count : -1 }));
      });
    } else {
      getCompetitions({ page: 1, limit: 8 } as any).then((res) => setMyComps(res.success ? res.data?.items ?? [] : []));
    }
  }, []);

  const tileCount = (key: string) => {
    const v = counts[key];
    if (v === undefined) return '…';
    return v < 0 ? '—' : v;
  };
  const openItems = queues?.reduce((n, q) => n + (q.count || 0), 0) ?? 0;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Hero */}
        <div className="relative overflow-hidden rounded-2xl border border-app-border bg-gradient-to-br from-[#221909] via-app-surface to-app-surface p-6 shadow-card sm:p-8">
          <div aria-hidden className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_right,black_10%,transparent_60%)]" />
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-primary-500/25 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-500/50 to-transparent" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-primary-500/25 bg-primary-500/10 px-2.5 py-0.5 text-xs font-medium text-primary-400">
                <span className="h-1.5 w-1.5 rounded-full bg-primary-500 shadow-[0_0_8px_rgba(236,154,21,0.9)]" />
                {greeting()}{name ? `, ${name}` : ''}
              </p>
              <h1 className="mt-3 text-2xl font-semibold tracking-tight text-gray-900 sm:text-[30px]">
                {role === 'sponsor' ? 'Your competitions' : 'Gully Fame at a glance'}
              </h1>
              <p className="mt-1.5 max-w-xl text-sm text-gray-500">
                {role === 'sponsor'
                  ? 'Create competitions, follow their entries and see who is leading.'
                  : queues === null
                  ? 'Checking what needs your attention…'
                  : openItems > 0
                  ? `${openItems} item${openItems === 1 ? '' : 's'} waiting for review across competitions, payouts and moderation.`
                  : 'All caught up. Nothing is waiting for review right now.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/competitions/create" className="btn btn-primary">
                <Plus className="h-4 w-4" /> New competition
              </Link>
              {role === 'admin' && (
                <Link href="/broadcasts" className="btn btn-secondary">
                  <Megaphone className="h-4 w-4" /> Send broadcast
                </Link>
              )}
            </div>
          </div>
        </div>

        {role === 'admin' && (
          <>
            {/* KPIs */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {stats ? (
                <>
                  <Link href="/users" className={TILE_LINK} aria-label="Open users">
                    <StatCard title="Users" value={formatNumber(stats.totalUsers)} icon={Users} color="blue" hint={stats.totalUsers.toLocaleString('en-IN') + ' accounts'} />
                  </Link>
                  <Link href="/competitions?status=LIVE" className={TILE_LINK} aria-label="Open live competitions">
                    <StatCard title="Live now" value={stats.activeCompetitions} icon={Radio} color="red" hint="Competitions running" />
                  </Link>
                  <Link href="/competitions" className={TILE_LINK} aria-label="Open competitions">
                    <StatCard title="Competitions" value={stats.totalCompetitions} icon={Trophy} color="primary" hint={activity ? `${activity.totalCompleted} completed` : 'All time'} />
                  </Link>
                  <Link href="/reels" className={TILE_LINK} aria-label="Browse reels">
                    <StatCard title="Reels" value={formatNumber(stats.totalReels)} icon={Film} color="purple" hint="Published" />
                  </Link>
                  <Link href="/tips" className={TILE_LINK} aria-label="Open tips and earnings">
                    <StatCard title="Coins tipped" value={formatNumber(stats.tipsGiven)} icon={Coins} color="yellow" hint="All time" />
                  </Link>
                  <Link href="/sponsors" className={TILE_LINK} aria-label="Open sponsors">
                    <StatCard title="Sponsors" value={stats.activeSponsors} icon={Building2} color="green" hint="Active accounts" />
                  </Link>
                </>
              ) : (
                Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="card p-4">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="mt-3 h-7 w-20" />
                    <Skeleton className="mt-2 h-2.5 w-24" />
                  </div>
                ))
              )}
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Needs attention */}
              <SectionCard title="Needs attention" className="lg:col-span-1">
                <ul className="divide-y divide-app-border">
                  {(queues ?? Array.from({ length: 5 }).map(() => null)).map((q, i) =>
                    q ? (
                      <li key={q.key}>
                        <Link href={q.href} className="group flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-white/[0.02]">
                          <div
                            className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg ${
                              q.count ? 'bg-primary-100 text-primary-500' : 'bg-app-hover text-gray-500'
                            }`}
                          >
                            <q.icon className="h-[18px] w-[18px]" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-gray-800">{q.label}</p>
                            <p className="truncate text-xs text-gray-500">{q.hint}</p>
                          </div>
                          <span
                            className={`min-w-[2rem] rounded-full px-2 py-0.5 text-center text-xs font-semibold tabular-nums ${
                              q.count === null ? 'text-gray-500' : q.count ? 'bg-primary-500 text-[#1a1206]' : 'bg-app-hover text-gray-500'
                            }`}
                          >
                            {q.count === null ? '—' : q.count}
                          </span>
                          <ChevronRight className="h-4 w-4 text-gray-400 transition-transform group-hover:translate-x-0.5" />
                        </Link>
                      </li>
                    ) : (
                      <li key={i} className="flex items-center gap-3 px-5 py-3.5">
                        <Skeleton className="h-9 w-9" />
                        <div className="flex-1 space-y-1.5">
                          <Skeleton className="h-3 w-32" />
                          <Skeleton className="h-2.5 w-40" />
                        </div>
                      </li>
                    )
                  )}
                </ul>
              </SectionCard>

              {/* Latest competitions */}
              <SectionCard title="Latest competitions" action={<ViewAll href="/competitions" />} className="lg:col-span-2">
                {!activity ? (
                  <div className="space-y-3 p-5">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <Skeleton key={i} className="h-10 w-full" />
                    ))}
                  </div>
                ) : activity.latestCompetitions.length === 0 ? (
                  <p className="px-5 py-10 text-center text-sm text-gray-500">No competitions yet.</p>
                ) : (
                  <ul className="divide-y divide-app-border">
                    {activity.latestCompetitions.map((c) => (
                      <li key={c._id}>
                        <Link href={`/competitions/${c._id}`} className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-white/[0.02]">
                          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-app-hover">
                            <Trophy className="h-4 w-4 text-primary-500" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-gray-800">{c.title}</p>
                            <p className="text-xs text-gray-500">
                              {formatDate(c.startDate)} – {formatDate(c.endDate)}
                            </p>
                          </div>
                          <span className={`badge ${STATUS_TONE[c.status] || 'bg-gray-100 text-gray-600'}`}>{statusLabel(c.status)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* New users */}
              <SectionCard title="New sign-ups" action={<ViewAll href="/users" />}>
                {!activity ? (
                  <div className="space-y-3 p-5">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <Skeleton key={i} className="h-9 w-full" />
                    ))}
                  </div>
                ) : activity.newUsers.length === 0 ? (
                  <p className="px-5 py-10 text-center text-sm text-gray-500">No users yet.</p>
                ) : (
                  <ul className="divide-y divide-app-border">
                    {activity.newUsers.map((u) => {
                      const full = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || 'User';
                      return (
                        <li key={u._id}>
                          <Link href={`/users/${u._id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-white/[0.02]">
                            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-400">
                              {full[0]?.toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-gray-800">{full}</p>
                              <p className="truncate text-xs text-gray-500">{u.email}</p>
                            </div>
                            <span className="whitespace-nowrap text-[11px] text-gray-500">{formatTimeAgo(u.createdAt)}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionCard>

              {/* App content */}
              <SectionCard title="App content" action={<ViewAll href="/app-content" label="Manage" />} className="lg:col-span-2">
                <div className="grid grid-cols-2 gap-px bg-app-border sm:grid-cols-4">
                  {tiles.map((t) => (
                    <Link
                      key={t.key}
                      href={`/app-content?tab=${t.tab}`}
                      className="group flex flex-col gap-3 bg-app-surface p-4 transition-colors hover:bg-app-raised"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-app-hover ring-1 ring-inset ring-white/5 transition-colors group-hover:bg-primary-500/15 group-hover:ring-primary-500/25">
                        <t.icon className="h-4 w-4 text-gray-500 transition-colors group-hover:text-primary-500" />
                      </span>
                      <div>
                        <p className="text-xl font-semibold text-gray-900 tabular-nums">{tileCount(t.key)}</p>
                        <p className="text-xs text-gray-500">{t.title}</p>
                      </div>
                    </Link>
                  ))}
                  <div className="flex flex-col justify-center gap-1.5 bg-app-surface p-4">
                    {PAGES.slice(0, 3).map(([tab, label]) => (
                      <Link key={tab} href={`/app-content?tab=${tab}`} className="truncate text-xs text-gray-500 hover:text-primary-400">
                        {label} →
                      </Link>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 border-t border-app-border px-5 py-3">
                  {PAGES.slice(3).map(([tab, label]) => (
                    <Link
                      key={tab}
                      href={`/app-content?tab=${tab}`}
                      className="rounded-full border border-app-border px-3 py-1 text-xs text-gray-600 transition-colors hover:border-primary-500 hover:text-primary-400"
                    >
                      {label}
                    </Link>
                  ))}
                </div>
              </SectionCard>
            </div>
          </>
        )}

        {role === 'sponsor' && (
          <SectionCard title="Recent competitions" action={<ViewAll href="/competitions" />}>
            {myComps === null ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : myComps.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <Trophy className="mx-auto h-8 w-8 text-gray-400" />
                <p className="mt-2 text-sm text-gray-500">You haven&apos;t created a competition yet.</p>
                <Link href="/competitions/create" className="btn btn-primary mt-4">
                  <Plus className="h-4 w-4" /> Create your first competition
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-app-border">
                {myComps.map((c) => (
                  <li key={c.id}>
                    <Link href={`/competitions/${c.id}`} className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-white/[0.02]">
                      <Trophy className="h-4 w-4 text-primary-500" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-gray-800">{c.title}</p>
                        <p className="text-xs text-gray-500">
                          {formatDate(c.startDate)} – {formatDate(c.endDate)}
                        </p>
                      </div>
                      <span className={`badge ${STATUS_TONE[c.status] || 'bg-gray-100 text-gray-600'}`}>{statusLabel(c.status)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        )}
      </div>
    </DashboardLayout>
  );
}
