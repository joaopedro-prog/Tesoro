'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  ShieldCheck,
  AlertOctagon,
  TrendingUp,
  CreditCard,
  Clock,
  Target,
  AlertTriangle,
  Building2,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { MetricCard } from '@/components/dashboard/MetricCard';
import { CashFlowChart } from '@/components/dashboard/CashFlowChart';
import { RevenueExpenseChart } from '@/components/dashboard/RevenueExpenseChart';
import { CategoryDonutChart } from '@/components/dashboard/CategoryDonutChart';
import { UpcomingBillsWidget } from '@/components/dashboard/UpcomingBillsWidget';
import { BudgetLimitWidget } from '@/components/dashboard/BudgetLimitWidget';
import { GoalsProgressWidget } from '@/components/dashboard/GoalsProgressWidget';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useFinance } from '@/lib/store/FinanceContext';

export default function DashboardPage() {
  const {
    accounts,
    cards,
    transactions,
    pluggyItems,
    isSyncing,
    metrics,
    savingsRate,
    cashFlowSeries,
    monthlyComparisonSeries,
    categoryBreakdown,
    upcomingBills,
    budgetAlerts,
    markBillPaid,
  } = useFinance();

  const upcomingDueTotal = upcomingBills.reduce((s, b) => s + b.amount, 0);
  const topCategory = categoryBreakdown[0];
  const hasAnyData = accounts.length > 0 || cards.length > 0 || transactions.length > 0;

  return (
    <AppShell>
      {/* Top Banner & Status Indicator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Visão Geral Financeira
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Acompanhamento consolidado de saldos, fluxo de caixa, cartões e patrimônio líquido
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`flex h-2.5 w-2.5 rounded-full ${
              isSyncing ? 'bg-amber-500 animate-ping' : 'bg-emerald-500 animate-pulse'
            }`}
          />
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {isSyncing
              ? 'Sincronizando Pluggy...'
              : pluggyItems.length > 0
                ? `${pluggyItems.length} banco(s) conectado(s) • Dados Reais`
                : 'Dados Reais (0 mocks)'}
          </span>
        </div>
      </div>

      {!hasAnyData && (
        <Card className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-dashed">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-500" />
              Nenhuma conta ou banco conectado ainda
            </h2>
            <p className="text-xs text-muted-foreground">
              Conecte seu banco via Pluggy Open Finance ou importe um extrato OFX/CSV para ver seus dados reais aqui.
            </p>
          </div>
          <Link href="/integracoes">
            <Button variant="emerald" size="sm">
              Conectar Banco Agora
            </Button>
          </Link>
        </Card>
      )}

      {/* 11 Metric Cards Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {/* 1. Saldo Total Disponível */}
        <MetricCard
          title="Saldo Total Disponível"
          value={metrics.totalAvailableBalance}
          icon={Wallet}
          variant="income"
          allowPrivacyToggle
          subtitle={`${accounts.filter((a) => a.type === 'checking' || a.type === 'cash').length} conta(s) líquida(s)`}
        />

        {/* 2. Receitas do Mês */}
        <MetricCard
          title="Receitas do Mês"
          value={metrics.monthlyIncome}
          icon={ArrowDownLeft}
          variant="income"
          subtitle="Entradas no mês selecionado"
        />

        {/* 3. Despesas do Mês */}
        <MetricCard
          title="Despesas do Mês"
          value={metrics.monthlyExpense}
          icon={ArrowUpRight}
          variant="expense"
          subtitle="Saídas e cartão no mês"
        />

        {/* 4. Resultado Mensal */}
        <MetricCard
          title="Resultado Mensal"
          value={metrics.monthlyResult}
          icon={Scale}
          variant={metrics.monthlyResult >= 0 ? 'income' : 'expense'}
          badgeText={metrics.monthlyResult >= 0 ? 'Superávit' : 'Déficit'}
          badgeVariant={metrics.monthlyResult >= 0 ? 'success' : 'destructive'}
          subtitle="Receitas líquidas menos despesas"
        />

        {/* 5. Patrimônio Líquido */}
        <MetricCard
          title="Patrimônio Líquido"
          value={metrics.netWorth}
          icon={ShieldCheck}
          variant="info"
          allowPrivacyToggle
          subtitle="Ativos - (Dívidas + Faturas)"
        />

        {/* 6. Total de Dívidas */}
        <MetricCard
          title="Total de Dívidas"
          value={metrics.totalDebts}
          icon={AlertOctagon}
          variant="warning"
          badgeText="Passivo"
          badgeVariant="warning"
          subtitle="Faturas em aberto e saldo devedor"
        />

        {/* 7. Total em Investimentos */}
        <MetricCard
          title="Total em Investimentos"
          value={metrics.totalInvestments}
          icon={TrendingUp}
          variant="income"
          allowPrivacyToggle
          subtitle="Poupança e contas de investimento"
        />

        {/* 8. Faturas Abertas */}
        <MetricCard
          title="Faturas Abertas"
          value={metrics.openInvoicesTotal}
          icon={CreditCard}
          variant="expense"
          badgeText={`${cards.length} Cartão(ões)`}
          badgeVariant="outline"
          subtitle="Consumo no ciclo atual"
        />

        {/* 9. Contas a Vencer */}
        <MetricCard
          title="Contas Pendentes"
          value={upcomingDueTotal}
          icon={Clock}
          variant="warning"
          badgeText={`${upcomingBills.length} pendentes`}
          badgeVariant="warning"
          subtitle="Lançamentos em aberto"
        />

        {/* 10. Taxa de Poupança */}
        <MetricCard
          title="Taxa de Poupança"
          value={savingsRate}
          formatAs="percentage"
          icon={Target}
          variant="income"
          badgeText={`${savingsRate.toFixed(1)}%`}
          badgeVariant="success"
          subtitle="Percentual poupado no mês"
        />

        {/* 11. Maior Categoria de Gasto */}
        <MetricCard
          title="Maior Gasto do Mês"
          value={topCategory ? topCategory.percentage : 0}
          formatAs="percentage"
          icon={AlertTriangle}
          variant="warning"
          badgeText={topCategory ? topCategory.category_name : 'Sem gastos'}
          badgeVariant="warning"
          subtitle="Participação nas despesas do mês"
        />
      </section>

      {/* Interactive Recharts Section */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <CashFlowChart data={cashFlowSeries} />
        <RevenueExpenseChart data={monthlyComparisonSeries} />
      </section>

      {/* Category Donut & Tactical Widgets */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-1">
          <CategoryDonutChart data={categoryBreakdown} />
        </div>
        <div className="lg:col-span-1">
          <UpcomingBillsWidget bills={upcomingBills} onMarkAsPaid={markBillPaid} />
        </div>
        <div className="lg:col-span-1">
          <GoalsProgressWidget
            currentAmount={metrics.totalInvestments}
            targetAmount={0}
          />
        </div>
      </section>

      {/* Budget Limit Breakdown */}
      {budgetAlerts.length > 0 && (
        <section>
          <BudgetLimitWidget alerts={budgetAlerts} />
        </section>
      )}
    </AppShell>
  );
}
