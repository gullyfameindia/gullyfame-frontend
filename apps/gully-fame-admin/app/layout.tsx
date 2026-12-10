import type { Metadata } from 'next'
import './globals.css'
import { headers } from 'next/headers'
import AuthGuard from '@/components/AuthGuard'
import FeedbackHost from '@/components/Feedback'
import { Inter } from 'next/font/google'

// Self-hosted at build time (served from this origin, so the CSP font-src 'self' allows it).
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-sans' })

export const metadata: Metadata = {
  title: 'Gully Fame Admin',
  description: 'Admin and sponsor dashboard for Gully Fame competition and content management',
  // Private admin panel: keep it out of search indexes.
  robots: { index: false, follow: false },
  openGraph: {
    title: 'Gully Fame Admin',
    description: 'Admin and sponsor dashboard for Gully Fame competition and content management',
  },
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // Reading request headers opts every page into dynamic rendering. That is required for the
  // per-request CSP nonce set in middleware.ts: a statically prerendered page would be built
  // once with no nonce and its inline scripts would be blocked.
  await headers()

  return (
    <html lang="en" className={inter.variable}>
      {/* Browser extensions (e.g. ColorZilla's cz-shortcut-listen) add attributes to <body> before
          React hydrates; this ignores attribute mismatches on <body> only, not its children. */}
      <body className="bg-app-bg font-sans text-gray-800 antialiased" suppressHydrationWarning>
        <AuthGuard>{children}</AuthGuard>
        <FeedbackHost />
      </body>
    </html>
  )
}

