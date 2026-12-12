'use client';

import * as React from 'react';
import { Target, Trophy, Sparkles } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { formatCurrency } from '@/lib/utils';

export interface GoalsProgressWidgetProps {
  currentAmount: number;
  targetAmount: number;
  goalName?: string;
}

export function GoalsProgressWidget({
  currentAmount,
  targetAmount,
  goalName = 'Reserva de Emergência & Investimentos',
}: GoalsProgressWidgetProps) {
  const percentage = targetAmount > 0 ? Math.min((currentAmount / targetAmount) * 100, 100) : 0;
  const remaining = Math.max(targetAmount - currentAmount, 0);

  return (
    <Card className="h-full flex flex-col justify-between">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Target className="w-4 h-4 text-emerald-500" />
              Progresso dos Objetivos
            </CardTitle>
            <CardDescription>{goalName}</CardDescription>
          </div>
          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
            <Trophy className="w-4 h-4" />
          </div>
        </div>
      </CardHeader>

      <div className="space-y-3 py-2">
        <div className="flex items-baseline justify-between">
          <span className="text-2xl font-bold text-foreground">
            {formatCurrency(currentAmount)}
          </span>
          <span className="text-xs text-muted-foreground">
            Meta: {formatCurrency(targetAmount)}
          </span>
        </div>

        {/* Progress Bar with Gradient */}
        <div className="h-3 w-full rounded-full bg-secondary overflow-hidden relative">
          <div
            className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-700 ease-out flex items-center justify-end pr-1"
            style={{ width: `${percentage}%` }}
          >
            {percentage > 15 && (
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
            )}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
          <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" />
            {percentage.toFixed(1)}% atingido
          </span>
          <span>Faltam {formatCurrency(remaining)}</span>
        </div>
      </div>

      <div className="p-2.5 rounded-xl bg-secondary/40 border border-border/40 text-[11px] text-muted-foreground flex items-center justify-between mt-2">
        <span>Aporte sugerido para fechar no ano:</span>
        <span className="font-semibold text-foreground">
          {formatCurrency(remaining / 12)} / mês
        </span>
      </div>
    </Card>
  );
}
