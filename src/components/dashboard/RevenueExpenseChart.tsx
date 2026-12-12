'use client';

import * as React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { formatCurrency } from '@/lib/utils';

export interface MonthlyComparisonPoint {
  month: string;
  receitas: number;
  despesas: number;
}

export interface RevenueExpenseChartProps {
  data: MonthlyComparisonPoint[];
}

export function RevenueExpenseChart({ data }: RevenueExpenseChartProps) {
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <Card className="h-80 flex items-center justify-center">
        <div className="text-xs text-muted-foreground animate-pulse">Carregando comparativo mensal...</div>
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <CardTitle>Receitas vs. Despesas</CardTitle>
        <CardDescription>
          Histórico comparativo dos últimos meses e taxa de economia
        </CardDescription>
      </CardHeader>

      <div className="h-64 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" opacity={0.2} />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: '#888888' }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: '#888888' }}
              tickFormatter={(val) => `R$ ${(val / 1000).toFixed(0)}k`}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const item = payload[0].payload as MonthlyComparisonPoint;
                  const net = item.receitas - item.despesas;
                  return (
                    <div className="rounded-xl border border-border/80 bg-card/95 backdrop-blur-sm p-3 shadow-xl text-xs space-y-1">
                      <div className="font-semibold text-foreground">{item.month}</div>
                      <div className="text-emerald-500 flex justify-between gap-4">
                        <span>Receitas:</span>
                        <span className="font-medium">{formatCurrency(item.receitas)}</span>
                      </div>
                      <div className="text-rose-500 flex justify-between gap-4">
                        <span>Despesas:</span>
                        <span className="font-medium">{formatCurrency(item.despesas)}</span>
                      </div>
                      <div className="pt-1 border-t border-border/40 font-bold flex justify-between gap-4">
                        <span>Resultado:</span>
                        <span className={net >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                          {formatCurrency(net)}
                        </span>
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Legend
              verticalAlign="top"
              align="right"
              iconType="circle"
              wrapperStyle={{ fontSize: 11, paddingBottom: 10 }}
            />
            <Bar
              name="Receitas"
              dataKey="receitas"
              fill="#10b981"
              radius={[6, 6, 0, 0]}
              maxBarSize={32}
            />
            <Bar
              name="Despesas"
              dataKey="despesas"
              fill="#f43f5e"
              radius={[6, 6, 0, 0]}
              maxBarSize={32}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
