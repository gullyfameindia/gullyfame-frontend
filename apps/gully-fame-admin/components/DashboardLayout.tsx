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
        {isMounted ? <Sidebar userRole={userRole} /> : <div className="hidden w-64 flex-shrink-0 border-r border-app-border bg-app-sidebar md:block" />}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <main className="flex-1 overflow-y-auto" suppressHydrationWarning>
            <Header />
            <div className="mx-auto w-full max-w-[1400px] animate-fade-in px-4 py-6 sm:px-6 lg:px-8">{children}</div>
          </main>
        </div>
      </div>
    </MobileMenuContext.Provider>
  );
}
