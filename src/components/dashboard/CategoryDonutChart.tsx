'use client';

import * as React from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { formatCurrency } from '@/lib/utils';
import type { CategoryBreakdown } from '@/types';

export interface CategoryDonutChartProps {
  data: CategoryBreakdown[];
}

export function CategoryDonutChart({ data }: CategoryDonutChartProps) {
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const totalExpense = React.useMemo(() => {
    return data.reduce((sum, item) => sum + item.amount, 0);
  }, [data]);

  if (!mounted) {
    return (
      <Card className="h-80 flex items-center justify-center">
        <div className="text-xs text-muted-foreground animate-pulse">Carregando divisão por categorias...</div>
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <CardTitle>Despesas por Categoria</CardTitle>
        <CardDescription>
          Distribuição proporcional dos gastos no período selecionado
        </CardDescription>
      </CardHeader>

      <div className="flex-1 flex flex-col lg:flex-row items-center justify-between gap-4 pt-2">
        {/* Donut Container with Center Label */}
        <div className="relative w-full lg:w-1/2 h-56 flex items-center justify-center">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const item = payload[0].payload as CategoryBreakdown;
                    return (
                      <div className="rounded-xl border border-border/80 bg-card/95 backdrop-blur-sm p-2.5 shadow-xl text-xs space-y-1">
                        <div className="font-semibold text-foreground flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          {item.category_name}
                        </div>
                        <div className="text-muted-foreground">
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
                innerRadius={55}
                outerRadius={80}
                paddingAngle={3}
                stroke="transparent"
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>

          {/* Donut Center Total */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
            <span className="text-[10px] uppercase font-semibold text-muted-foreground">Total</span>
            <span className="text-sm font-bold text-foreground">
              {formatCurrency(totalExpense)}
            </span>
          </div>
        </div>

        {/* Custom Legend List */}
        <div className="w-full lg:w-1/2 space-y-2 max-h-56 overflow-y-auto pr-1">
          {data.map((cat) => (
            <div
              key={cat.category_id}
              className="flex items-center justify-between text-xs p-1.5 rounded-lg hover:bg-secondary/40 transition-colors"
            >
              <div className="flex items-center gap-2 truncate">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: cat.color }}
                />
                <span className="font-medium text-foreground truncate">{cat.category_name}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-muted-foreground">{cat.percentage.toFixed(1)}%</span>
                <span className="font-semibold text-foreground">{formatCurrency(cat.amount)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
