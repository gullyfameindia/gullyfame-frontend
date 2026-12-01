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
        } fixed inset-y-0 left-0 z-50 flex w-64 flex-shrink-0 flex-col border-r border-app-border bg-app-sidebar transition-transform duration-200 ease-out md:static md:translate-x-0`}
      >
        {/* Brand */}
        <div className="flex h-16 items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/gfi-logo.png" alt="" className="h-8 w-8 rounded-lg object-contain" />
            <div className="leading-tight">
              <p className="text-[15px] font-semibold tracking-tight text-gray-900">
                Gully<span className="text-primary-500">Fame</span>
              </p>
              <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-gray-400">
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
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-2">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-400">{group.label}</p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.href === active?.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActive ? 'page' : undefined}
                      className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                        isActive ? 'bg-primary-100 text-primary-400' : 'text-gray-600 hover:bg-app-hover hover:text-gray-900'
                      }`}
                    >
                      {isActive && <span className="absolute -left-3 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-primary-500" />}
                      <Icon className={`h-[18px] w-[18px] flex-shrink-0 ${isActive ? 'text-primary-500' : 'text-gray-400 group-hover:text-gray-700'}`} />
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
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary-400 to-primary-800 text-sm font-semibold text-[#1a1206]">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-gray-900">{display}</p>
              <p className="truncate text-[11px] text-gray-500">{userRole === 'admin' ? 'Platform admin' : 'Sponsor'}</p>
            </div>
            <button
              onClick={logoutAdmin}
              title="Log out"
              aria-label="Log out"
              className="rounded-md p-2 text-gray-500 transition-colors hover:bg-red-100 hover:text-red-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
