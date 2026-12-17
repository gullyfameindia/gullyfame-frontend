import {
  LayoutDashboard,
  Trophy,
  Users,
  Coins,
  Flag,
  FileText,
  Building2,
  ShieldAlert,
  Wallet,
  Gift,
  Megaphone,
  Banknote,
  Settings,
  Clapperboard,
  Gavel,
  type LucideIcon,
} from 'lucide-react';
import type { UserRole } from './types';

/** One place for the panel's navigation: the sidebar draws it, the header takes titles from it. */
export interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  roles: UserRole[];
  description: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { name: 'Dashboard', href: '/', icon: LayoutDashboard, roles: ['admin', 'sponsor'], description: 'Platform health at a glance' },
    ],
  },
  {
    label: 'Competitions',
    items: [
      { name: 'Competitions', href: '/competitions', icon: Trophy, roles: ['admin', 'sponsor'], description: 'Create, approve and run battles' },
      { name: 'Sponsors', href: '/sponsors', icon: Building2, roles: ['admin'], description: 'Sponsor accounts and their competitions' },
    ],
  },
  {
    label: 'Community',
    items: [
      { name: 'Users', href: '/users', icon: Users, roles: ['admin'], description: 'Accounts, KYC and access' },
      { name: 'Reels', href: '/reels', icon: Clapperboard, roles: ['admin'], description: 'Browse and watch every reel' },
      { name: 'Reel Appeals', href: '/reel-appeals', icon: Gavel, roles: ['admin'], description: 'Creators asking to restore removed reels' },
      { name: 'Reel Reports', href: '/reports', icon: Flag, roles: ['admin'], description: 'Reels flagged by the community' },
      { name: 'User Reports', href: '/user-reports', icon: ShieldAlert, roles: ['admin'], description: 'Reported users, comments and chats' },
    ],
  },
  {
    label: 'Money',
    items: [
      { name: 'Tips & Earnings', href: '/tips', icon: Coins, roles: ['admin'], description: 'Coin movement and top earners' },
      { name: 'Wallets', href: '/wallets', icon: Wallet, roles: ['admin'], description: 'User coin balances' },
      { name: 'Withdrawals', href: '/withdrawals', icon: Banknote, roles: ['admin'], description: 'Review and pay out requests' },
      { name: 'Referrals', href: '/referrals', icon: Gift, roles: ['admin'], description: 'Invite-a-friend rewards' },
    ],
  },
  {
    label: 'Engage',
    items: [
      { name: 'Broadcasts', href: '/broadcasts', icon: Megaphone, roles: ['admin'], description: 'Push notifications to users' },
      { name: 'App Content', href: '/app-content', icon: FileText, roles: ['admin'], description: 'Banners, categories, media, legal pages' },
    ],
  },
  {
    label: 'Platform',
    items: [
      { name: 'Settings', href: '/settings', icon: Settings, roles: ['admin'], description: 'Maintenance, app versions, feature switches and limits' },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

const SUB_PAGES: Array<[RegExp, string]> = [
  [/^\/competitions\/create$/, 'Create competition'],
  [/^\/competitions\/[^/]+\/edit$/, 'Edit competition'],
  [/^\/competitions\/[^/]+\/participants$/, 'Participants'],
  [/^\/competitions\/[^/]+\/leaderboard$/, 'Leaderboard'],
  [/^\/competitions\/[^/]+$/, 'Competition details'],
  [/^\/users\/[^/]+\/kyc$/, 'KYC review'],
  [/^\/users\/[^/]+$/, 'User details'],
];

/** The nav item a path belongs to (most specific match), so nested pages keep their parent active. */
export function activeNavItem(pathname: string): NavItem | undefined {
  return NAV_ITEMS.filter((i) => pathname === i.href || (i.href !== '/' && pathname.startsWith(i.href + '/'))).sort(
    (a, b) => b.href.length - a.href.length
  )[0];
}

/** Breadcrumb for the header: section, then the sub-page when there is one. */
export function breadcrumbFor(pathname: string): { section?: NavItem; page?: string } {
  const section = activeNavItem(pathname);
  const sub = SUB_PAGES.find(([rx]) => rx.test(pathname));
  return { section, page: sub && section && pathname !== section.href ? sub[1] : undefined };
}
