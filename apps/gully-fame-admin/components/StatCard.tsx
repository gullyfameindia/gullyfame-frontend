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

const TONES: Record<string, { ring: string; icon: string; glow: string }> = {
  primary: { ring: 'bg-primary-100', icon: 'text-primary-500', glow: 'from-primary-500/10' },
  green: { ring: 'bg-green-100', icon: 'text-green-400', glow: 'from-green-400/10' },
  blue: { ring: 'bg-blue-100', icon: 'text-blue-400', glow: 'from-blue-400/10' },
  red: { ring: 'bg-red-100', icon: 'text-red-400', glow: 'from-red-400/10' },
  purple: { ring: 'bg-purple-100', icon: 'text-purple-400', glow: 'from-purple-400/10' },
  yellow: { ring: 'bg-yellow-100', icon: 'text-yellow-400', glow: 'from-yellow-400/10' },
  gray: { ring: 'bg-gray-100', icon: 'text-gray-600', glow: 'from-white/5' },
};

export default function StatCard({ title, value, icon: Icon, trend, color = 'primary', hint }: StatCardProps) {
  const tone = TONES[color] || TONES.primary;

  return (
    <div className="card group relative h-full overflow-hidden p-4 transition-colors hover:border-app-strong">
      <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${tone.glow} to-transparent opacity-60`} />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-gray-500">{title}</p>
          <p className="mt-1.5 truncate text-2xl font-semibold tracking-tight text-gray-900 tabular-nums">{value}</p>
          {trend && (
            <p className={`mt-1 text-xs font-medium ${trend.isPositive ? 'text-green-400' : 'text-red-400'}`}>
              {trend.isPositive ? '↑' : '↓'} {Math.abs(trend.value)}%
            </p>
          )}
          {hint && <p className="mt-1 truncate text-[11px] text-gray-500">{hint}</p>}
        </div>
        <div className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg ${tone.ring}`}>
          <Icon className={`h-[18px] w-[18px] ${tone.icon}`} />
        </div>
      </div>
    </div>
  );
}
