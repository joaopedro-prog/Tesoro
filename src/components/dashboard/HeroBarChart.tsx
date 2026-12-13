'use client';

import * as React from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { cn, formatCurrency } from '@/lib/utils';
import type { MonthlyComparisonPoint } from '@/lib/store/FinanceContext';

export interface HeroBarChartProps {
  data: MonthlyComparisonPoint[];
  selectedMonthLabel?: string;
}

type MetricMode = 'receitas' | 'despesas' | 'saldo';

export function HeroBarChart({ data }: HeroBarChartProps) {
  const [mode, setMode] = React.useState<MetricMode>('despesas');
  const [activeIndex, setActiveIndex] = React.useState<number>(Math.max(data.length - 1, 0));

  React.useEffect(() => {
    setActiveIndex(Math.max(data.length - 1, 0));
  }, [data.length]);

  const series = React.useMemo(() => {
    return data.map((pt) => {
      const value =
        mode === 'receitas'
          ? pt.receitas
          : mode === 'despesas'
            ? pt.despesas
            : pt.receitas - pt.despesas;
      return { month: pt.month, value, receitas: pt.receitas, despesas: pt.despesas };
    });
  }, [data, mode]);

  const maxAbs = React.useMemo(() => {
    const m = Math.max(...series.map((s) => Math.abs(s.value)), 1);
    return m;
  }, [series]);

  const activePoint = series[activeIndex] || series[series.length - 1] || { month: '-', value: 0, receitas: 0, despesas: 0 };
  const prevPoint = activeIndex > 0 ? series[activeIndex - 1] : null;
  const deltaPct =
    prevPoint && Math.abs(prevPoint.value) > 0
      ? ((activePoint.value - prevPoint.value) / Math.abs(prevPoint.value)) * 100
      : null;

  const modeTitle =
    mode === 'receitas' ? 'Receitas' : mode === 'despesas' ? 'Despesas' : 'Resultado Líquido';

  const activeBarClass =
    mode === 'receitas'
      ? 'bg-gradient-to-b from-emerald-400 to-emerald-500/90 shadow-lg shadow-emerald-500/20'
      : mode === 'despesas'
        ? 'bg-gradient-to-b from-blue-400 to-blue-500/90 shadow-lg shadow-blue-500/20'
        : activePoint.value >= 0
          ? 'bg-gradient-to-b from-sky-400 to-blue-500/90 shadow-lg shadow-blue-500/20'
          : 'bg-gradient-to-b from-rose-400 to-rose-500/90 shadow-lg shadow-rose-500/20';

  return (
    <Card className="h-full flex flex-col justify-between gap-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-muted-foreground">{modeTitle} (12 meses)</div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums text-foreground">
              {formatCurrency(activePoint.value)}
            </span>
            {deltaPct !== null && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums',
                  deltaPct >= 0
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-rose-500/15 text-rose-400'
                )}
              >
                {deltaPct >= 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                {deltaPct >= 0 ? `+${deltaPct.toFixed(1)}%` : `${deltaPct.toFixed(1)}%`}
              </span>
            )}
            {prevPoint && (
              <span className="text-xs text-muted-foreground">
                vs {formatCurrency(prevPoint.value)} ({prevPoint.month})
              </span>
            )}
          </div>
        </div>

        {/* Pill Mode Switcher */}
        <div className="inline-flex items-center p-1 rounded-full bg-secondary/80 dark:bg-[#191920] border border-border/60 self-start">
          {(
            [
              { id: 'despesas', label: 'Despesas' },
              { id: 'receitas', label: 'Receitas' },
              { id: 'saldo', label: 'Saldo' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={cn(
                'px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all',
                mode === tab.id
                  ? 'bg-foreground text-background shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Custom Bento Hatched Bar Chart */}
      <div className="w-full pt-2">
        <div className="grid grid-cols-12 gap-1.5 sm:gap-2.5 items-end h-52">
          {series.map((pt, idx) => {
            const isSelected = idx === activeIndex;
            const rawPct = maxAbs > 0 ? (Math.abs(pt.value) / maxAbs) * 100 : 0;
            const heightPct = pt.value === 0 ? 12 : Math.max(18, Math.min(100, rawPct));

            return (
              <button
                key={`${pt.month}-${idx}`}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className="group flex flex-col items-center justify-end h-full gap-2 focus:outline-none"
                title={`${pt.month}: ${formatCurrency(pt.value)}`}
              >
                <div className="w-full flex-1 flex items-end justify-center">
                  <div
                    className={cn(
                      'w-full max-w-[44px] rounded-t-2xl rounded-b-lg relative transition-all duration-300 flex flex-col items-center justify-between py-2 overflow-hidden border',
                      isSelected
                        ? cn(activeBarClass, 'border-white/25')
                        : 'bento-hatch border-border/50 group-hover:border-foreground/25'
                    )}
                    style={{ height: `${heightPct}%` }}
                  >
                    {/* Crisp top cap tick */}
                    <span
                      className={cn(
                        'w-4 h-[2px] rounded-full shrink-0',
                        isSelected ? 'bg-white/90' : 'bg-foreground/30 group-hover:bg-foreground/60'
                      )}
                    />

                    {isSelected && pt.value !== 0 && (
                      <span className="hidden sm:inline text-[10px] font-bold text-white/95 tabular-nums px-1 truncate max-w-full">
                        {Math.abs(pt.value) >= 1000
                          ? `${(pt.value / 1000).toFixed(1)}k`
                          : Math.round(pt.value)}
                      </span>
                    )}
                  </div>
                </div>

                <span
                  className={cn(
                    'text-[10px] sm:text-[11px] font-medium transition-colors',
                    isSelected ? 'text-foreground font-semibold' : 'text-muted-foreground'
                  )}
                >
                  {pt.month}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
