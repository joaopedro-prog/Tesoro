'use client';

import * as React from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { formatCurrency } from '@/lib/utils';
import type { CashFlowPoint } from '@/types';

export interface CashFlowChartProps {
  data: CashFlowPoint[];
}

export function CashFlowChart({ data }: CashFlowChartProps) {
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <Card className="h-80 flex items-center justify-center">
        <div className="text-xs text-muted-foreground animate-pulse">Carregando gráfico de fluxo de caixa...</div>
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <CardTitle>Evolução do Fluxo de Caixa</CardTitle>
        <CardDescription>
          Saldo acumulado e movimentações líquidas ao longo do mês
        </CardDescription>
      </CardHeader>

      <div className="h-64 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="balanceGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" opacity={0.2} />
            <XAxis
              dataKey="date"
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
                  const item = payload[0].payload as CashFlowPoint;
                  return (
                    <div className="rounded-xl border border-border/80 bg-card/95 backdrop-blur-sm p-3 shadow-xl text-xs space-y-1">
                      <div className="font-semibold text-foreground">{item.date}</div>
                      <div className="text-emerald-500 flex justify-between gap-4">
                        <span>Receitas:</span>
                        <span className="font-medium">{formatCurrency(item.income)}</span>
                      </div>
                      <div className="text-rose-500 flex justify-between gap-4">
                        <span>Despesas:</span>
                        <span className="font-medium">{formatCurrency(item.expense)}</span>
                      </div>
                      <div className="pt-1 border-t border-border/40 font-bold text-foreground flex justify-between gap-4">
                        <span>Saldo Previsto:</span>
                        <span>{formatCurrency(item.balance)}</span>
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Area
              type="monotone"
              dataKey="balance"
              stroke="#10b981"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#balanceGradient)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
