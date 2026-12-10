import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="card relative max-w-md overflow-hidden p-10 text-center">
        <div aria-hidden className="pointer-events-none absolute -top-20 left-1/2 h-40 w-64 -translate-x-1/2 rounded-full bg-primary-500/20 blur-3xl" />
        <p className="relative bg-gradient-to-b from-primary-400 to-primary-700 bg-clip-text text-6xl font-bold tracking-tight text-transparent">404</p>
        <h1 className="relative mt-2 text-xl font-semibold text-gray-900">Page not found</h1>
        <p className="mt-2 text-sm text-gray-600">The page you are looking for does not exist or was moved.</p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
        >
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
