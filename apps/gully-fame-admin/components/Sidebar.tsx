'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LogOut, X } from 'lucide-react';
import { UserRole } from '@/lib/types';
import { logoutAdmin, getStoredAdmin } from '@/lib/authApi';
import { hasAccess } from '@/lib/utils';
import { NAV_GROUPS, activeNavItem } from '@/lib/nav';
import { useMobileMenu } from './DashboardLayout';

export default function Sidebar({ userRole }: { userRole: UserRole }) {
  const pathname = usePathname();
  const active = activeNavItem(pathname);
  const { mobileMenuOpen, setMobileMenuOpen } = useMobileMenu();
  const [admin, setAdmin] = useState<{ name?: string; email?: string }>({});

  useEffect(() => {
    const data = getStoredAdmin();
    setAdmin({ name: data?.name, email: data?.email });
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname, setMobileMenuOpen]);

  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => hasAccess(i.roles, userRole)) })).filter(
    (g) => g.items.length > 0
  );
  const display = admin.name || admin.email || (userRole === 'admin' ? 'Admin' : 'Sponsor');
  const initial = (display.trim()[0] || 'A').toUpperCase();

  return (
    <>
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden" onClick={() => setMobileMenuOpen(false)} />
      )}
      <aside
        className={`${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        } fixed inset-y-0 left-0 z-50 flex w-[260px] flex-shrink-0 flex-col border-r border-app-border bg-app-sidebar bg-gradient-to-b from-[#0E1118] to-app-sidebar transition-transform duration-200 ease-out md:static md:translate-x-0`}
      >
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-app-border/70 px-4">
          <Link href="/" className="group flex items-center gap-3 rounded-lg px-1 py-1">
            <div className="relative">
              <div className="absolute inset-0 rounded-xl bg-primary-500/30 blur-md transition-opacity group-hover:opacity-100 opacity-60" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/gfi-logo.png"
                alt=""
                className="relative h-9 w-9 rounded-xl border border-white/10 bg-[#14110b] object-contain p-1"
              />
            </div>
            <div className="leading-tight">
              <p className="text-[15px] font-semibold tracking-tight text-gray-900">
                Gully<span className="text-primary-500">Fame</span>
              </p>
              <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-gray-400">
                {userRole === 'admin' ? 'Admin console' : 'Sponsor console'}
              </p>
            </div>
          </Link>
          <button
            aria-label="Close menu"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1.5 text-gray-500 hover:bg-app-hover hover:text-gray-900 md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="scrollbar-none flex-1 space-y-6 overflow-y-auto px-3 pb-4 pt-5">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-gray-400/80">{group.label}</p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.href === active?.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={item.description}
                      aria-current={isActive ? 'page' : undefined}
                      className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-all duration-150 ${
                        isActive
                          ? 'bg-gradient-to-r from-primary-500/[0.16] to-primary-500/[0.04] text-primary-400 shadow-[inset_0_0_0_1px_rgba(236,154,21,0.18)]'
                          : 'text-gray-600 hover:bg-white/[0.04] hover:text-gray-900'
                      }`}
                    >
                      {isActive && (
                        <span className="absolute -left-3 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-primary-500 shadow-[0_0_12px_rgba(236,154,21,0.8)]" />
                      )}
                      <span
                        className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md transition-colors ${
                          isActive ? 'bg-primary-500/20 text-primary-400' : 'text-gray-400 group-hover:bg-white/[0.04] group-hover:text-gray-700'
                        }`}
                      >
                        <Icon className="h-[17px] w-[17px]" />
                      </span>
                      <span className="truncate">{item.name}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Account */}
        <div className="border-t border-app-border p-3">
          <div className="flex items-center gap-3 rounded-xl border border-app-border bg-white/[0.02] p-2.5">
            <div className="relative flex-shrink-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-primary-400 to-primary-800 text-sm font-semibold text-[#1a1206] ring-2 ring-app-sidebar">
                {initial}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-green-400 ring-2 ring-app-sidebar" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-gray-900">{display}</p>
              <p className="truncate text-[11px] text-gray-500">{userRole === 'admin' ? 'Platform admin' : 'Sponsor'}</p>
            </div>
            <button
              onClick={logoutAdmin}
              title="Log out"
              aria-label="Log out"
              className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-red-100 hover:text-red-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
