'use client';

import * as React from 'react';
import {
  FileText,
  Info,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { formatCurrency } from '@/lib/utils';
import { useFinance, type PersistedTransaction } from '@/lib/store/FinanceContext';
import { RevenueExpenseChart } from '@/components/dashboard/RevenueExpenseChart';
import { CategoryDonutChart } from '@/components/dashboard/CategoryDonutChart';
import { TransactionDetailModal } from '@/components/modals/TransactionDetailModal';

export default function RelatoriosPage() {
  const {
    metrics,
    selectedMonth,
    categoryBreakdown,
    monthlyComparisonSeries,
  } = useFinance();

  const [inspectedTx, setInspectedTx] = React.useState<PersistedTransaction | null>(null);

  const receitas = metrics.monthlyIncome;
  const despesas = metrics.monthlyExpense;
  const resultado = receitas - despesas;
  const savingsRate = receitas > 0 ? (resultado / receitas) * 100 : 0;

  return (
    <AppShell>
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Relatórios & DRE Pessoal
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Demonstrativo de Resultado do Exercício e análise de sustentabilidade financeira ({selectedMonth})
          </p>
        </div>

        <Badge variant={resultado >= 0 ? 'success' : 'destructive'} className="text-xs py-1 px-3">
          {resultado >= 0 ? 'Superávit Operacional' : 'Déficit Operacional'}
        </Badge>
      </div>

      {/* KPI Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <div className="text-xs text-muted-foreground font-medium">Receita Bruta do Período</div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {formatCurrency(receitas)}
          </div>
          <div className="text-xs text-muted-foreground mt-2">
            Salários, Pix recebidos e rendimentos
          </div>
        </Card>

        <Card>
          <div className="text-xs text-muted-foreground font-medium">Despesas Totais Realizadas</div>
          <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">
            {formatCurrency(despesas)}
          </div>
          <div className="text-xs text-muted-foreground mt-2">
            Débitos, Pix enviados e compras no cartão
          </div>
        </Card>

        <Card>
          <div className="text-xs text-muted-foreground font-medium">Taxa de Poupança (Savings Rate)</div>
          <div className="text-2xl font-bold text-sky-600 dark:text-sky-400 mt-1">
            {savingsRate.toFixed(1)}%
          </div>
          <div className="text-xs text-muted-foreground mt-2">
            Percentual da receita retido no mês
          </div>
        </Card>
      </div>

      {/* DRE Structure */}
      <Card className="p-0 overflow-hidden">
        <div className="p-5 border-b border-border/50 bg-secondary/30">
          <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-500" />
            Demonstrativo de Resultado Pessoal — {selectedMonth}
          </h3>
        </div>

        <div className="divide-y divide-border/40 text-xs">
          {/* Receita Bruta */}
          <div className="p-4 flex justify-between items-center bg-emerald-500/5 font-semibold">
            <span className="text-foreground">(+) RECEITA OPERACIONAL BRUTA</span>
            <span className="text-emerald-600 dark:text-emerald-400">{formatCurrency(receitas)}</span>
          </div>

          {/* Despesas Categorizadas */}
          {categoryBreakdown.length === 0 ? (
            <div className="p-4 px-6 text-muted-foreground">
              Nenhuma despesa categorizada em {selectedMonth}.
            </div>
          ) : (
            categoryBreakdown.map((cat) => (
              <div key={cat.category_id} className="p-3 px-6 flex justify-between items-center text-muted-foreground">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }} />
                  (-) {cat.category_name}
                </span>
                <span>- {formatCurrency(cat.amount)}</span>
              </div>
            ))
          )}

          {/* Total Despesas */}
          <div className="p-4 flex justify-between items-center bg-rose-500/5 font-semibold">
            <span className="text-foreground">(=) TOTAL DE DESPESAS OPERACIONAIS</span>
            <span className="text-rose-600 dark:text-rose-400">- {formatCurrency(despesas)}</span>
          </div>

          {/* Resultado Final */}
          <div className="p-5 flex justify-between items-center bg-secondary/60 text-sm font-bold">
            <span className="text-foreground">(=) RESULTADO LÍQUIDO DO PERÍODO</span>
            <span className={resultado >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
              {formatCurrency(resultado)}
            </span>
          </div>
        </div>

        <div className="p-4 border-t border-border/40 bg-secondary/20 flex items-start gap-2.5 text-xs text-muted-foreground">
          <Info className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
          <span>
            <strong>Garantia de Neutralidade Contábil:</strong> Movimentações de transferência entre contas próprias e quitações de faturas de cartão possuem impacto neutro no DRE (ΔPL = 0).
          </span>
        </div>
      </Card>

      {/* Visual Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <CategoryDonutChart
          data={categoryBreakdown}
          onInspectTransaction={(tx) => setInspectedTx(tx)}
        />
        <RevenueExpenseChart data={monthlyComparisonSeries} />
      </div>

      <TransactionDetailModal
        transaction={inspectedTx}
        onClose={() => setInspectedTx(null)}
      />
    </AppShell>
  );
}
