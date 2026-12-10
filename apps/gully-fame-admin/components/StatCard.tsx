import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  color?: string;
  /** Small text under the value. */
  hint?: string;
}

const TONES: Record<string, { ring: string; icon: string; glow: string; bar: string }> = {
  primary: { ring: 'bg-primary-100 ring-primary-500/25', icon: 'text-primary-500', glow: 'bg-primary-500/20', bar: 'via-primary-500/70' },
  green: { ring: 'bg-green-100 ring-green-400/25', icon: 'text-green-400', glow: 'bg-green-400/15', bar: 'via-green-400/70' },
  blue: { ring: 'bg-blue-100 ring-blue-400/25', icon: 'text-blue-400', glow: 'bg-blue-400/15', bar: 'via-blue-400/70' },
  red: { ring: 'bg-red-100 ring-red-400/25', icon: 'text-red-400', glow: 'bg-red-400/15', bar: 'via-red-400/70' },
  purple: { ring: 'bg-purple-100 ring-purple-400/25', icon: 'text-purple-400', glow: 'bg-purple-400/15', bar: 'via-purple-400/70' },
  yellow: { ring: 'bg-yellow-100 ring-yellow-400/25', icon: 'text-yellow-400', glow: 'bg-yellow-400/15', bar: 'via-yellow-400/70' },
  gray: { ring: 'bg-gray-100 ring-white/10', icon: 'text-gray-600', glow: 'bg-white/5', bar: 'via-white/30' },
};

export default function StatCard({ title, value, icon: Icon, trend, color = 'primary', hint }: StatCardProps) {
  const tone = TONES[color] || TONES.primary;

  return (
    <div className="card card-interactive group relative h-full overflow-hidden p-4">
      {/* Soft corner glow + top accent line in the card's tone */}
      <div className={`pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full blur-2xl transition-opacity duration-300 ${tone.glow} opacity-60 group-hover:opacity-100`} />
      <div className={`pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent ${tone.bar} to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100`} />
      <div className="relative flex items-start justify-between gap-3">
        <p className="truncate pt-1 text-xs font-medium text-gray-500">{title}</p>
        <div className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${tone.ring}`}>
          <Icon className={`h-[18px] w-[18px] ${tone.icon}`} />
        </div>
      </div>
      <div className="relative mt-2 min-w-0">
        <p className="truncate text-[26px] font-semibold leading-8 tracking-tight text-gray-900 tabular-nums">{value}</p>
        {trend && (
          <p
            className={`mt-1 inline-flex items-center rounded-full px-1.5 py-0.5 text-[11px] font-medium ${
              trend.isPositive ? 'bg-green-100 text-green-400' : 'bg-red-100 text-red-400'
            }`}
          >
            {trend.isPositive ? '↑' : '↓'} {Math.abs(trend.value)}%
          </p>
        )}
        {hint && <p className="mt-1 truncate text-[11px] text-gray-500">{hint}</p>}
      </div>
    </div>
  );
}
