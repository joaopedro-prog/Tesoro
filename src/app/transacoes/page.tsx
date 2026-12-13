'use client';

import * as React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  CreditCard,
  Wallet,
  Search,
  Plus,
  Zap,
  CheckSquare,
  Square,
  FileText,
  Pencil,
  Calendar,
  Clock,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { NewTransactionModal } from '@/components/modals/NewTransactionModal';
import { TransactionDetailModal } from '@/components/modals/TransactionDetailModal';
import { useFinance, type PersistedTransaction } from '@/lib/store/FinanceContext';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import type { TransactionType } from '@/types';

type DatePreset = 'month' | '30d' | 'all' | 'custom';

export default function TransacoesPage() {
  const {
    transactions,
    accounts,
    categories,
    cards,
    selectedMonth,
    addTransaction,
    toggleTransactionConsidered,
    markBillPaid,
  } = useFinance();

  const [search, setSearch] = React.useState('');
  const [selectedType, setSelectedType] = React.useState<string>('all');
  const [selectedOrigin, setSelectedOrigin] = React.useState<string>('all');
  const [datePreset, setDatePreset] = React.useState<DatePreset>('month');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [showFuture, setShowFuture] = React.useState(false);
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [inspectedTx, setInspectedTx] = React.useState<PersistedTransaction | null>(null);

  // Deep-link support: /transacoes?tx=<id> opens that transaction in the inspector modal
  React.useEffect(() => {
    if (typeof window === 'undefined' || transactions.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const txId = params.get('tx');
    if (txId) {
      const found = transactions.find((t) => t.id === txId);
      if (found) {
        setInspectedTx(found);
      }
    }
  }, [transactions]);

  const matchesCommonFilters = React.useCallback(
    (t: PersistedTransaction, applyDateFilter: boolean) => {
      if (search.trim()) {
        const query = search.toLowerCase();
        const originLabel = (
          t.credit_card_id
            ? cards.find((c) => c.id === t.credit_card_id)?.name || ''
            : accounts.find((a) => a.id === t.account_id)?.name || ''
        ).toLowerCase();
        const matchesDesc = t.description.toLowerCase().includes(query);
        const matchesCustom = t.custom_description?.toLowerCase().includes(query) || false;
        const matchesNotes = t.notes?.toLowerCase().includes(query) || false;
        const matchesOrigin = originLabel.includes(query);
        if (!matchesDesc && !matchesCustom && !matchesNotes && !matchesOrigin) return false;
      }

      if (selectedOrigin !== 'all') {
        if (t.account_id !== selectedOrigin && t.credit_card_id !== selectedOrigin) {
          return false;
        }
      }

      if (selectedType !== 'all') {
        if (selectedType === 'excluded' && t.is_considered !== false) return false;
        if (selectedType === 'income' && t.type !== 'income') return false;
        if (selectedType === 'expense' && t.type !== 'expense') return false;
        if (selectedType === 'transfer' && !t.type.includes('transfer')) return false;
        if (selectedType === 'card' && t.type !== 'credit_card_expense') return false;
        if (
          selectedType === 'pix' &&
          t.operation_type !== 'PIX' &&
          !t.description.toLowerCase().includes('pix')
        ) {
          return false;
        }
      }

      if (applyDateFilter) {
        const txDate = t.competence_date.slice(0, 10);
        if (datePreset === 'month') {
          if (!txDate.startsWith(selectedMonth)) return false;
        } else if (datePreset === '30d') {
          const cutoff = new Date();
          cutoff.setDate(cutoff.getDate() - 30);
          const cutoffISO = cutoff.toISOString().slice(0, 10);
          if (txDate < cutoffISO) return false;
        } else if (datePreset === 'custom') {
          if (dateFrom && txDate < dateFrom) return false;
          if (dateTo && txDate > dateTo) return false;
        }
      }

      return true;
    },
    [
      search,
      selectedOrigin,
      selectedType,
      datePreset,
      dateFrom,
      dateTo,
      selectedMonth,
      accounts,
      cards,
    ]
  );

  // Main focus: ONLY already settled (completed) transactions
  const settledTransactions = React.useMemo(() => {
    return transactions.filter(
      (t) => t.status === 'completed' && matchesCommonFilters(t, true)
    );
  }, [transactions, matchesCommonFilters]);

  // Separate list: pending / future transactions
  const futureTransactions = React.useMemo(() => {
    return transactions
      .filter((t) => t.status === 'pending' && matchesCommonFilters(t, false))
      .sort((a, b) => a.competence_date.localeCompare(b.competence_date));
  }, [transactions, matchesCommonFilters]);

  const settledSummary = React.useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of settledTransactions) {
      if (t.is_considered === false) continue;
      if (t.type === 'income') income += t.amount;
      if (t.type === 'expense' || t.type === 'credit_card_expense') expense += t.amount;
    }
    return { income, expense, count: settledTransactions.length };
  }, [settledTransactions]);

  const futureTotal = React.useMemo(
    () =>
      futureTransactions
        .filter((t) => t.is_considered !== false)
        .reduce((s, t) => s + t.amount, 0),
    [futureTransactions]
  );

  const getOriginInfo = (accId?: string, cardId?: string) => {
    if (cardId) {
      const card = cards.find((c) => c.id === cardId);
      return {
        kind: 'card' as const,
        label: card?.name || 'Cartão de Crédito',
        sub: card?.brand || 'Cartão',
      };
    }
    const acc = accounts.find((a) => a.id === accId);
    return {
      kind: 'account' as const,
      label: acc?.name || 'Conta Bancária',
      sub:
        acc?.type === 'savings'
          ? 'Poupança'
          : acc?.type === 'investment'
            ? 'Investimento'
            : 'Conta',
    };
  };

  const getCategoryName = (catId?: string) => {
    return categories.find((c) => c.id === catId)?.name || 'Geral';
  };

  const getTypeIcon = (type: TransactionType, opType?: string, desc?: string) => {
    if (opType === 'PIX' || desc?.toLowerCase().includes('pix')) {
      return <Zap className="w-4 h-4 text-teal-500" />;
    }
    switch (type) {
      case 'income':
        return <ArrowDownLeft className="w-4 h-4 text-emerald-500" />;
      case 'expense':
        return <ArrowUpRight className="w-4 h-4 text-rose-500" />;
      case 'credit_card_expense':
        return <CreditCard className="w-4 h-4 text-violet-500" />;
      default:
        return <ArrowLeftRight className="w-4 h-4 text-sky-500" />;
    }
  };

  return (
    <AppShell>
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Movimentações Efetivadas
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {settledSummary.count} efetivada(s) no período • Entradas{' '}
            <span className="text-emerald-400 font-semibold">
              {formatCurrency(settledSummary.income)}
            </span>{' '}
            • Saídas{' '}
            <span className="text-rose-400 font-semibold">
              {formatCurrency(settledSummary.expense)}
            </span>
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => setIsModalOpen(true)}
          className="rounded-full bg-foreground text-background hover:bg-foreground/90 gap-2 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Lançamento</span>
        </Button>
      </div>

      {/* Filters Toolbar (Search + Date Filter + Type + Origin) */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
            <Input
              placeholder="Buscar descrição, banco, cartão..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Date Filter Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-secondary/80 border border-border/60">
              <Calendar className="w-3.5 h-3.5 text-muted-foreground ml-2 mr-0.5" />
              {(
                [
                  { id: 'month', label: selectedMonth },
                  { id: '30d', label: '30 dias' },
                  { id: 'all', label: 'Tudo' },
                  { id: 'custom', label: 'Por data' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setDatePreset(preset.id)}
                  className={cn(
                    'px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap',
                    datePreset === preset.id
                      ? 'bg-foreground text-background shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {datePreset === 'custom' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="h-8 rounded-full border border-input bg-card px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  aria-label="Data inicial"
                />
                <span className="text-xs text-muted-foreground">até</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="h-8 rounded-full border border-input bg-card px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  aria-label="Data final"
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/40">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'pix', label: 'Pix' },
              { id: 'income', label: 'Receitas' },
              { id: 'expense', label: 'Despesas' },
              { id: 'card', label: 'Cartão' },
              { id: 'transfer', label: 'Transferências' },
              { id: 'excluded', label: 'Desconsideradas' },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setSelectedType(pill.id)}
                className={cn(
                  'px-3 py-1 rounded-full text-xs font-semibold transition-all',
                  selectedType === pill.id
                    ? 'bg-foreground text-background shadow-sm'
                    : 'bg-secondary text-muted-foreground hover:text-foreground'
                )}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <select
            className="h-8 rounded-full border border-input bg-card px-3 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
            value={selectedOrigin}
            onChange={(e) => setSelectedOrigin(e.target.value)}
          >
            <option value="all">Todas Contas e Cartões</option>
            {accounts.length > 0 && (
              <optgroup label="Contas">
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    Conta: {a.name}
                  </option>
                ))}
              </optgroup>
            )}
            {cards.length > 0 && (
              <optgroup label="Cartões">
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    Cartão: {c.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>
      </Card>

      {/* Main Settled Transactions: Mobile Card List + Desktop Table */}
      <Card className="p-0 overflow-hidden">
        {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-border/40">
          {settledTransactions.length === 0 ? (
            <div className="py-12 px-4 text-center text-muted-foreground text-xs">
              Nenhuma movimentação efetivada encontrada para os filtros e datas selecionados.
            </div>
          ) : (
            settledTransactions.slice(0, 200).map((t) => {
              const isPositive = t.type === 'income' || t.type === 'transfer_in';
              const isTransfer = t.type.includes('transfer');
              const isPix =
                t.operation_type === 'PIX' || t.description.toLowerCase().includes('pix');
              const considered = t.is_considered !== false;
              const origin = getOriginInfo(t.account_id, t.credit_card_id);

              return (
                <div
                  key={`mob-${t.id}`}
                  onClick={() => setInspectedTx(t)}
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
                        toggleTransactionConsidered(t.id);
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
                          'text-sm font-medium leading-snug truncate',
                          considered ? 'text-foreground' : 'text-muted-foreground line-through'
                        )}
                      >
                        {t.custom_description || t.description}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span>{formatDate(t.competence_date)}</span>
                        <span>•</span>
                        <span className="truncate max-w-[140px] text-foreground/80">
                          {origin.label}
                        </span>
                        {isPix && <Badge variant="info" className="text-[9px] px-1.5 py-0">PIX</Badge>}
                      </div>

                      {t.notes && (
                        <div className="text-[11px] text-blue-400 flex items-center gap-1 truncate">
                          <FileText className="w-3 h-3 shrink-0" />
                          <span className="truncate">{t.notes}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0 flex flex-col items-end gap-1">
                    <span
                      className={cn(
                        'text-sm font-bold tabular-nums whitespace-nowrap',
                        !considered
                          ? 'text-muted-foreground line-through'
                          : isTransfer
                            ? 'text-sky-500'
                            : isPositive
                              ? 'text-emerald-500'
                              : 'text-rose-500'
                      )}
                    >
                      {isTransfer ? '' : isPositive ? '+' : '-'}{' '}
                      {formatCurrency(t.amount)}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {isTransfer ? 'Transf.' : getCategoryName(t.category_id)}
                    </Badge>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border/50 bg-secondary/30 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="py-3.5 px-3 text-center w-12" title="Considerar nos cálculos">
                  Consid.
                </th>
                <th className="py-3.5 px-4">Data</th>
                <th className="py-3.5 px-4">Descrição</th>
                <th className="py-3.5 px-4">Categoria</th>
                <th className="py-3.5 px-4">Conta / Cartão</th>
                <th className="py-3.5 px-4 text-right">Valor</th>
                <th className="py-3.5 px-3 text-right w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 text-sm">
              {settledTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted-foreground text-xs">
                    Nenhuma movimentação efetivada encontrada para os filtros e datas selecionados.
                  </td>
                </tr>
              ) : (
                settledTransactions.slice(0, 200).map((t) => {
                  const isPositive = t.type === 'income' || t.type === 'transfer_in';
                  const isTransfer = t.type.includes('transfer');
                  const isPix =
                    t.operation_type === 'PIX' || t.description.toLowerCase().includes('pix');
                  const considered = t.is_considered !== false;
                  const origin = getOriginInfo(t.account_id, t.credit_card_id);

                  return (
                    <tr
                      key={t.id}
                      onClick={() => setInspectedTx(t)}
                      className={cn(
                        'hover:bg-accent/40 transition-colors cursor-pointer',
                        !considered && 'opacity-55'
                      )}
                    >
                      <td
                        className="py-3.5 px-3 text-center"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTransactionConsidered(t.id);
                        }}
                      >
                        <button
                          type="button"
                          className="text-muted-foreground hover:text-emerald-400 transition-colors"
                          title={
                            considered
                              ? 'Desconsiderar dos cálculos'
                              : 'Voltar a considerar nos cálculos'
                          }
                        >
                          {considered ? (
                            <CheckSquare className="w-4 h-4 text-emerald-400 mx-auto" />
                          ) : (
                            <Square className="w-4 h-4 mx-auto" />
                          )}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        {formatDate(t.competence_date)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-secondary/80 flex items-center justify-center shrink-0">
                            {getTypeIcon(t.type, t.operation_type, t.description)}
                          </div>
                          <div className="min-w-0">
                            <div
                              className={cn(
                                'font-medium text-xs sm:text-sm flex items-center gap-1.5 flex-wrap',
                                considered ? 'text-foreground' : 'text-muted-foreground line-through'
                              )}
                            >
                              <span>{t.custom_description || t.description}</span>
                              {isPix && <Badge variant="info">PIX</Badge>}
                              {!considered && <Badge variant="outline">Desconsiderada</Badge>}
                            </div>
                            {t.custom_description && (
                              <div className="text-[10px] text-muted-foreground truncate max-w-xs">
                                Banco: {t.description}
                              </div>
                            )}
                            {t.notes && (
                              <div className="text-[11px] text-blue-400 flex items-center gap-1 mt-0.5 truncate max-w-xs">
                                <FileText className="w-3 h-3 shrink-0" />
                                <span className="truncate">{t.notes}</span>
                              </div>
                            )}
                            {t.installment_number && (
                              <span className="text-[10px] text-violet-500 font-semibold">
                                Parcela {t.installment_number}/{t.total_installments}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant="outline">
                          {isTransfer ? 'Transferência' : getCategoryName(t.category_id)}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-secondary/70 border border-border/60 text-xs max-w-[200px]">
                          {origin.kind === 'card' ? (
                            <CreditCard className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                          ) : (
                            <Wallet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          )}
                          <div className="min-w-0 leading-tight">
                            <div className="font-medium text-foreground truncate">
                              {origin.label}
                            </div>
                            <div className="text-[10px] text-muted-foreground truncate">
                              {origin.sub}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td
                        className={cn(
                          'py-3.5 px-4 text-right font-semibold whitespace-nowrap tabular-nums',
                          !considered
                            ? 'text-muted-foreground line-through'
                            : isTransfer
                              ? 'text-sky-500'
                              : isPositive
                                ? 'text-emerald-500'
                                : 'text-rose-500'
                        )}
                      >
                        {isTransfer ? '' : isPositive ? '+' : '-'}{' '}
                        {formatCurrency(t.amount)}
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectedTx(t);
                          }}
                          className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
                          title="Analisar e editar descrição"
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

      {/* Separate Collapsible Section: Transações Futuras */}
      <Card className="p-0 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowFuture((prev) => !prev)}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-secondary/40 transition-colors text-left"
        >
          <div className="flex items-center gap-2.5">
            {showFuture ? (
              <ChevronDown className="w-4 h-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            )}
            <Clock className="w-4 h-4 text-amber-400" />
            <div>
              <span className="text-sm font-semibold text-foreground">
                Transações Futuras
              </span>
              <span className="text-xs text-muted-foreground ml-2">
                ({futureTransactions.length} pendente(s))
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold tabular-nums text-amber-400">
              {formatCurrency(futureTotal)}
            </span>
            <Badge variant="outline" className="text-[10px]">
              {showFuture ? 'Ocultar' : 'Visualizar'}
            </Badge>
          </div>
        </button>

        {showFuture && (
          <div className="border-t border-border/50 divide-y divide-border/40">
            {futureTransactions.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                Nenhuma transação futura ou pendente.
              </div>
            ) : (
              futureTransactions.map((t) => {
                const origin = getOriginInfo(t.account_id, t.credit_card_id);
                const isPositive = t.type === 'income' || t.type === 'transfer_in';
                return (
                  <div
                    key={t.id}
                    onClick={() => setInspectedTx(t)}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-accent/40 transition-colors cursor-pointer text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-muted-foreground whitespace-nowrap">
                        {formatDate(t.competence_date)}
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium text-foreground truncate">
                          {t.custom_description || t.description}
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate">
                          {origin.label} • {getCategoryName(t.category_id)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={cn(
                          'font-semibold tabular-nums',
                          isPositive ? 'text-emerald-400' : 'text-amber-400'
                        )}
                      >
                        {isPositive ? '+' : '-'} {formatCurrency(t.amount)}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation();
                          markBillPaid(t.id);
                        }}
                        className="h-7 px-2.5 rounded-full text-[11px] gap-1"
                        title="Marcar como efetivada"
                      >
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        Efetivar
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </Card>

      {/* Deep Transaction Inspector Modal */}
      <TransactionDetailModal
        transaction={inspectedTx}
        onClose={() => setInspectedTx(null)}
      />

      {/* New Transaction Modal */}
      <NewTransactionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        accounts={accounts}
        categories={categories}
        creditCards={cards}
        onSubmit={addTransaction}
      />
    </AppShell>
  );
}
