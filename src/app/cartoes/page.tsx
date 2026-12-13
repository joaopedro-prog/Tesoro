'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  CreditCard as CardIcon,
  Calendar,
  Clock,
  Zap,
  Layers,
  CheckSquare,
  Square,
  Pencil,
  FileText,
  TrendingUp,
  Building2,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { AccelerationGauge } from '@/components/dashboard/AccelerationGauge';
import { TransactionDetailModal } from '@/components/modals/TransactionDetailModal';
import { useFinance, type PersistedTransaction } from '@/lib/store/FinanceContext';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import type { CreditCard as CreditCardType } from '@/types';

const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function extractInstallmentInfo(tx: PersistedTransaction): { current: number; total: number } | null {
  if (
    tx.installment_number &&
    tx.total_installments &&
    tx.total_installments >= 2 &&
    tx.installment_number <= tx.total_installments
  ) {
    return { current: tx.installment_number, total: tx.total_installments };
  }
  const match = (tx.description || '').match(/(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*\/\s*(\d{1,2})\b/i);
  if (match) {
    const curr = parseInt(match[1], 10);
    const tot = parseInt(match[2], 10);
    if (curr >= 1 && tot >= 2 && tot <= 48 && curr <= tot) {
      return { current: curr, total: tot };
    }
  }
  return null;
}

function addMonthsToYM(ym: string, offset: number): { key: string; label: string } {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y || new Date().getFullYear(), (m || 1) - 1 + offset, 1);
  const ny = d.getFullYear();
  const nm = d.getMonth() + 1;
  return {
    key: `${ny}-${String(nm).padStart(2, '0')}`,
    label: `${MONTH_SHORT[nm - 1]}/${String(ny).slice(2)}`,
  };
}

export default function CartoesPage() {
  const {
    cards,
    invoices,
    transactions,
    categories,
    selectedMonth,
    toggleTransactionConsidered,
    updateCard,
  } = useFinance();

  const [mounted, setMounted] = React.useState(false);
  const [selectedCardId, setSelectedCardId] = React.useState<string>('all');
  const [txFilter, setTxFilter] = React.useState<'all' | 'installment' | 'single'>('all');
  const [inspectedTx, setInspectedTx] = React.useState<PersistedTransaction | null>(null);
  const [editingCard, setEditingCard] = React.useState<CreditCardType | null>(null);
  const [editCardName, setEditCardName] = React.useState('');
  const [editCardColor, setEditCardColor] = React.useState('#7c3aed');

  const CARD_COLORS = [
    { label: 'Laranja Inter', value: '#ea580c' },
    { label: 'Azul Itaú', value: '#2563eb' },
    { label: 'Roxo Nubank', value: '#7c3aed' },
    { label: 'Esmeralda', value: '#059669' },
    { label: 'Obsidian', value: '#1e293b' },
    { label: 'Rosa', value: '#e11d48' },
    { label: 'Dourado', value: '#ca8a04' },
    { label: 'Índigo', value: '#4f46e5' },
  ];

  const openEditCard = (card: CreditCardType) => {
    setEditingCard(card);
    setEditCardName(card.name);
    setEditCardColor(card.color || '#7c3aed');
  };

  const handleSaveCardStyle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCard) return;
    updateCard(editingCard.id, {
      name: editCardName.trim() || editingCard.name,
      color: editCardColor,
    });
    setEditingCard(null);
  };

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const visibleCards = React.useMemo(
    () => (selectedCardId === 'all' ? cards : cards.filter((c) => c.id === selectedCardId)),
    [cards, selectedCardId]
  );

  // All credit card transactions for selected card(s)
  const cardTransactions = React.useMemo(() => {
    return transactions.filter((t) => {
      if (t.status === 'cancelled') return false;
      if (t.type !== 'credit_card_expense' && !t.credit_card_id) return false;
      if (selectedCardId !== 'all' && t.credit_card_id !== selectedCardId) return false;
      return true;
    });
  }, [transactions, selectedCardId]);

  // Transactions in the currently selected invoice month
  const currentMonthCardTxs = React.useMemo(() => {
    return cardTransactions.filter((t) => t.competence_date.startsWith(selectedMonth));
  }, [cardTransactions, selectedMonth]);

  // Considered transactions in selectedMonth for invoice totals
  const consideredMonthTxs = React.useMemo(
    () => currentMonthCardTxs.filter((t) => t.is_considered !== false),
    [currentMonthCardTxs]
  );

  const installmentSummary = React.useMemo(() => {
    let parceladoTotal = 0;
    let aVistaTotal = 0;
    const activeInstallments: Array<{
      tx: PersistedTransaction;
      current: number;
      total: number;
      remainingMonths: number;
      remainingAmount: number;
      totalPurchaseAmount: number;
      endMonthLabel: string;
      progressPct: number;
    }> = [];

    for (const tx of consideredMonthTxs) {
      const inst = extractInstallmentInfo(tx);
      if (inst) {
        parceladoTotal += tx.amount;
        const remainingMonths = Math.max(inst.total - inst.current, 0);
        const endInfo = addMonthsToYM(selectedMonth, remainingMonths);
        activeInstallments.push({
          tx,
          current: inst.current,
          total: inst.total,
          remainingMonths,
          remainingAmount: remainingMonths * tx.amount,
          totalPurchaseAmount: inst.total * tx.amount,
          endMonthLabel: endInfo.label,
          progressPct: Math.round((inst.current / inst.total) * 100),
        });
      } else {
        aVistaTotal += tx.amount;
      }
    }

    // Fallback to synced invoice balance if Pluggy synced invoice total but no individual txs yet
    const syncedInvoiceTotal = invoices
      .filter(
        (inv) =>
          (selectedCardId === 'all' || inv.card_id === selectedCardId) &&
          inv.reference_month === selectedMonth
      )
      .reduce((s, inv) => s + inv.total_amount, 0);

    const txTotal = parceladoTotal + aVistaTotal;
    const invoiceTotal = txTotal > 0 ? txTotal : syncedInvoiceTotal;
    const parceladoPct = invoiceTotal > 0 ? (parceladoTotal / invoiceTotal) * 100 : 0;

    return {
      parceladoTotal,
      aVistaTotal,
      invoiceTotal,
      parceladoPct,
      activeInstallments: activeInstallments.sort((a, b) => b.remainingAmount - a.remainingAmount),
    };
  }, [consideredMonthTxs, invoices, selectedCardId, selectedMonth]);

  // Future Invoices Projection (next 8 months starting at selectedMonth)
  const futureInvoicesSeries = React.useMemo(() => {
    const months = Array.from({ length: 8 }, (_, i) => addMonthsToYM(selectedMonth, i));

    return months.map((m, monthOffset) => {
      // 1. Transactions already dated in that month
      const directTxs = cardTransactions.filter(
        (t) => t.is_considered !== false && t.competence_date.startsWith(m.key)
      );

      let aVista = 0;
      let parcelado = 0;

      for (const tx of directTxs) {
        const inst = extractInstallmentInfo(tx);
        if (inst) parcelado += tx.amount;
        else aVista += tx.amount;
      }

      // 2. Project future installments from active installments in selectedMonth
      if (monthOffset > 0) {
        for (const item of installmentSummary.activeInstallments) {
          if (monthOffset <= item.remainingMonths) {
            // Avoid double counting if the bank already posted a transaction for that exact installment in month m
            const alreadyPosted = directTxs.some(
              (dt) =>
                (dt.description === item.tx.description ||
                  (dt.installment_group_id &&
                    dt.installment_group_id === item.tx.installment_group_id)) &&
                Math.abs(dt.amount - item.tx.amount) < 0.02
            );
            if (!alreadyPosted) {
              parcelado += item.tx.amount;
            }
          }
        }
      } else if (aVista + parcelado === 0 && installmentSummary.invoiceTotal > 0) {
        aVista = installmentSummary.invoiceTotal;
      }

      return {
        key: m.key,
        month: m.label,
        parcelado: Math.round(parcelado * 100) / 100,
        aVista: Math.round(aVista * 100) / 100,
        total: Math.round((parcelado + aVista) * 100) / 100,
      };
    });
  }, [cardTransactions, selectedMonth, installmentSummary]);

  const futureStats = React.useMemo(() => {
    const total8m = futureInvoicesSeries.reduce((s, p) => s + p.total, 0);
    const nonZeroMonths = futureInvoicesSeries.filter((p) => p.total > 0);
    const avg = nonZeroMonths.length > 0 ? total8m / nonZeroMonths.length : 0;
    const highest = Math.max(...futureInvoicesSeries.map((p) => p.total), 0);
    return { total8m, avg, highest };
  }, [futureInvoicesSeries]);

  const filteredDetailTxs = React.useMemo(() => {
    return currentMonthCardTxs.filter((tx) => {
      const isInst = Boolean(extractInstallmentInfo(tx));
      if (txFilter === 'installment') return isInst;
      if (txFilter === 'single') return !isInst;
      return true;
    });
  }, [currentMonthCardTxs, txFilter]);

  const getCategoryName = (catId?: string) =>
    categories.find((c) => c.id === catId)?.name || 'Geral';

  const getCardName = (cardId?: string) =>
    cards.find((c) => c.id === cardId)?.name || 'Cartão';

  const primaryCard = visibleCards[0];

  return (
    <AppShell>
      {/* Header & Card Filter Pills */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Cartões & Detalhamento de Faturas
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Projeção de faturas futuras, compras parceladas, tempo restante e análise item a item
          </p>
        </div>

        {cards.length > 1 && (
          <div className="inline-flex items-center p-1 rounded-full bg-card border border-border/70 self-start max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => setSelectedCardId('all')}
              className={cn(
                'px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0',
                selectedCardId === 'all'
                  ? 'bg-foreground text-background shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Todos ({cards.length})
            </button>
            {cards.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCardId(c.id)}
                className={cn(
                  'px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0',
                  selectedCardId === c.id
                    ? 'bg-foreground text-background shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Empty State if no cards synced */}
      {cards.length === 0 && (
        <Card className="p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-dashed">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-400" />
              Nenhum cartão de crédito sincronizado ainda
            </p>
            <p className="text-xs text-muted-foreground">
              Conecte seu banco em Integrações para importar cartões, limites e compras parceladas automaticamente.
            </p>
          </div>
          <Link href="/integracoes">
            <Button size="sm" className="rounded-full bg-foreground text-background hover:bg-foreground/90">
              Conectar Banco
            </Button>
          </Link>
        </Card>
      )}

      {/* BENTO ROW 1: Future Invoices Chart (8 cols) + Highlight Invoice Summary Card (4 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Future Invoices Stacked Bar Chart */}
        <Card className="lg:col-span-8 flex flex-col justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-400" />
                Projeção de Faturas Futuras (8 meses)
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Parcelas já comprometidas + compras à vista projetadas mês a mês
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                Parceladas
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                À vista
              </span>
            </div>
          </div>

          <div className="h-56 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={futureInvoicesSeries}
                  margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" opacity={0.18} />
                  <XAxis
                    dataKey="month"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#8b8b96' }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#8b8b96' }}
                    tickFormatter={(v) => (v >= 1000 ? `R$${(v / 1000).toFixed(1)}k` : `R$${v}`)}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const pt = payload[0].payload;
                        return (
                          <div className="rounded-2xl border border-border/80 bg-popover/95 backdrop-blur-md p-3 shadow-xl text-xs space-y-1">
                            <div className="font-semibold text-foreground">Fatura {pt.month}</div>
                            <div className="flex justify-between gap-4 text-indigo-400">
                              <span>Parceladas:</span>
                              <span className="font-semibold tabular-nums">
                                {formatCurrency(pt.parcelado)}
                              </span>
                            </div>
                            <div className="flex justify-between gap-4 text-emerald-400">
                              <span>À vista:</span>
                              <span className="font-semibold tabular-nums">
                                {formatCurrency(pt.aVista)}
                              </span>
                            </div>
                            <div className="pt-1 border-t border-border/50 flex justify-between gap-4 font-bold text-foreground">
                              <span>Total:</span>
                              <span className="tabular-nums">{formatCurrency(pt.total)}</span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar
                    dataKey="parcelado"
                    stackId="fatura"
                    fill="#6366f1"
                    radius={[0, 0, 6, 6]}
                    maxBarSize={38}
                  />
                  <Bar
                    dataKey="aVista"
                    stackId="fatura"
                    fill="#10b981"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={38}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                Carregando gráfico de faturas futuras...
              </div>
            )}
          </div>

          {/* 3 Summary Stats below chart (inspired by FinAI Last 6 Months Overview) */}
          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-border/50">
            <div>
              <div className="text-base sm:text-lg font-bold tabular-nums text-foreground">
                {formatCurrency(futureStats.total8m)}
              </div>
              <div className="text-[11px] text-muted-foreground">Total Comprometido (8m)</div>
            </div>
            <div>
              <div className="text-base sm:text-lg font-bold tabular-nums text-foreground">
                {formatCurrency(futureStats.avg)}
              </div>
              <div className="text-[11px] text-muted-foreground">Média Mensal</div>
            </div>
            <div>
              <div className="text-base sm:text-lg font-bold tabular-nums text-indigo-400">
                {formatCurrency(futureStats.highest)}
              </div>
              <div className="text-[11px] text-muted-foreground">Maior Fatura Projetada</div>
            </div>
          </div>
        </Card>

        {/* Highlight Invoice Summary Card (inspired by reference Invoice Amount gradient card) */}
        <div className="lg:col-span-4 rounded-3xl p-6 text-white bg-gradient-to-br from-indigo-600 via-blue-600 to-slate-900 border border-indigo-400/30 shadow-xl flex flex-col justify-between gap-5">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-white/75">
                Resumo da Fatura ({selectedMonth})
              </span>
              <div className="w-9 h-9 rounded-2xl bg-white/15 backdrop-blur-sm flex items-center justify-center">
                <CardIcon className="w-4 h-4 text-white" />
              </div>
            </div>
            <div className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums pt-1">
              {formatCurrency(installmentSummary.invoiceTotal)}
            </div>
            <p className="text-[11px] text-white/75">
              {consideredMonthTxs.length} lançamento(s) considerado(s) neste ciclo
            </p>
          </div>

          <div className="space-y-2.5 text-xs bg-black/20 rounded-2xl p-4 border border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-white/70">Compras a prazo</span>
              <span className="font-semibold tabular-nums">
                {formatCurrency(installmentSummary.parceladoTotal)} (
                {installmentSummary.parceladoPct.toFixed(0)}%)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-white/70">Compras à vista</span>
              <span className="font-semibold tabular-nums">
                {formatCurrency(installmentSummary.aVistaTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-white/70">Parcelamentos ativos</span>
              <span className="font-semibold tabular-nums">
                {installmentSummary.activeInstallments.length} compra(s)
              </span>
            </div>
            {primaryCard && (
              <>
                <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                  <span className="text-white/70">Fechamento / Melhor dia</span>
                  <span className="font-semibold">Todo dia {primaryCard.closing_day}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-white/70">Vencimento</span>
                  <span className="font-semibold">Todo dia {primaryCard.due_day}</span>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* BENTO ROW 2: Connected Credit Cards with Acceleration Gauge (NO "Aberta", NO "Pagar Fatura") */}
      {visibleCards.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {visibleCards.map((card) => {
            const usedLimit = Math.max((card.credit_limit || 0) - (card.available_limit || 0), 0);
            const limitPercentage = Math.min(
              ((usedLimit || 0) / (card.credit_limit || 1)) * 100,
              100
            );

            return (
              <Card key={card.id} hoverEffect className="flex flex-col justify-between gap-4">
                <div
                  className="rounded-2xl p-5 text-white shadow-lg relative overflow-hidden"
                  style={{
                    background: `linear-gradient(135deg, ${card.color || '#312e81'}, #09090b)`,
                  }}
                >
                  <div className="flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-bold tracking-widest opacity-70">
                        {card.brand}
                      </span>
                      <h3 className="text-base font-bold mt-0.5 truncate">{card.name}</h3>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditCard(card)}
                        className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
                        title="Personalizar nome e cor do cartão"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <CardIcon className="w-6 h-6 opacity-80" />
                    </div>
                  </div>

                  <div className="mt-7 flex justify-between items-end">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider opacity-70 block">
                        Limite Total
                      </span>
                      <span className="text-lg font-bold tabular-nums">
                        {formatCurrency(card.credit_limit)}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] uppercase tracking-wider opacity-70 block">
                        Melhor Dia
                      </span>
                      <span className="text-sm font-semibold flex items-center gap-1 justify-end">
                        <Zap className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        Dia {card.closing_day}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Acceleration Gauge for Limit Utilization */}
                <AccelerationGauge
                  label="Uso do Limite"
                  value={limitPercentage}
                  displayValue={`${Math.round(limitPercentage)}%`}
                  tone="utilization"
                  subtitle={`Utilizado: ${formatCurrency(usedLimit)} • Disponível: ${formatCurrency(card.available_limit || 0)}`}
                />

                {/* Billing Cycle Details */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-secondary/60 dark:bg-[#17171d] border border-border/60">
                    <Calendar className="w-4 h-4 text-blue-400 shrink-0" />
                    <div>
                      <span className="text-muted-foreground block text-[10px]">Fechamento</span>
                      <span className="font-semibold text-foreground">Todo dia {card.closing_day}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-secondary/60 dark:bg-[#17171d] border border-border/60">
                    <Clock className="w-4 h-4 text-indigo-400 shrink-0" />
                    <div>
                      <span className="text-muted-foreground block text-[10px]">Vencimento</span>
                      <span className="font-semibold text-foreground">Todo dia {card.due_day}</span>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </section>
      )}

      {/* BENTO ROW 3: Active Installments ("Compras a Prazo") with Time Remaining & Acceleration Bars */}
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-400" />
              Compras a Prazo (Parcelamentos Ativos)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Veja exatamente qual parcela está sendo cobrada, quanto falta pagar e quando termina
            </p>
          </div>
          <Badge variant="outline" className="self-start sm:self-auto">
            {installmentSummary.activeInstallments.length} parcelamento(s)
          </Badge>
        </div>

        {installmentSummary.activeInstallments.length === 0 ? (
          <div className="rounded-2xl bg-secondary/40 border border-dashed border-border/70 p-6 text-center text-xs text-muted-foreground">
            Nenhuma compra parcelada identificada em {selectedMonth}. Compras com parcela (ex: 3/10) aparecem aqui automaticamente com contagem regressiva e projeção nas faturas futuras.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {installmentSummary.activeInstallments.map((item) => (
              <div
                key={item.tx.id}
                onClick={() => setInspectedTx(item.tx)}
                className="rounded-2xl bg-secondary/60 dark:bg-[#17171d] border border-border/70 hover:border-foreground/25 p-4 space-y-3 transition-all cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-foreground truncate">
                        {item.tx.custom_description || item.tx.description}
                      </span>
                      <Badge variant="info" className="text-[10px]">
                        Parcela {item.current}/{item.total}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-foreground/80 font-medium truncate max-w-[180px]">
                        {getCardName(item.tx.credit_card_id)}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {getCategoryName(item.tx.category_id)}
                      </Badge>
                      <span className="text-indigo-400 font-medium">
                        {item.remainingMonths === 0
                          ? 'Última parcela este mês!'
                          : `Faltam ${item.remainingMonths} ${item.remainingMonths === 1 ? 'mês' : 'meses'} (até ${item.endMonthLabel})`}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-base font-bold tabular-nums text-foreground">
                      {formatCurrency(item.tx.amount)}
                      <span className="text-[10px] font-normal text-muted-foreground">/mês</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground tabular-nums">
                      Restam {formatCurrency(item.remainingAmount)}
                    </div>
                  </div>
                </div>

                <AccelerationGauge
                  label="Progresso"
                  value={item.progressPct}
                  displayValue={`${item.progressPct}%`}
                  segments={26}
                  tone="blue"
                  compact
                  className="bg-background/50"
                  subtitle={`Valor total estimado da compra: ${formatCurrency(item.totalPurchaseAmount)}`}
                />
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* BENTO ROW 4: Invoice Breakdown Grouped By Each Card */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Fatura por Cartão ({selectedMonth})
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Lançamentos separados por cada cartão — clique para analisar ou editar
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-full bg-card border border-border/60 self-start">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'installment', label: 'A Prazo' },
                { id: 'single', label: 'À Vista' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTxFilter(tab.id)}
                className={cn(
                  'px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap',
                  txFilter === tab.id
                    ? 'bg-foreground text-background shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {visibleCards.length === 0 && filteredDetailTxs.length === 0 ? (
          <Card className="p-8 text-center text-xs text-muted-foreground">
            Nenhum lançamento de cartão encontrado em {selectedMonth}.
          </Card>
        ) : (
          <div className="space-y-5">
            {(visibleCards.length > 0
              ? visibleCards.map((card) => ({
                  id: card.id,
                  name: card.name,
                  brand: card.brand,
                  color: card.color || '#6366f1',
                  closingDay: card.closing_day,
                  dueDay: card.due_day,
                  txs: filteredDetailTxs.filter((tx) => tx.credit_card_id === card.id),
                }))
              : [
                  {
                    id: 'unassigned',
                    name: 'Cartão de Crédito',
                    brand: '',
                    color: '#6366f1',
                    closingDay: undefined,
                    dueDay: undefined,
                    txs: filteredDetailTxs,
                  },
                ]
            ).map((group) => {
              const groupTotal = group.txs
                .filter((t) => t.is_considered !== false)
                .reduce((s, t) => s + t.amount, 0);

              return (
                <Card key={group.id} className="p-0 overflow-hidden">
                  {/* Card Section Header */}
                  <div className="px-5 py-4 border-b border-border/50 bg-secondary/40 dark:bg-[#16161c] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: group.color }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-semibold text-foreground truncate">
                            {group.name}
                          </h3>
                          {group.brand && (
                            <Badge variant="outline" className="text-[10px]">
                              {group.brand}
                            </Badge>
                          )}
                        </div>
                        {group.closingDay && group.dueDay && (
                          <div className="text-[11px] text-muted-foreground">
                            Fecha dia {group.closingDay} • Vence dia {group.dueDay} •{' '}
                            {group.txs.length} lançamento(s)
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        Total na fatura
                      </div>
                      <div className="text-base font-bold tabular-nums text-foreground">
                        {formatCurrency(groupTotal)}
                      </div>
                    </div>
                  </div>

                  {/* Mobile Card List (< md) */}
                  <div className="md:hidden divide-y divide-border/40">
                    {group.txs.length === 0 ? (
                      <div className="py-8 px-4 text-center text-xs text-muted-foreground">
                        Nenhum lançamento neste cartão em {selectedMonth}.
                      </div>
                    ) : (
                      group.txs.map((tx) => {
                        const considered = tx.is_considered !== false;
                        const inst = extractInstallmentInfo(tx);
                        const remaining = inst ? Math.max(inst.total - inst.current, 0) : 0;
                        const endLabel = inst
                          ? addMonthsToYM(selectedMonth, remaining).label
                          : null;

                        return (
                          <div
                            key={`mob-card-${tx.id}`}
                            onClick={() => setInspectedTx(tx)}
                            className={cn(
                              'p-4 flex items-start justify-between gap-3 active:bg-accent/40 transition-colors cursor-pointer',
                              !considered && 'opacity-55'
                            )}
                          >
                            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleTransactionConsidered(tx.id);
                                }}
                                className="mt-0.5 text-muted-foreground hover:text-emerald-400 shrink-0"
                                title={considered ? 'Desconsiderar' : 'Considerar'}
                              >
                                {considered ? (
                                  <CheckSquare className="w-4 h-4 text-emerald-400" />
                                ) : (
                                  <Square className="w-4 h-4" />
                                )}
                              </button>

                              <div className="min-w-0 flex-1 space-y-1">
                                <div
                                  className={cn(
                                    'text-sm font-medium truncate',
                                    considered
                                      ? 'text-foreground'
                                      : 'line-through text-muted-foreground'
                                  )}
                                >
                                  {tx.custom_description || tx.description}
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                                  <span>{formatDate(tx.competence_date)}</span>
                                  {inst ? (
                                    <Badge variant="info" className="text-[10px]">
                                      {inst.current}/{inst.total} •{' '}
                                      {remaining === 0 ? 'Última' : `até ${endLabel}`}
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="text-[10px]">
                                      À vista
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0 space-y-1">
                              <div
                                className={cn(
                                  'text-sm font-bold tabular-nums',
                                  considered
                                    ? 'text-foreground'
                                    : 'line-through text-muted-foreground'
                                )}
                              >
                                {formatCurrency(tx.amount)}
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                {getCategoryName(tx.category_id)}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Desktop Card Transactions Table (md+) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-border/40 bg-secondary/20 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          <th className="py-2.5 px-3 text-center w-12">Consid.</th>
                          <th className="py-2.5 px-4">Data</th>
                          <th className="py-2.5 px-4">Compra</th>
                          <th className="py-2.5 px-4">Modalidade</th>
                          <th className="py-2.5 px-4">Categoria</th>
                          <th className="py-2.5 px-4 text-right">Valor</th>
                          <th className="py-2.5 px-3 w-10" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40 text-sm">
                        {group.txs.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                              Nenhum lançamento neste cartão em {selectedMonth}.
                            </td>
                          </tr>
                        ) : (
                          group.txs.map((tx) => {
                            const considered = tx.is_considered !== false;
                            const inst = extractInstallmentInfo(tx);
                            const remaining = inst ? Math.max(inst.total - inst.current, 0) : 0;
                            const endLabel = inst
                              ? addMonthsToYM(selectedMonth, remaining).label
                              : null;

                            return (
                              <tr
                                key={tx.id}
                                onClick={() => setInspectedTx(tx)}
                                className={cn(
                                  'hover:bg-accent/40 transition-colors cursor-pointer',
                                  !considered && 'opacity-55'
                                )}
                              >
                                <td
                                  className="py-3 px-3 text-center"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleTransactionConsidered(tx.id);
                                  }}
                                >
                                  <button
                                    type="button"
                                    className="text-muted-foreground hover:text-emerald-400"
                                    title={considered ? 'Desconsiderar' : 'Considerar'}
                                  >
                                    {considered ? (
                                      <CheckSquare className="w-4 h-4 text-emerald-400 mx-auto" />
                                    ) : (
                                      <Square className="w-4 h-4 mx-auto" />
                                    )}
                                  </button>
                                </td>
                                <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                                  {formatDate(tx.competence_date)}
                                </td>
                                <td className="py-3 px-4">
                                  <div
                                    className={cn(
                                      'font-medium text-xs sm:text-sm',
                                      considered
                                        ? 'text-foreground'
                                        : 'line-through text-muted-foreground'
                                    )}
                                  >
                                    {tx.custom_description || tx.description}
                                  </div>
                                  {tx.notes && (
                                    <div className="text-[11px] text-blue-400 flex items-center gap-1 mt-0.5">
                                      <FileText className="w-3 h-3 shrink-0" />
                                      <span className="truncate max-w-xs">{tx.notes}</span>
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  {inst ? (
                                    <div className="space-y-0.5">
                                      <Badge variant="info" className="text-[10px]">
                                        A prazo • {inst.current}/{inst.total}
                                      </Badge>
                                      <div className="text-[10px] text-muted-foreground">
                                        {remaining === 0
                                          ? 'Última parcela'
                                          : `Faltam ${remaining}m (até ${endLabel})`}
                                      </div>
                                    </div>
                                  ) : (
                                    <Badge variant="outline" className="text-[10px]">
                                      À vista
                                    </Badge>
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  <Badge variant="outline">{getCategoryName(tx.category_id)}</Badge>
                                </td>
                                <td
                                  className={cn(
                                    'py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap',
                                    considered
                                      ? 'text-foreground'
                                      : 'line-through text-muted-foreground'
                                  )}
                                >
                                  {formatCurrency(tx.amount)}
                                </td>
                                <td className="py-3 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setInspectedTx(tx);
                                    }}
                                    className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground"
                                    title="Analisar transação"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Deep Transaction Inspector Modal */}
      <TransactionDetailModal
        transaction={inspectedTx}
        onClose={() => setInspectedTx(null)}
      />

      {/* Customize Card Name & Color Modal */}
      <Modal
        isOpen={Boolean(editingCard)}
        onClose={() => setEditingCard(null)}
        title="Personalizar Cartão"
        description="Escolha um nome fácil de identificar e uma cor para diferenciar este cartão."
      >
        <form onSubmit={handleSaveCardStyle} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
              Nome do Cartão
            </label>
            <Input
              required
              placeholder="Ex: Itaú Platinum, Inter Principal..."
              value={editCardName}
              onChange={(e) => setEditCardName(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground block">
              Cor do Cartão
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {CARD_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setEditCardColor(c.value)}
                  className={cn(
                    'w-8 h-8 rounded-full border-2 transition-transform',
                    editCardColor === c.value
                      ? 'border-white scale-110 shadow-md'
                      : 'border-transparent opacity-80 hover:opacity-100'
                  )}
                  style={{ backgroundColor: c.value }}
                  title={c.label}
                />
              ))}
              <input
                type="color"
                value={editCardColor}
                onChange={(e) => setEditCardColor(e.target.value)}
                className="w-8 h-8 rounded-full border border-border bg-transparent cursor-pointer"
                title="Cor personalizada"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border/50">
            <Button type="button" variant="secondary" size="sm" onClick={() => setEditingCard(null)}>
              Cancelar
            </Button>
            <Button type="submit" size="sm" className="bg-foreground text-background hover:bg-foreground/90">
              Salvar Cartão
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
