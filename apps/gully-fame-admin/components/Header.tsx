'use client';

import Link from 'next/link';
import { CalendarDays, ChevronRight, Menu, Plus } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useMobileMenu } from './DashboardLayout';
import { breadcrumbFor } from '@/lib/nav';

export default function Header() {
  const { setMobileMenuOpen } = useMobileMenu();
  const pathname = usePathname();
  const { section, page } = breadcrumbFor(pathname);
  const title = page || section?.name || 'Dashboard';
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-app-border/80 bg-app-bg/70 px-4 backdrop-blur-xl backdrop-saturate-150 sm:px-6 lg:px-8">
      <button
        aria-label="Open menu"
        onClick={() => setMobileMenuOpen(true)}
        className="-ml-1 rounded-md p-2 text-gray-600 hover:bg-app-hover hover:text-gray-900 md:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>

      <div className="flex min-w-0 flex-1 flex-col justify-center">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
        <Link href="/" className="hidden text-gray-500 hover:text-gray-800 sm:inline">
          Console
        </Link>
        {section && section.href !== '/' && (
          <>
            <ChevronRight className="hidden h-3.5 w-3.5 text-gray-400 sm:block" />
            {page ? (
              <Link href={section.href} className="truncate text-gray-500 hover:text-gray-800">
                {section.name}
              </Link>
            ) : (
              <span className="truncate font-medium text-gray-900">{section.name}</span>
            )}
          </>
        )}
        {(!section || section.href === '/') && (
          <>
            <ChevronRight className="hidden h-3.5 w-3.5 text-gray-400 sm:block" />
            <span className="truncate font-medium text-gray-900">{title}</span>
          </>
        )}
        {page && (
          <>
            <ChevronRight className="h-3.5 w-3.5 flex-shrink-0 text-gray-400" />
            <span className="truncate font-medium text-gray-900">{page}</span>
          </>
        )}
      </nav>
      {section?.description && !page && (
        <p className="hidden truncate text-[11px] text-gray-500 lg:block">{section.description}</p>
      )}
      </div>

      <div
        className="hidden items-center gap-1.5 rounded-lg border border-app-border bg-white/[0.02] px-2.5 py-1.5 text-xs text-gray-500 md:flex"
        suppressHydrationWarning
      >
        <CalendarDays className="h-3.5 w-3.5" />
        <span suppressHydrationWarning>{today}</span>
      </div>

      {pathname !== '/competitions/create' && (
        <Link href="/competitions/create" className="btn btn-primary btn-sm hidden sm:inline-flex">
          <Plus className="h-4 w-4" />
          New competition
        </Link>
      )}
    </header>
  );
}
