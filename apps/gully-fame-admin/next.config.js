const path = require('path');

// The Content-Security-Policy is built per request (with a nonce) in middleware.ts.
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  // Admin panel must never be indexed.
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
];

const nextConfig = {
  output: 'standalone',
  // Monorepo: trace files from the repo root (where node_modules and package-lock.json live).
  outputFileTracingRoot: path.join(__dirname, '../..'),
  reactStrictMode: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  typescript: {
    ignoreBuildErrors: false,
  },
  // Lint runs as part of `next build` so lint errors fail the build.
  eslint: {
    ignoreDuringBuilds: false,
  },
  // Strip console.log/info/debug from production bundles; keep error/warn for diagnostics.
  compiler: {
    removeConsole: { exclude: ['error', 'warn'] },
  },

  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },

  // Local dev proxy (see lib/config.ts): `next dev` only, opt-in with NEXT_PUBLIC_DEV_API_PROXY=1.
  // /v1/api/* on this origin is forwarded to the same path on NEXT_PUBLIC_API_BASE_URL's host, so
  // the backend's SameSite=Strict session cookie is stored for localhost and sent back.
  async rewrites() {
    const proxyOn = /^(1|true)$/i.test(String(process.env.NEXT_PUBLIC_DEV_API_PROXY || '').trim());
    if (process.env.NODE_ENV !== 'development' || !proxyOn) return [];
    const upstream = new URL(process.env.NEXT_PUBLIC_API_BASE_URL || 'https://api.gullyfame.com/v1/api/');
    const basePath = upstream.pathname.replace(/\/+$/, '');
    return [{ source: `${basePath}/:path*`, destination: `${upstream.origin}${basePath}/:path*` }];
  },
};

module.exports = nextConfig;
