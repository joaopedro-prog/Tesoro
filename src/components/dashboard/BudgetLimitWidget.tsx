'use client';

import * as React from 'react';
import { AlertTriangle, CheckCircle, ShieldAlert } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { formatCurrency } from '@/lib/utils';
import type { BudgetLimitAlert } from '@/types';

export interface BudgetLimitWidgetProps {
  alerts: BudgetLimitAlert[];
}

export function BudgetLimitWidget({ alerts }: BudgetLimitWidgetProps) {
  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-500" />
              Alerta de Limites & Metas
            </CardTitle>
            <CardDescription>
              Acompanhamento de tetos de gastos por categoria
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <div className="flex-1 space-y-4 pt-1 max-h-72 overflow-y-auto pr-1">
        {alerts.map((item) => {
          const isOver = item.percentage >= 100;
          const isWarning = item.percentage >= 80 && !isOver;

          return (
            <div key={item.category_id} className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between font-medium">
                <span className="flex items-center gap-1.5 text-foreground">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  {item.category_name}
                </span>
                <div className="flex items-center gap-1.5">
                  {isOver && (
                    <span className="text-[10px] text-rose-500 flex items-center gap-1 font-semibold">
                      <AlertTriangle className="w-3 h-3" />
                      Estourado
                    </span>
                  )}
                  {isWarning && (
                    <span className="text-[10px] text-amber-500 flex items-center gap-1 font-semibold">
                      <AlertTriangle className="w-3 h-3" />
                      Atenção
                    </span>
                  )}
                  {!isOver && !isWarning && (
                    <span className="text-[10px] text-emerald-500 flex items-center gap-1 font-semibold">
                      <CheckCircle className="w-3 h-3" />
                      Normal
                    </span>
                  )}
                  <span className="text-muted-foreground">
                    {formatCurrency(item.spent)} / {formatCurrency(item.budget_limit)}
                  </span>
                </div>
              </div>

              {/* Progress Track */}
              <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(item.percentage, 100)}%`,
                    backgroundColor: isOver
                      ? '#f43f5e'
                      : isWarning
                      ? '#f59e0b'
                      : item.color || '#10b981',
                  }}
                />
              </div>

              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>{item.percentage.toFixed(0)}% consumido</span>
                <span>
                  {isOver
                    ? `Excedido em ${formatCurrency(item.spent - item.budget_limit)}`
                    : `Resta ${formatCurrency(item.budget_limit - item.spent)}`}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
