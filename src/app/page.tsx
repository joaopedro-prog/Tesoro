'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Wallet,
  Scale,
  ShieldCheck,
  CreditCard,
  Building2,
  ArrowUpRight,
  Gauge,
  Calendar,
  ArrowDownLeft,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { MetricCard } from '@/components/dashboard/MetricCard';
import { HeroBarChart } from '@/components/dashboard/HeroBarChart';
import { AccelerationGauge } from '@/components/dashboard/AccelerationGauge';
import { CategoryDonutChart } from '@/components/dashboard/CategoryDonutChart';
import { CashFlowChart } from '@/components/dashboard/CashFlowChart';
import { RevenueExpenseChart } from '@/components/dashboard/RevenueExpenseChart';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useFinance, SYSTEM_CATEGORIES, type PersistedTransaction } from '@/lib/store/FinanceContext';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import type { CategoryBreakdown } from '@/types';

type PeriodMode = 'month' | '30d' | 'custom';

export default function DashboardPage() {
  const router = useRouter();
  const {
    accounts,
    cards,
    categories,
    transactions,
    pluggyItems,
    selectedMonth,
    isSyncing,
    metrics,
    cashFlowSeries,
    monthlyComparisonSeries,
    yearlySeries,
  } = useFinance();

  const [periodMode, setPeriodMode] = React.useState<PeriodMode>('month');
  const [customFrom, setCustomFrom] = React.useState<string>(() => `${selectedMonth}-01`);
  const [customTo, setCustomTo] = React.useState<string>(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const lastDay = new Date(y || 2026, m || 12, 0).getDate();
    return `${selectedMonth}-${String(lastDay).padStart(2, '0')}`;
  });

  // Keep custom range aligned when month changes if user hasn't customized
  React.useEffect(() => {
    if (periodMode === 'month') {
      const [y, m] = selectedMonth.split('-').map(Number);
      const lastDay = new Date(y || 2026, m || 12, 0).getDate();
      setCustomFrom(`${selectedMonth}-01`);
      setCustomTo(`${selectedMonth}-${String(lastDay).padStart(2, '0')}`);
    }
  }, [selectedMonth, periodMode]);

  const hasAnyData = accounts.length > 0 || cards.length > 0 || transactions.length > 0;

  // Transactions filtered by the chosen Dashboard period (month, 30d, or custom dates)
  const periodConsideredTxs = React.useMemo(() => {
    const cutoff30 = new Date();
    cutoff30.setDate(cutoff30.getDate() - 30);
    const cutoff30ISO = cutoff30.toISOString().slice(0, 10);

    return transactions.filter((t) => {
      if (t.status === 'cancelled' || t.is_considered === false) return false;
      const d = t.competence_date.slice(0, 10);
      if (periodMode === 'month') {
        return d.startsWith(selectedMonth);
      }
      if (periodMode === '30d') {
        return d >= cutoff30ISO;
      }
      if (customFrom && d < customFrom) return false;
      if (customTo && d > customTo) return false;
      return true;
    });
  }, [transactions, periodMode, selectedMonth, customFrom, customTo]);

  const periodAnalytics = React.useMemo(() => {
    let income = 0;
    let expense = 0;
    const catTotals = new Map<string, number>();

    for (const t of periodConsideredTxs) {
      if (t.type === 'income') {
        income += t.amount;
      } else if (t.type === 'expense' || t.type === 'credit_card_expense') {
        expense += t.amount;
        const cid = t.category_id || 'cat-outros';
        catTotals.set(cid, (catTotals.get(cid) || 0) + t.amount);
      }
    }

    const result = income - expense;
    const savingsRate = income > 0 ? (result / income) * 100 : 0;

    const categoryBreakdown: CategoryBreakdown[] = Array.from(catTotals.entries())
      .map(([cid, amount]) => {
        const cat =
          categories.find((c) => c.id === cid) ||
          SYSTEM_CATEGORIES.find((c) => c.id === cid) ||
          SYSTEM_CATEGORIES[SYSTEM_CATEGORIES.length - 1];
        return {
          category_id: cid,
          category_name: cat.name,
          color: cat.color || '#94a3b8',
          amount,
          percentage: expense > 0 ? Math.round((amount / expense) * 1000) / 10 : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount);

    const completedCount = periodConsideredTxs.filter((t) => t.status === 'completed').length;
    const paymentScore =
      periodConsideredTxs.length > 0
        ? Math.round((completedCount / periodConsideredTxs.length) * 100)
        : 100;

    return {
      income,
      expense,
      result,
      savingsRate,
      categoryBreakdown,
      paymentScore,
      recentTxs: periodConsideredTxs.slice(0, 6),
    };
  }, [periodConsideredTxs, categories]);

  const totalCreditLimit = React.useMemo(
    () => cards.reduce((sum, c) => sum + (c.credit_limit || 0), 0),
    [cards]
  );
  const creditUtilizationPct =
    totalCreditLimit > 0 ? Math.min((metrics.openInvoicesTotal / totalCreditLimit) * 100, 100) : 0;

  const healthScore = React.useMemo(() => {
    if (periodAnalytics.income <= 0 && periodAnalytics.expense <= 0) return 0;
    return Math.round(Math.max(0, Math.min(100, 50 + periodAnalytics.savingsRate * 1.2)));
  }, [periodAnalytics.income, periodAnalytics.expense, periodAnalytics.savingsRate]);

  const periodLabel = React.useMemo(() => {
    if (periodMode === 'month') return selectedMonth;
    if (periodMode === '30d') return 'Últimos 30 dias';
    if (customFrom && customTo) return `${formatDate(customFrom)} – ${formatDate(customTo)}`;
    if (customFrom) return `Desde ${formatDate(customFrom)}`;
    if (customTo) return `Até ${formatDate(customTo)}`;
    return 'Período personalizado';
  }, [periodMode, selectedMonth, customFrom, customTo]);

  const goToTransaction = (tx: PersistedTransaction) => {
    router.push(`/transacoes?tx=${encodeURIComponent(tx.id)}`);
  };

  return (
    <AppShell>
      {/* Header + Custom Date Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Visão Geral
          </h1>

          <div className="flex lg:hidden items-center gap-2 px-3 py-1.5 rounded-full bg-card border border-border/70">
            <span
              className={`flex h-2 w-2 rounded-full ${
                isSyncing ? 'bg-amber-400 animate-ping' : 'bg-emerald-400'
              }`}
            />
            <span className="text-xs font-medium text-foreground">
              {isSyncing
                ? 'Sincronizando...'
                : pluggyItems.length > 0
                  ? `${pluggyItems.length} banco(s)`
                  : 'Conectado'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Period Mode Pills */}
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-card border border-border/70">
            <Calendar className="w-3.5 h-3.5 text-muted-foreground ml-2 mr-0.5" />
            {(
              [
                { id: 'month', label: selectedMonth },
                { id: '30d', label: '30 dias' },
                { id: 'custom', label: 'Por data' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriodMode(tab.id)}
                className={cn(
                  'px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap',
                  periodMode === tab.id
                    ? 'bg-foreground text-background shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Custom From / To Date Pickers */}
          {periodMode === 'custom' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-8 rounded-full border border-input bg-card px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                aria-label="Data inicial"
              />
              <span className="text-xs text-muted-foreground">até</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-8 rounded-full border border-input bg-card px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                aria-label="Data final"
              />
            </div>
          )}

          {/* Desktop Connection Pill */}
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-full bg-card border border-border/70">
            <span
              className={`flex h-2 w-2 rounded-full ${
                isSyncing ? 'bg-amber-400 animate-ping' : 'bg-emerald-400'
              }`}
            />
            <span className="text-xs font-medium text-foreground">
              {isSyncing
                ? 'Sincronizando...'
                : pluggyItems.length > 0
                  ? `${pluggyItems.length} banco(s)`
                  : 'Conectado'}
            </span>
          </div>
        </div>
      </div>

      {!hasAnyData && (
        <Card className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-dashed">
          <div className="flex items-center gap-2.5 text-sm font-medium text-foreground">
            <Building2 className="w-4 h-4 text-blue-400 shrink-0" />
            <span>Nenhum banco conectado</span>
          </div>
          <Link href="/integracoes">
            <Button size="sm" className="rounded-full bg-foreground text-background hover:bg-foreground/90">
              Conectar Banco
            </Button>
          </Link>
        </Card>
      )}

      {/* BENTO ROW 1: Hero 12-Month Chart (8 cols) + Compact Period Summary Card (4 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8">
          <HeroBarChart data={yearlySeries} />
        </div>

        <Card className="lg:col-span-4 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">Resumo do Período</span>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-secondary/80 border border-border/60 text-foreground">
                {periodLabel}
              </span>
            </div>
            <div
              className={cn(
                'text-2xl sm:text-3xl font-bold tracking-tight tabular-nums pt-1',
                periodAnalytics.result >= 0 ? 'text-emerald-400' : 'text-rose-400'
              )}
            >
              {formatCurrency(periodAnalytics.result)}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {periodConsideredTxs.length} movimentação(ões) considerada(s)
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-secondary/70 dark:bg-[#17171d] border border-border/60 p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-400" />
                <span>Entradas</span>
              </div>
              <div className="mt-1 text-base font-bold tabular-nums text-emerald-400">
                {formatCurrency(periodAnalytics.income)}
              </div>
            </div>

            <div className="rounded-2xl bg-secondary/70 dark:bg-[#17171d] border border-border/60 p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <ArrowUpRight className="w-3.5 h-3.5 text-rose-400" />
                <span>Saídas</span>
              </div>
              <div className="mt-1 text-base font-bold tabular-nums text-rose-400">
                {formatCurrency(periodAnalytics.expense)}
              </div>
            </div>
          </div>

          <AccelerationGauge
            label="Poupança"
            value={Math.max(0, Math.min(100, periodAnalytics.savingsRate))}
            displayValue={`${periodAnalytics.savingsRate.toFixed(0)}%`}
            tone="health"
            segments={24}
            compact
          />
        </Card>
      </section>

      {/* BENTO ROW 2: 4 Clean KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          title="Saldo Disponível"
          value={metrics.totalAvailableBalance}
          icon={Wallet}
          variant="income"
          allowPrivacyToggle
        />

        <MetricCard
          title="Patrimônio Líquido"
          value={metrics.netWorth}
          icon={ShieldCheck}
          variant="info"
          allowPrivacyToggle
        />

        <MetricCard
          title="Resultado do Período"
          value={periodAnalytics.result}
          icon={Scale}
          variant={periodAnalytics.result >= 0 ? 'income' : 'expense'}
          badgeText={periodAnalytics.result >= 0 ? 'Superávit' : 'Déficit'}
          badgeVariant={periodAnalytics.result >= 0 ? 'success' : 'destructive'}
        />

        <MetricCard
          title="Faturas"
          value={metrics.openInvoicesTotal}
          icon={CreditCard}
          variant="expense"
          badgeText={`${cards.length} cartão(ões)`}
          badgeVariant="outline"
        />
      </section>

      {/* BENTO ROW 3: Acceleration Gauges (4) + Readable Category Donut (5) + Recent Activity (3) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-4 flex flex-col justify-between gap-4">
          <h3 className="text-[15px] font-semibold text-foreground flex items-center gap-2">
            <Gauge className="w-4 h-4 text-blue-400" />
            Termômetros
          </h3>

          <div className="space-y-3">
            <AccelerationGauge
              label="Score"
              value={healthScore}
              displayValue={`${healthScore}`}
              tone="health"
            />
            <AccelerationGauge
              label="Limite"
              value={creditUtilizationPct}
              displayValue={`${Math.round(creditUtilizationPct)}%`}
              tone="utilization"
            />
            <AccelerationGauge
              label="Meta"
              value={metrics.savingsGoalProgress}
              displayValue={`${Math.round(metrics.savingsGoalProgress)}%`}
              tone="blue"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-secondary/70 dark:bg-[#17171d] border border-border/60 p-3">
              <div className="text-[11px] text-muted-foreground">Entradas</div>
              <div className="mt-1 text-sm font-bold tabular-nums text-emerald-400">
                {formatCurrency(periodAnalytics.income)}
              </div>
            </div>

            <div className="rounded-2xl bg-secondary/70 dark:bg-[#17171d] border border-border/60 p-3">
              <div className="text-[11px] text-muted-foreground">Saídas</div>
              <div className="mt-1 text-sm font-bold tabular-nums text-rose-400">
                {formatCurrency(periodAnalytics.expense)}
              </div>
            </div>
          </div>
        </Card>

        <div className="lg:col-span-5">
          <CategoryDonutChart
            data={periodAnalytics.categoryBreakdown}
            periodLabel={periodLabel}
            transactionsOverride={periodConsideredTxs}
            onInspectTransaction={goToTransaction}
          />
        </div>

        <Card className="lg:col-span-3 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-foreground">Recentes</h3>
              <Link
                href="/transacoes"
                className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5"
              >
                Todas
                <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>

            <AccelerationGauge
              label="Efetivadas"
              value={periodAnalytics.paymentScore}
              displayValue={`${periodAnalytics.paymentScore}`}
              segments={20}
              tone="amber"
              compact
            />

            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
              {periodAnalytics.recentTxs.length === 0 ? (
                <div className="text-xs text-muted-foreground text-center py-8">
                  Sem movimentações
                </div>
              ) : (
                periodAnalytics.recentTxs.map((tx) => {
                  const isIncome = tx.type === 'income' || tx.type === 'transfer_in';
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => goToTransaction(tx)}
                      className="w-full flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-secondary/50 dark:bg-[#17171d] border border-border/60 hover:border-foreground/25 transition-colors text-xs text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-foreground truncate">
                          {tx.custom_description || tx.description}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {formatDate(tx.competence_date)}
                        </div>
                      </div>

                      <span
                        className={cn(
                          'font-semibold tabular-nums shrink-0',
                          isIncome ? 'text-emerald-400' : 'text-foreground'
                        )}
                      >
                        {isIncome ? '+' : '-'} {formatCurrency(tx.amount)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <Link
            href="/transacoes"
            className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1 pt-2 border-t border-border/50"
          >
            Ir para Transações
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </Card>
      </section>

      {/* BENTO ROW 4: CashFlow & Monthly Comparison */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <CashFlowChart data={cashFlowSeries} />
        <RevenueExpenseChart data={monthlyComparisonSeries} />
      </section>
    </AppShell>
  );
}
