'use client';

import { useEffect, useState, createContext, useContext } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import { getUserRole, UserRole } from '@/lib/auth';

const MobileMenuContext = createContext<{
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
}>({
  mobileMenuOpen: false,
  setMobileMenuOpen: () => {},
});

export const useMobileMenu = () => useContext(MobileMenuContext);

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [userRole, setUserRole] = useState<UserRole>('admin');
  const [isMounted, setIsMounted] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    const role = getUserRole();
    if (role) {
      setUserRole(role);
    }
  }, []);

  return (
    <MobileMenuContext.Provider value={{ mobileMenuOpen, setMobileMenuOpen }}>
      <div className="flex h-screen bg-app-bg">
        {isMounted ? <Sidebar userRole={userRole} /> : <div className="hidden w-[260px] flex-shrink-0 border-r border-app-border bg-app-sidebar md:block" />}
        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Ambient brand glow behind the content area */}
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -top-40 left-1/4 h-[420px] w-[620px] rounded-full bg-primary-500/[0.06] blur-[120px]" />
            <div className="absolute -right-40 top-1/3 h-[360px] w-[420px] rounded-full bg-blue-500/[0.04] blur-[120px]" />
          </div>
          <main className="relative flex-1 overflow-y-auto" suppressHydrationWarning>
            <Header />
            <div className="mx-auto w-full max-w-[1440px] animate-fade-in px-4 pb-10 pt-6 sm:px-6 lg:px-8">{children}</div>
          </main>
        </div>
      </div>
    </MobileMenuContext.Provider>
  );
}
