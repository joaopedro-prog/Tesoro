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
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { MetricCard } from '@/components/dashboard/MetricCard';
import { HeroBarChart } from '@/components/dashboard/HeroBarChart';
import { BentoCalendarWidget } from '@/components/dashboard/BentoCalendarWidget';
import { AccelerationGauge } from '@/components/dashboard/AccelerationGauge';
import { CategoryDonutChart } from '@/components/dashboard/CategoryDonutChart';
import { CashFlowChart } from '@/components/dashboard/CashFlowChart';
import { RevenueExpenseChart } from '@/components/dashboard/RevenueExpenseChart';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useFinance, type PersistedTransaction } from '@/lib/store/FinanceContext';
import { cn, formatCurrency, formatDate } from '@/lib/utils';

export default function DashboardPage() {
  const router = useRouter();
  const {
    accounts,
    cards,
    transactions,
    pluggyItems,
    selectedMonth,
    setSelectedMonth,
    isSyncing,
    metrics,
    savingsRate,
    cashFlowSeries,
    monthlyComparisonSeries,
    yearlySeries,
    categoryBreakdown,
  } = useFinance();

  const [selectedDay, setSelectedDay] = React.useState<string | null>(null);

  const hasAnyData = accounts.length > 0 || cards.length > 0 || transactions.length > 0;

  const totalCreditLimit = React.useMemo(
    () => cards.reduce((sum, c) => sum + (c.credit_limit || 0), 0),
    [cards]
  );
  const creditUtilizationPct =
    totalCreditLimit > 0 ? Math.min((metrics.openInvoicesTotal / totalCreditLimit) * 100, 100) : 0;

  const healthScore = React.useMemo(() => {
    if (metrics.monthlyIncome <= 0 && metrics.monthlyExpense <= 0) return 0;
    return Math.round(Math.max(0, Math.min(100, 50 + savingsRate * 1.2)));
  }, [metrics.monthlyIncome, metrics.monthlyExpense, savingsRate]);

  const monthConsideredTxs = React.useMemo(
    () =>
      transactions.filter(
        (t) =>
          t.status !== 'cancelled' &&
          t.is_considered !== false &&
          t.competence_date.startsWith(selectedMonth)
      ),
    [transactions, selectedMonth]
  );

  const paymentScore = React.useMemo(() => {
    if (monthConsideredTxs.length === 0) return 100;
    const paid = monthConsideredTxs.filter((t) => t.status === 'completed').length;
    return Math.round((paid / monthConsideredTxs.length) * 100);
  }, [monthConsideredTxs]);

  const spotlightTxs = React.useMemo(() => {
    const base = selectedDay
      ? monthConsideredTxs.filter((t) => t.competence_date.startsWith(selectedDay))
      : monthConsideredTxs;
    return base.slice(0, 6);
  }, [monthConsideredTxs, selectedDay]);

  const goToTransaction = (tx: PersistedTransaction) => {
    router.push(`/transacoes?tx=${encodeURIComponent(tx.id)}`);
  };

  return (
    <AppShell>
      {/* Clean Header */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          Visão Geral
        </h1>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-card border border-border/70">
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

      {/* BENTO ROW 1: Hero 12-Month Chart (8 cols) + Calendar (4 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8">
          <HeroBarChart data={yearlySeries} />
        </div>
        <div className="lg:col-span-4">
          <BentoCalendarWidget
            selectedMonth={selectedMonth}
            onMonthChange={(m) => {
              setSelectedDay(null);
              setSelectedMonth(m);
            }}
            transactions={transactions}
            selectedDay={selectedDay}
            onSelectDay={(day) => setSelectedDay((prev) => (prev === day ? null : day))}
          />
        </div>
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
          title="Resultado Mensal"
          value={metrics.monthlyResult}
          icon={Scale}
          variant={metrics.monthlyResult >= 0 ? 'income' : 'expense'}
          badgeText={metrics.monthlyResult >= 0 ? 'Superávit' : 'Déficit'}
          badgeVariant={metrics.monthlyResult >= 0 ? 'success' : 'destructive'}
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
                {formatCurrency(metrics.monthlyIncome)}
              </div>
            </div>

            <div className="rounded-2xl bg-secondary/70 dark:bg-[#17171d] border border-border/60 p-3">
              <div className="text-[11px] text-muted-foreground">Saídas</div>
              <div className="mt-1 text-sm font-bold tabular-nums text-rose-400">
                {formatCurrency(metrics.monthlyExpense)}
              </div>
            </div>
          </div>
        </Card>

        <div className="lg:col-span-5">
          <CategoryDonutChart
            data={categoryBreakdown}
            onInspectTransaction={goToTransaction}
          />
        </div>

        <Card className="lg:col-span-3 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-foreground">
                {selectedDay ? selectedDay.split('-').reverse().join('/') : 'Recentes'}
              </h3>
              {selectedDay ? (
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className="text-[11px] text-blue-400 hover:underline"
                >
                  Limpar
                </button>
              ) : (
                <Link
                  href="/transacoes"
                  className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5"
                >
                  Todas
                  <ArrowUpRight className="w-3 h-3" />
                </Link>
              )}
            </div>

            <AccelerationGauge
              label="Efetivadas"
              value={paymentScore}
              displayValue={`${paymentScore}`}
              segments={20}
              tone="amber"
              compact
            />

            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
              {spotlightTxs.length === 0 ? (
                <div className="text-xs text-muted-foreground text-center py-8">
                  Sem movimentações
                </div>
              ) : (
                spotlightTxs.map((tx) => {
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
