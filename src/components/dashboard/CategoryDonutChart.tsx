'use client';

import * as React from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  ChevronDown,
  ChevronRight,
  ArrowUpRight,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import { useFinance, type PersistedTransaction } from '@/lib/store/FinanceContext';
import type { CategoryBreakdown } from '@/types';

export interface CategoryDonutChartProps {
  data: CategoryBreakdown[];
  periodLabel?: string;
  transactionsOverride?: PersistedTransaction[];
  onInspectTransaction?: (tx: PersistedTransaction) => void;
}

export function CategoryDonutChart({
  data,
  periodLabel,
  transactionsOverride,
  onInspectTransaction,
}: CategoryDonutChartProps) {
  const { transactions, selectedMonth } = useFinance();
  const [mounted, setMounted] = React.useState(false);
  const [expandedCategoryId, setExpandedCategoryId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const totalExpense = React.useMemo(() => {
    return data.reduce((sum, item) => sum + item.amount, 0);
  }, [data]);

  const txsByCategory = React.useMemo(() => {
    const source = transactionsOverride ?? transactions;
    const map = new Map<string, PersistedTransaction[]>();
    for (const t of source) {
      if (t.status === 'cancelled' || t.is_considered === false) continue;
      if (t.type !== 'expense' && t.type !== 'credit_card_expense') continue;
      if (!transactionsOverride && !t.competence_date.startsWith(selectedMonth)) continue;
      const cid = t.category_id || 'cat-outros';
      const list = map.get(cid) || [];
      list.push(t);
      map.set(cid, list);
    }
    return map;
  }, [transactionsOverride, transactions, selectedMonth]);

  const toggleExpand = (categoryId: string) => {
    setExpandedCategoryId((prev) => (prev === categoryId ? null : categoryId));
  };

  if (!mounted) {
    return (
      <Card className="h-80 flex items-center justify-center">
        <div className="text-xs text-muted-foreground animate-pulse">Carregando...</div>
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-foreground">Despesas por Categoria</h3>
        <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-secondary/80 text-muted-foreground border border-border/60">
          {periodLabel || selectedMonth}
        </span>
      </div>

      {data.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-10 text-xs text-muted-foreground">
          Sem despesas em {periodLabel || selectedMonth}
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-4">
          {/* Clean Centered Donut */}
          <div className="relative w-full h-44 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const item = payload[0].payload as CategoryBreakdown;
                      return (
                        <div className="rounded-xl border border-border/80 bg-popover/95 backdrop-blur-md px-3 py-2 shadow-xl text-xs">
                          <div className="font-semibold text-foreground">{item.category_name}</div>
                          <div className="text-muted-foreground tabular-nums">
                            {formatCurrency(item.amount)} ({item.percentage.toFixed(1)}%)
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Pie
                  data={data}
                  dataKey="amount"
                  nameKey="category_name"
                  innerRadius={52}
                  outerRadius={76}
                  paddingAngle={4}
                  cornerRadius={6}
                  stroke="transparent"
                  onClick={(entry) => {
                    if (entry?.category_id) toggleExpand(entry.category_id);
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  {data.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.color}
                      opacity={
                        expandedCategoryId && expandedCategoryId !== entry.category_id ? 0.35 : 1
                      }
                    />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>

            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
              <span className="text-base font-bold tabular-nums text-foreground">
                {formatCurrency(totalExpense)}
              </span>
              <span className="text-[10px] text-muted-foreground">Total</span>
            </div>
          </div>

          {/* Full-Width Readable Expandable Category List */}
          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
            {data.map((cat) => {
              const isExpanded = expandedCategoryId === cat.category_id;
              const catTxs = txsByCategory.get(cat.category_id) || [];

              return (
                <div
                  key={cat.category_id}
                  className={cn(
                    'rounded-2xl border transition-all',
                    isExpanded
                      ? 'bg-secondary/70 dark:bg-[#17171d] border-foreground/20'
                      : 'border-transparent hover:bg-secondary/50'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleExpand(cat.category_id)}
                    className="w-full flex items-center justify-between text-xs sm:text-sm px-3 py-2.5 text-left gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                      )}
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="font-medium text-foreground truncate">
                        {cat.category_name}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 tabular-nums">
                      <span className="text-xs text-muted-foreground">
                        {cat.percentage.toFixed(0)}%
                      </span>
                      <span className="font-semibold text-foreground">
                        {formatCurrency(cat.amount)}
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-3 pb-3 pt-1 space-y-1.5 border-t border-border/50">
                      {catTxs.map((tx) => (
                        <button
                          key={tx.id}
                          type="button"
                          onClick={() => onInspectTransaction?.(tx)}
                          className="w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs bg-background/70 border border-border/60 hover:border-foreground/25 transition-colors text-left group"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-foreground truncate">
                              {tx.custom_description || tx.description}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {formatDate(tx.competence_date)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-semibold tabular-nums text-foreground">
                              {formatCurrency(tx.amount)}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground" />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}
