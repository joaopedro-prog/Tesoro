'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface AccelerationGaugeProps {
  label: string;
  value: number; // 0 to 100
  displayValue?: string;
  subtitle?: string;
  segments?: number;
  tone?: 'health' | 'amber' | 'blue' | 'utilization';
  compact?: boolean;
  className?: string;
}

export function AccelerationGauge({
  label,
  value,
  displayValue,
  subtitle,
  segments = 34,
  tone = 'amber',
  compact = false,
  className,
}: AccelerationGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const activeCount = Math.round((clamped / 100) * segments);

  const getSegmentColor = (index: number, isActive: boolean) => {
    if (!isActive) return 'bg-foreground/10 dark:bg-white/[0.08]';

    const ratio = index / Math.max(segments - 1, 1);

    if (tone === 'blue') {
      if (ratio < 0.4) return 'bg-sky-500';
      if (ratio < 0.75) return 'bg-blue-400';
      return 'bg-indigo-400';
    }

    if (tone === 'utilization') {
      if (ratio < 0.45) return 'bg-emerald-400';
      if (ratio < 0.75) return 'bg-amber-400';
      return 'bg-rose-500';
    }

    if (tone === 'health') {
      if (ratio < 0.3) return 'bg-amber-400';
      if (ratio < 0.65) return 'bg-teal-400';
      return 'bg-emerald-400';
    }

    // Default 'amber' (matches reference Payment Score gold/amber fade)
    if (ratio < 0.35) return 'bg-amber-500';
    if (ratio < 0.7) return 'bg-amber-400';
    return 'bg-yellow-300';
  };

  return (
    <div
      className={cn(
        'rounded-2xl bg-secondary/70 dark:bg-[#17171c] border border-border/60 px-3.5 py-3 space-y-2',
        className
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            {label}
          </span>
          <span className="sm:hidden text-sm font-bold tabular-nums text-foreground">
            {displayValue ?? `${Math.round(clamped)}`}
          </span>
        </div>

        <div className="flex items-center gap-3 flex-1 justify-between sm:justify-end">
          {/* Segmented Acceleration Bars */}
          <div
            className="flex items-center gap-[3px] flex-1 sm:max-w-[200px] justify-between sm:justify-end"
            role="meter"
            aria-label={label}
            aria-valuenow={Math.round(clamped)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            {Array.from({ length: segments }).map((_, i) => {
              const isActive = i < activeCount;
              const isLeading = isActive && i === activeCount - 1;
              return (
                <span
                  key={i}
                  className={cn(
                    'rounded-full transition-all duration-300 flex-1 sm:flex-initial',
                    compact ? 'h-3.5 sm:w-[2.5px]' : 'h-4 sm:w-[3px]',
                    getSegmentColor(i, isActive),
                    isLeading && 'scale-y-110 brightness-125'
                  )}
                />
              );
            })}
          </div>

          <span className="hidden sm:inline text-sm font-bold tabular-nums text-foreground min-w-[34px] text-right">
            {displayValue ?? `${Math.round(clamped)}`}
          </span>
        </div>
      </div>

      {subtitle && (
        <div className="text-[11px] text-muted-foreground leading-tight">{subtitle}</div>
      )}
    </div>
  );
}
