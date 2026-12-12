'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight, BarChart3 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { cn, formatCurrency } from '@/lib/utils';
import type { PersistedTransaction } from '@/lib/store/FinanceContext';

export interface BentoCalendarWidgetProps {
  selectedMonth: string; // YYYY-MM
  onMonthChange: (month: string) => void;
  transactions: PersistedTransaction[];
  onSelectDay?: (isoDate: string) => void;
  selectedDay?: string | null;
}

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

export function BentoCalendarWidget({
  selectedMonth,
  onMonthChange,
  transactions,
  onSelectDay,
  selectedDay,
}: BentoCalendarWidgetProps) {
  const [year, month] = React.useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    return [y || new Date().getFullYear(), m || new Date().getMonth() + 1];
  }, [selectedMonth]);

  const [internalDay, setInternalDay] = React.useState<string | null>(null);
  const activeDay = selectedDay !== undefined ? selectedDay : internalDay;

  // Map day -> net/expense/count for considered transactions
  const dayStats = React.useMemo(() => {
    const map = new Map<string, { income: number; expense: number; count: number }>();
    for (const t of transactions) {
      if (t.status === 'cancelled' || t.is_considered === false) continue;
      if (!t.competence_date.startsWith(selectedMonth)) continue;
      const dayKey = t.competence_date.slice(0, 10);
      const curr = map.get(dayKey) || { income: 0, expense: 0, count: 0 };
      if (t.type === 'income') curr.income += t.amount;
      if (t.type === 'expense' || t.type === 'credit_card_expense') curr.expense += t.amount;
      curr.count += 1;
      map.set(dayKey, curr);
    }
    return map;
  }, [transactions, selectedMonth]);

  const calendarCells = React.useMemo(() => {
    const firstDay = new Date(year, month - 1, 1);
    const daysInMonth = new Date(year, month, 0).getDate();
    // Convert Sunday(0)..Saturday(6) -> Monday(0)..Sunday(6)
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: null });
    }
    return cells;
  }, [year, month]);

  const handleShiftMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    setInternalDay(null);
    onMonthChange(next);
  };

  const selectedStats = activeDay ? dayStats.get(activeDay) : null;
  const monthExpenseTotal = React.useMemo(() => {
    let sum = 0;
    dayStats.forEach((v) => {
      sum += v.expense;
    });
    return sum;
  }, [dayStats]);

  const displayedAmount = activeDay
    ? selectedStats
      ? selectedStats.expense > 0
        ? selectedStats.expense
        : selectedStats.income
      : 0
    : monthExpenseTotal;

  const displayedLabel = activeDay
    ? `${activeDay.split('-').reverse().join('/')} • ${selectedStats?.count || 0} mov.`
    : `Total gasto em ${MONTH_NAMES[month - 1]}`;

  return (
    <Card className="h-full flex flex-col justify-between gap-4">
      {/* Month Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => handleShiftMonth(-1)}
          className="w-8 h-8 rounded-full bg-secondary/80 hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          title="Mês anterior"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <span className="text-sm font-semibold text-foreground">
          {MONTH_NAMES[month - 1]}, {year}
        </span>

        <button
          type="button"
          onClick={() => handleShiftMonth(1)}
          className="w-8 h-8 rounded-full bg-secondary/80 hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          title="Próximo mês"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Weekday Labels & Grid */}
      <div className="space-y-2">
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((w, idx) => (
            <span key={idx} className="text-[10px] font-semibold text-muted-foreground">
              {w}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell.day || !cell.iso) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="aspect-square rounded-xl bento-hatch opacity-40"
                />
              );
            }

            const stats = dayStats.get(cell.iso);
            const isSelected = activeDay === cell.iso;
            const hasActivity = Boolean(stats && stats.count > 0);

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => {
                  const next = isSelected ? null : cell.iso;
                  setInternalDay(next);
                  if (next && onSelectDay) onSelectDay(next);
                }}
                className={cn(
                  'aspect-square rounded-xl text-xs font-medium flex flex-col items-center justify-center relative transition-all tabular-nums',
                  isSelected
                    ? 'bg-blue-500 text-white font-bold shadow-md shadow-blue-500/30'
                    : hasActivity
                      ? 'bg-secondary/90 dark:bg-[#1e1e26] text-foreground hover:bg-accent border border-border/70'
                      : 'text-muted-foreground hover:bg-secondary/50'
                )}
              >
                <span>{cell.day}</span>
                {hasActivity && (
                  <span
                    className={cn(
                      'w-1 h-1 rounded-full mt-0.5',
                      isSelected
                        ? 'bg-white'
                        : stats!.expense > 0
                          ? 'bg-blue-400'
                          : 'bg-emerald-400'
                    )}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Summary Pill (matches reference $1,434 card) */}
      <div className="rounded-2xl bg-secondary/70 dark:bg-[#17171d] border border-border/60 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-background/80 border border-border/60 flex items-center justify-center text-muted-foreground shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-bold tabular-nums text-foreground leading-tight">
              {formatCurrency(displayedAmount)}
            </div>
            <div className="text-[11px] text-muted-foreground truncate">{displayedLabel}</div>
          </div>
        </div>
      </div>
    </Card>
  );
}
