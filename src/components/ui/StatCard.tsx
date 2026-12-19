import React from 'react';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string;
  sublabel?: string;
  icon: LucideIcon;
  tone?: 'slate' | 'blue' | 'emerald' | 'amber' | 'rose' | 'indigo';
  onClick?: () => void;
}

const TONES: Record<NonNullable<StatCardProps['tone']>, { bg: string; icon: string; ring: string }> = {
  slate: { bg: 'bg-slate-100', icon: 'text-slate-700', ring: 'border-slate-200' },
  blue: { bg: 'bg-sky-50', icon: 'text-sky-700', ring: 'border-slate-200' },
  emerald: { bg: 'bg-emerald-50', icon: 'text-emerald-700', ring: 'border-slate-200' },
  amber: { bg: 'bg-amber-50', icon: 'text-amber-700', ring: 'border-slate-200' },
  rose: { bg: 'bg-rose-50', icon: 'text-rose-700', ring: 'border-slate-200' },
  indigo: { bg: 'bg-indigo-50', icon: 'text-indigo-700', ring: 'border-slate-200' },
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = 'slate',
  onClick,
}) => {
  const t = TONES[tone];
  return (
    <div
      onClick={onClick}
      className={`rounded-xl border ${t.ring} bg-white p-3.5 shadow-xs transition-all ${
        onClick ? 'cursor-pointer hover:border-slate-300 hover:shadow-sm' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1 truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg">
            {value}
          </p>
          {sublabel && <p className="mt-0.5 truncate text-[11px] text-slate-500">{sublabel}</p>}
        </div>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${t.bg}`}>
          <Icon className={`h-4.5 w-4.5 ${t.icon}`} />
        </div>
      </div>
    </div>
  );
};
