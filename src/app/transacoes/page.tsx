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

export default function TransacoesPage() {
  const {
    transactions,
    accounts,
    categories,
    cards,
    addTransaction,
    toggleTransactionConsidered,
  } = useFinance();

  const [search, setSearch] = React.useState('');
  const [selectedType, setSelectedType] = React.useState<string>('all');
  const [selectedOrigin, setSelectedOrigin] = React.useState<string>('all');
  const [selectedStatus, setSelectedStatus] = React.useState<string>('all');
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

  const filteredTransactions = React.useMemo(() => {
    return transactions.filter((t) => {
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
      if (selectedStatus !== 'all' && t.status !== selectedStatus) {
        return false;
      }
      return true;
    });
  }, [transactions, accounts, cards, search, selectedOrigin, selectedType, selectedStatus]);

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
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Movimentações Financeiras
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {transactions.length} lançamento(s) real(is) — receitas, despesas, Pix, cartões e transferências
          </p>
        </div>

        <Button
          variant="emerald"
          size="sm"
          onClick={() => setIsModalOpen(true)}
          className="gap-2"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Lançamento</span>
        </Button>
      </div>

      {/* Filters Toolbar */}
      <Card className="p-4">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
            <Input
              placeholder="Buscar por descrição, Pix, estabelecimento..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                  selectedType === pill.id
                    ? 'bg-foreground text-background shadow-sm'
                    : 'bg-secondary text-muted-foreground hover:text-foreground'
                }`}
              >
                {pill.label}
              </button>
            ))}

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

            <select
              className="h-8 rounded-full border border-input bg-card px-3 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
            >
              <option value="all">Todos Status</option>
              <option value="completed">Efetivado</option>
              <option value="pending">Pendente</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Transactions Table */}
      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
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
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Valor</th>
                <th className="py-3.5 px-3 text-right w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 text-sm">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-muted-foreground text-xs">
                    Nenhuma movimentação encontrada para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filteredTransactions.slice(0, 200).map((t) => {
                  const isPositive = t.type === 'income' || t.type === 'transfer_in';
                  const isTransfer = t.type.includes('transfer');
                  const isPix =
                    t.operation_type === 'PIX' || t.description.toLowerCase().includes('pix');
                  const considered = t.is_considered !== false;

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
                        {(() => {
                          const origin = getOriginInfo(t.account_id, t.credit_card_id);
                          return (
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
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={t.status === 'completed' ? 'success' : 'warning'}>
                          {t.status === 'completed' ? 'Efetivado' : 'Pendente'}
                        </Badge>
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
