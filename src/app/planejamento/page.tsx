'use client';

import * as React from 'react';
import {
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  Trash2,
  RotateCcw,
  CalendarClock,
  CheckCircle2,
  AlertTriangle,
  Wallet,
  PiggyBank,
  Target,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { AccelerationGauge } from '@/components/dashboard/AccelerationGauge';
import { useFinance } from '@/lib/store/FinanceContext';
import {
  buildDailyProjection,
  computeAvailableToSave,
  sumRemainingMonthExpenses,
  type DayRuleType,
  type PlanningItem,
} from '@/lib/finance/planning';
import { cn, formatCurrency } from '@/lib/utils';

export default function PlanejamentoPage() {
  const {
    selectedMonth,
    metrics,
    planningItems,
    planningInitialBalance,
    planningOperationalFloor,
    setPlanningConfig,
    upsertPlanningItem,
    deletePlanningItem,
    resetPlanningToDefault,
  } = useFinance();

  const [mounted, setMounted] = React.useState(false);
  const [onlyActiveDays, setOnlyActiveDays] = React.useState(true);
  const [compareDay, setCompareDay] = React.useState<number>(() => new Date().getDate());
  const [isAddModalOpen, setIsAddModalOpen] = React.useState(false);

  // Add item modal state
  const [newTitle, setNewTitle] = React.useState('');
  const [newType, setNewType] = React.useState<'income' | 'expense'>('expense');
  const [newAmount, setNewAmount] = React.useState('');
  const [newDay, setNewDay] = React.useState('5');
  const [newRule, setNewRule] = React.useState<DayRuleType>('fixed');
  const [newCategory, setNewCategory] = React.useState('Fixo');

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const projection = React.useMemo(
    () =>
      buildDailyProjection(selectedMonth, planningItems, {
        initialBalance: planningInitialBalance,
      }),
    [selectedMonth, planningItems, planningInitialBalance]
  );

  // Clamp compareDay to valid days in selectedMonth
  const clampedCompareDay = Math.min(Math.max(1, compareDay), projection.days.length || 30);
  const targetDayRow =
    projection.days.find((d) => d.day === clampedCompareDay) || projection.days[0];
  const expectedOnCompareDay = targetDayRow?.projectedBalance ?? 0;

  const realBalance = metrics.totalAvailableBalance;
  const diffFromExpected = Math.round((realBalance - expectedOnCompareDay) * 100) / 100;
  const isSurplus = diffFromExpected >= 0;

  const remainingExpensesG = React.useMemo(
    () => sumRemainingMonthExpenses(projection.days, clampedCompareDay),
    [projection.days, clampedCompareDay]
  );

  const saveResult = React.useMemo(
    () => computeAvailableToSave(realBalance, remainingExpensesG, planningOperationalFloor),
    [realBalance, remainingExpensesG, planningOperationalFloor]
  );

  const monthlySurplus = Math.round((projection.totalIncome - projection.totalExpense) * 100) / 100;
  const reserveCurrent = metrics.totalInvestments;
  const reserveTarget = metrics.savingsGoalTarget ?? 0;
  const reserveProgressPct =
    reserveTarget > 0 ? Math.min((reserveCurrent / reserveTarget) * 100, 100) : 0;

  const visibleDays = React.useMemo(
    () =>
      onlyActiveDays
        ? projection.days.filter(
            (d) => d.incomes.length > 0 || d.expenses.length > 0 || d.day === clampedCompareDay
          )
        : projection.days,
    [projection.days, onlyActiveDays, clampedCompareDay]
  );

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(newAmount);
    if (!newTitle.trim() || !Number.isFinite(numAmount) || numAmount <= 0) return;

    const item: PlanningItem = {
      id: `plan-custom-${Date.now()}`,
      title: newTitle.trim(),
      type: newType,
      amount: Math.round(numAmount * 100) / 100,
      day: Math.min(31, Math.max(1, parseInt(newDay, 10) || 1)),
      dayRule: newRule,
      category: newCategory.trim() || (newType === 'income' ? 'Renda' : 'Fixo'),
      isActive: true,
    };

    upsertPlanningItem(item);
    setNewTitle('');
    setNewAmount('');
    setIsAddModalOpen(false);
  };

  const ruleLabel = (item: PlanningItem) => {
    if (item.dayRule === 'last_day') return 'Último dia do mês';
    if (item.dayRule === 'business_before') return `Dia ${item.day} (antecipa se fds)`;
    return `Dia ${item.day}`;
  };

  const healthPct =
    projection.totalIncome > 0
      ? Math.max(
          0,
          Math.min(100, ((projection.totalIncome - projection.totalExpense) / projection.totalIncome) * 100)
        )
      : 0;

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Planejamento & Projeção Diária
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Saiba exatamente quanto você deve ter em cada dia do mês ({selectedMonth})
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => setIsAddModalOpen(true)}
          className="rounded-full bg-foreground text-background hover:bg-foreground/90 gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Item</span>
        </Button>
      </div>

      {/* BENTO ROW 1: Real vs. Expected Comparison (Today / Chosen Day) + Month Controls */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Highlight Comparison Card */}
        <Card
          className={cn(
            'lg:col-span-7 flex flex-col justify-between gap-4 border',
            isSurplus
              ? 'border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-card to-card'
              : 'border-rose-500/30 bg-gradient-to-br from-rose-500/10 via-card to-card'
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {isSurplus ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-rose-400" />
              )}
              <span className="text-sm font-semibold text-foreground">
                Dia {String(clampedCompareDay).padStart(2, '0')} ({targetDayRow?.weekdayLabel})
              </span>
            </div>

            <button
              type="button"
              onClick={() => setCompareDay(new Date().getDate())}
              className="px-3 py-1 rounded-full bg-secondary hover:bg-secondary/80 text-[11px] font-semibold text-foreground transition-colors"
            >
              Ir para Hoje
            </button>
          </div>

          {/* Interactive Sliding Timeline */}
          <div className="rounded-2xl bg-secondary/70 dark:bg-[#16161c] border border-border/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Deslize na timeline para escolher o dia</span>
              <span className="font-semibold text-foreground tabular-nums">
                Dia {String(clampedCompareDay).padStart(2, '0')} / {projection.days.length}
              </span>
            </div>

            <input
              type="range"
              min={1}
              max={projection.days.length || 30}
              value={clampedCompareDay}
              onChange={(e) => setCompareDay(Number(e.target.value))}
              className="w-full h-2 rounded-full appearance-none cursor-pointer bg-secondary accent-blue-500"
              aria-label="Timeline do mês"
            />

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {projection.days.map((d) => {
                const isSelected = d.day === clampedCompareDay;
                const hasIncome = d.incomes.length > 0;
                const hasExpense = d.expenses.length > 0;
                return (
                  <button
                    key={d.day}
                    type="button"
                    onClick={() => setCompareDay(d.day)}
                    className={cn(
                      'min-w-[34px] h-10 rounded-xl flex flex-col items-center justify-center text-[11px] font-semibold transition-all shrink-0 tabular-nums',
                      isSelected
                        ? 'bg-blue-500 text-white shadow-md shadow-blue-500/30'
                        : 'bg-background/60 text-muted-foreground hover:text-foreground border border-border/50'
                    )}
                  >
                    <span>{String(d.day).padStart(2, '0')}</span>
                    <span className="flex items-center gap-0.5 mt-0.5 h-1">
                      {hasIncome && (
                        <span
                          className={cn(
                            'w-1 h-1 rounded-full',
                            isSelected ? 'bg-white' : 'bg-emerald-400'
                          )}
                        />
                      )}
                      {hasExpense && (
                        <span
                          className={cn(
                            'w-1 h-1 rounded-full',
                            isSelected ? 'bg-white/80' : 'bg-rose-400'
                          )}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5-Indicator Structure */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {/* 1. Saldo esperado hoje */}
            <div className="rounded-2xl bg-secondary/70 dark:bg-[#17171d] border border-border/60 p-3.5">
              <div className="text-[11px] text-muted-foreground">
                1. Saldo esperado (dia {clampedCompareDay})
              </div>
              <div
                className={cn(
                  'text-lg font-bold tabular-nums mt-1',
                  expectedOnCompareDay >= 0 ? 'text-foreground' : 'text-rose-400'
                )}
              >
                {formatCurrency(expectedOnCompareDay)}
              </div>
            </div>

            {/* 2. Saldo bancário real */}
            <div className="rounded-2xl bg-secondary/70 dark:bg-[#17171d] border border-border/60 p-3.5">
              <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                <Wallet className="w-3 h-3" />
                2. Saldo bancário real
              </div>
              <div className="text-lg font-bold tabular-nums text-foreground mt-1">
                {formatCurrency(realBalance)}
              </div>
            </div>

            {/* 3. Desvio positivo/negativo da projeção */}
            <div
              className={cn(
                'rounded-2xl border p-3.5',
                isSurplus
                  ? 'bg-emerald-500/15 border-emerald-500/30'
                  : 'bg-rose-500/15 border-rose-500/30'
              )}
            >
              <div className="text-[11px] text-muted-foreground">
                3. Desvio ({isSurplus ? 'sobrando' : 'faltando'})
              </div>
              <div
                className={cn(
                  'text-lg font-bold tabular-nums mt-1',
                  isSurplus ? 'text-emerald-400' : 'text-rose-400'
                )}
              >
                {isSurplus ? '+' : ''}
                {formatCurrency(diffFromExpected)}
              </div>
            </div>

            {/* 4. Dinheiro efetivamente disponível para guardar (D = S - G - P) */}
            <div
              className={cn(
                'rounded-2xl border p-3.5',
                saveResult.availableToSave > 0
                  ? 'bg-blue-500/15 border-blue-500/35'
                  : 'bg-secondary/70 dark:bg-[#17171d] border-border/60'
              )}
            >
              <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                <PiggyBank className="w-3 h-3 text-blue-400" />
                4. Disponível para guardar
              </div>
              <div
                className={cn(
                  'text-lg font-bold tabular-nums mt-1',
                  saveResult.availableToSave > 0 ? 'text-blue-400' : 'text-muted-foreground'
                )}
              >
                {formatCurrency(saveResult.availableToSave)}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5 tabular-nums">
                S−G−P • Faltam {formatCurrency(saveResult.G)} de gastos
              </div>
            </div>
          </div>

          {/* 5. Separate Tracking: Progresso da Reserva Acumulada vs. Margem Mensal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <AccelerationGauge
              label="5. Reserva Acumulada"
              value={reserveProgressPct}
              displayValue={reserveTarget > 0 ? `${Math.round(reserveProgressPct)}%` : formatCurrency(reserveCurrent)}
              tone="blue"
              compact
              subtitle={
                reserveTarget > 0
                  ? `${formatCurrency(reserveCurrent)} de ${formatCurrency(reserveTarget)}`
                  : `${formatCurrency(reserveCurrent)} acumulados (defina meta em Configurações)`
              }
            />

            <AccelerationGauge
              label="Margem do Mês"
              value={healthPct}
              displayValue={`${healthPct.toFixed(0)}%`}
              tone="health"
              compact
              subtitle={`Entradas ${formatCurrency(projection.totalIncome)} • Saídas ${formatCurrency(projection.totalExpense)} • Superávit ${formatCurrency(monthlySurplus)}`}
            />
          </div>
        </Card>

        {/* Initial Balance & VA Controls */}
        <Card className="lg:col-span-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-[15px] font-semibold text-foreground flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-blue-400" />
              Base do Mês ({selectedMonth})
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Defina quanto você tinha na virada do mês (ex.: SESI do dia 30/31 anterior)
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Saldo Inicial no Dia 1 (R$)
              </label>
              <Input
                type="number"
                step="0.01"
                value={planningInitialBalance}
                onChange={(e) =>
                  setPlanningConfig({ initialBalance: Number(e.target.value) || 0 })
                }
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                <button
                  type="button"
                  onClick={() => setPlanningConfig({ initialBalance: 1620 })}
                  className="px-2.5 py-1 rounded-full bg-secondary hover:bg-secondary/80 text-[11px] font-medium text-foreground"
                >
                  Usar último SESI (R$ 1.620)
                </button>
                <button
                  type="button"
                  onClick={() => setPlanningConfig({ initialBalance: realBalance })}
                  className="px-2.5 py-1 rounded-full bg-secondary hover:bg-secondary/80 text-[11px] font-medium text-foreground"
                >
                  Usar Saldo Real
                </button>
                <button
                  type="button"
                  onClick={() => setPlanningConfig({ initialBalance: 0 })}
                  className="px-2.5 py-1 rounded-full bg-secondary hover:bg-secondary/80 text-[11px] font-medium text-muted-foreground"
                >
                  Zerar
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-blue-400" />
                Piso Operacional P (R$) — para D = S − G − P
              </label>
              <Input
                type="number"
                step="50"
                min="0"
                value={planningOperationalFloor}
                onChange={(e) =>
                  setPlanningConfig({ operationalFloor: Number(e.target.value) || 0 })
                }
              />
            </div>

            <div className="rounded-2xl bg-secondary/50 border border-border/60 p-3.5 text-xs text-muted-foreground space-y-1">
              <div className="font-semibold text-foreground">Como o ciclo funciona</div>
              <p className="leading-relaxed">
                O <strong>SESI (R$ 1.620)</strong> cai no último dia do mês anterior e entra como saldo inicial no dia 1 para cobrir Casamento (dia 4) e Casa (dia 5). As faturas do dia 7 refletem os gastos do ciclo anterior e o Vale Alimentação (R$ 1.000) já está incluído no dia 5.
              </p>
            </div>
          </div>
        </Card>
      </section>

      {/* BENTO ROW 2: Daily Projected Balance Curve */}
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-400" />
              Curva do Saldo Esperado Dia a Dia
            </h2>
            <p className="text-xs text-muted-foreground">
              Menor saldo previsto: dia {projection.lowestDay} (
              <span
                className={
                  projection.lowestBalance >= 0 ? 'text-emerald-400' : 'text-rose-400 font-semibold'
                }
              >
                {formatCurrency(projection.lowestBalance)}
              </span>
              )
            </p>
          </div>
        </div>

        <div className="h-60 w-full">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={projection.days}
                margin={{ top: 10, right: 10, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="planBalanceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" opacity={0.18} />
                <XAxis
                  dataKey="day"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: '#8b8b96' }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: '#8b8b96' }}
                  tickFormatter={(v) =>
                    Math.abs(v) >= 1000 ? `R$${(v / 1000).toFixed(1)}k` : `R$${v}`
                  }
                />
                <ReferenceLine y={0} stroke="#f43f5e" strokeDasharray="4 4" opacity={0.5} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const row = payload[0].payload;
                      return (
                        <div className="rounded-2xl border border-border/80 bg-popover/95 backdrop-blur-md p-3 shadow-xl text-xs space-y-1">
                          <div className="font-semibold text-foreground">
                            Dia {String(row.day).padStart(2, '0')} ({row.weekdayLabel})
                          </div>
                          {row.dayIncome > 0 && (
                            <div className="text-emerald-400">
                              + Entradas: {formatCurrency(row.dayIncome)}
                            </div>
                          )}
                          {row.dayExpense > 0 && (
                            <div className="text-rose-400">
                              - Saídas: {formatCurrency(row.dayExpense)}
                            </div>
                          )}
                          <div className="pt-1 border-t border-border/50 font-bold text-foreground">
                            Saldo esperado: {formatCurrency(row.projectedBalance)}
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="projectedBalance"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  fill="url(#planBalanceGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
              Carregando curva diária...
            </div>
          )}
        </div>
      </Card>

      {/* BENTO ROW 3: Day-by-Day Breakdown */}
      <Card className="p-0 overflow-hidden">
        <div className="p-5 border-b border-border/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Projeção Dia a Dia ({selectedMonth})
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Entradas em fim de semana já antecipadas para sexta-feira automaticamente
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-full bg-secondary/80 border border-border/60 self-start">
            <button
              type="button"
              onClick={() => setOnlyActiveDays(true)}
              className={cn(
                'px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap',
                onlyActiveDays
                  ? 'bg-foreground text-background shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Dias com movimentação
            </button>
            <button
              type="button"
              onClick={() => setOnlyActiveDays(false)}
              className={cn(
                'px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap',
                !onlyActiveDays
                  ? 'bg-foreground text-background shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Todos os dias
            </button>
          </div>
        </div>

        <div className="divide-y divide-border/40">
          {visibleDays.map((row) => {
            const isTargetDay = row.day === clampedCompareDay;
            return (
              <div
                key={row.day}
                onClick={() => setCompareDay(row.day)}
                className={cn(
                  'p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer transition-colors hover:bg-accent/30',
                  isTargetDay && 'bg-blue-500/10 border-l-2 border-l-blue-400'
                )}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div
                    className={cn(
                      'w-12 h-12 rounded-2xl border flex flex-col items-center justify-center shrink-0',
                      isTargetDay
                        ? 'bg-blue-500 text-white border-blue-400'
                        : 'bg-secondary/70 border-border/60 text-foreground'
                    )}
                  >
                    <span className="text-sm font-bold leading-none">
                      {String(row.day).padStart(2, '0')}
                    </span>
                    <span className="text-[10px] opacity-80 mt-0.5">{row.weekdayLabel}</span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    {row.incomes.length === 0 && row.expenses.length === 0 ? (
                      <div className="text-xs text-muted-foreground py-2">Sem lançamentos previstos</div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {row.incomes.map((inc) => (
                          <span
                            key={inc.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-medium text-emerald-400"
                          >
                            <ArrowDownLeft className="w-3 h-3" />
                            {inc.title}: +{formatCurrency(inc.amount)}
                          </span>
                        ))}
                        {row.expenses.map((exp) => (
                          <span
                            key={exp.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/25 text-[11px] font-medium text-rose-400"
                          >
                            <ArrowUpRight className="w-3 h-3" />
                            {exp.title}: -{formatCurrency(exp.amount)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-border/30">
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Saldo esperado
                  </span>
                  <span
                    className={cn(
                      'text-base font-bold tabular-nums',
                      row.projectedBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    )}
                  >
                    {formatCurrency(row.projectedBalance)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* BENTO ROW 4: Editable Planning Rules */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Regras de Renda & Gastos ({planningItems.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Ative, pause ou remova itens para ajustar sua projeção mensal
            </p>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={resetPlanningToDefault}
            className="rounded-full gap-1.5 text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar Padrão
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {planningItems.map((item) => (
            <div
              key={item.id}
              className={cn(
                'rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition-opacity',
                item.isActive
                  ? 'bg-secondary/60 dark:bg-[#17171d] border-border/70'
                  : 'bg-secondary/20 border-border/40 opacity-50'
              )}
            >
              <button
                type="button"
                onClick={() => upsertPlanningItem({ ...item, isActive: !item.isActive })}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs sm:text-sm font-semibold text-foreground truncate">
                    {item.title}
                  </span>
                  <Badge variant={item.type === 'income' ? 'success' : 'outline'} className="text-[10px]">
                    {ruleLabel(item)}
                  </Badge>
                  {item.endMonth && (
                    <Badge variant="info" className="text-[10px]">
                      até {item.endMonth}
                    </Badge>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground mt-0.5">{item.category}</div>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={cn(
                    'text-sm font-bold tabular-nums',
                    item.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                  )}
                >
                  {item.type === 'income' ? '+' : '-'} {formatCurrency(item.amount)}
                </span>
                <button
                  type="button"
                  onClick={() => deletePlanningItem(item.id)}
                  className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-rose-400"
                  title="Remover item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Add Planning Item Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Novo Item no Planejamento"
        description="Adicione uma renda ou gasto recorrente com regra de dia."
      >
        <form onSubmit={handleAddItem} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setNewType('income')}
              className={cn(
                'py-2 rounded-xl text-xs font-semibold border transition-colors',
                newType === 'income'
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                  : 'bg-secondary/50 border-border/60 text-muted-foreground'
              )}
            >
              Entrada (Renda)
            </button>
            <button
              type="button"
              onClick={() => setNewType('expense')}
              className={cn(
                'py-2 rounded-xl text-xs font-semibold border transition-colors',
                newType === 'expense'
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                  : 'bg-secondary/50 border-border/60 text-muted-foreground'
              )}
            >
              Saída (Gasto)
            </button>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Descrição</label>
            <Input
              required
              placeholder="Ex: Freelance, Academia, Parcela..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Valor (R$)</label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="0,00"
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Categoria</label>
              <Input
                placeholder="Ex: Salário, Fixo..."
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Regra de Data</label>
              <select
                value={newRule}
                onChange={(e) => setNewRule(e.target.value as DayRuleType)}
                className="w-full h-10 rounded-xl border border-input bg-secondary/50 dark:bg-[#17171d] px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="fixed">Dia fixo do mês</option>
                <option value="business_before">Dia fixo (antecipa se fds)</option>
                <option value="last_day">Último dia do mês</option>
              </select>
            </div>
            {newRule !== 'last_day' && (
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Dia (1-31)</label>
                <Input
                  type="number"
                  min="1"
                  max="31"
                  value={newDay}
                  onChange={(e) => setNewDay(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border/50">
            <Button type="button" variant="secondary" size="sm" onClick={() => setIsAddModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" size="sm" className="bg-foreground text-background hover:bg-foreground/90">
              Salvar Item
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
