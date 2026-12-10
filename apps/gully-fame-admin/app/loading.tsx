export default function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center" role="status" aria-live="polite">
      <div className="text-center">
        <div className="relative mx-auto h-12 w-12">
          <div className="absolute inset-0 animate-ping rounded-2xl bg-primary-500/20" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/gfi-logo.png" alt="" className="relative h-12 w-12 rounded-2xl border border-white/10 bg-app-surface object-contain p-1.5" />
        </div>
        <p className="mt-5 text-xs font-medium uppercase tracking-[0.16em] text-gray-500">Loading</p>
      </div>
    </div>
  );
}
