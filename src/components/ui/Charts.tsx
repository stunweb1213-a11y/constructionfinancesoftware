import React from 'react';
import { Language } from '../../types';
import { formatPKR } from '../../utils/currency';

interface BarSeriesItem {
  label: string;
  primary: number;
  secondary: number;
}

export const DualBarChart: React.FC<{
  data: BarSeriesItem[];
  primaryLabel: string;
  secondaryLabel: string;
  lang: Language;
  primaryColor?: string;
  secondaryColor?: string;
}> = ({
  data,
  primaryLabel,
  secondaryLabel,
  lang,
  primaryColor = '#0f766e',
  secondaryColor = '#f59e0b',
}) => {
  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.primary, d.secondary))
  );

  if (data.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-slate-400">
        No chart data available
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4 text-xs">
        <span className="inline-flex items-center gap-1.5 text-slate-600">
          <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: primaryColor }} />
          {primaryLabel}
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-600">
          <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: secondaryColor }} />
          {secondaryLabel}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2.5">
        <div className="flex h-44 items-end gap-2 border-b border-slate-200 pb-2 pt-4">
          {data.map((item) => {
            const h1 = Math.max(4, Math.round((item.primary / maxVal) * 100));
            const h2 = Math.max(4, Math.round((item.secondary / maxVal) * 100));
            return (
              <div key={item.label} className="group relative flex flex-1 flex-col items-center justify-end h-full">
                <div className="flex w-full max-w-[44px] items-end justify-center gap-1 h-full">
                  <div
                    className="w-1/2 rounded-t transition-all hover:opacity-85"
                    style={{ height: `${h1}%`, backgroundColor: primaryColor }}
                    title={`${primaryLabel}: ${formatPKR(item.primary, { lang })}`}
                  />
                  <div
                    className="w-1/2 rounded-t transition-all hover:opacity-85"
                    style={{ height: `${h2}%`, backgroundColor: secondaryColor }}
                    title={`${secondaryLabel}: ${formatPKR(item.secondary, { lang })}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex gap-2">
          {data.map((item) => (
            <div key={item.label} className="flex-1 truncate text-center text-[11px] font-medium text-slate-500">
              {item.label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const HorizontalBreakdown: React.FC<{
  items: Array<{ label: string; value: number; color?: string }>;
  lang: Language;
}> = ({ items, lang }) => {
  const maxVal = Math.max(1, ...items.map((i) => i.value));
  if (items.length === 0) {
    return <p className="py-6 text-center text-xs text-slate-400">No breakdown data</p>;
  }
  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const pct = Math.min(100, Math.round((item.value / maxVal) * 100));
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate font-medium text-slate-700">{item.label}</span>
              <span className="font-semibold text-slate-900">
                {formatPKR(item.value, { lang })}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${pct}%`, backgroundColor: item.color || '#0284c7' }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
