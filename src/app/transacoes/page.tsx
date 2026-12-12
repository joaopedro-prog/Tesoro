'use client';

import * as React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  CreditCard,
  Search,
  Plus,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { NewTransactionModal } from '@/components/modals/NewTransactionModal';
import { useFinance } from '@/lib/store/FinanceContext';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { TransactionType } from '@/types';

export default function TransacoesPage() {
  const {
    transactions,
    accounts,
    categories,
    cards,
    addTransaction,
  } = useFinance();

  const [search, setSearch] = React.useState('');
  const [selectedType, setSelectedType] = React.useState<string>('all');
  const [selectedStatus, setSelectedStatus] = React.useState<string>('all');
  const [isModalOpen, setIsModalOpen] = React.useState(false);

  const filteredTransactions = React.useMemo(() => {
    return transactions.filter((t) => {
      if (search.trim()) {
        const query = search.toLowerCase();
        const matchesDesc = t.description.toLowerCase().includes(query);
        const matchesNotes = t.notes?.toLowerCase().includes(query) || false;
        if (!matchesDesc && !matchesNotes) return false;
      }
      if (selectedType !== 'all') {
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
  }, [transactions, search, selectedType, selectedStatus]);

  const getAccountName = (accId?: string, cardId?: string) => {
    if (cardId) {
      return cards.find((c) => c.id === cardId)?.name || 'Cartão de Crédito';
    }
    return accounts.find((a) => a.id === accId)?.name || 'Conta';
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
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setSelectedType(pill.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  selectedType === pill.id
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-secondary text-muted-foreground hover:text-foreground'
                }`}
              >
                {pill.label}
              </button>
            ))}

            <select
              className="h-8 rounded-lg border border-input bg-card px-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary"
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
                <th className="py-3.5 px-4">Data</th>
                <th className="py-3.5 px-4">Descrição</th>
                <th className="py-3.5 px-4">Categoria</th>
                <th className="py-3.5 px-4">Conta / Cartão</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 text-sm">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-muted-foreground text-xs">
                    Nenhuma movimentação encontrada para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filteredTransactions.slice(0, 200).map((t) => {
                  const isPositive = t.type === 'income' || t.type === 'transfer_in';
                  const isTransfer = t.type.includes('transfer');
                  const isPix =
                    t.operation_type === 'PIX' || t.description.toLowerCase().includes('pix');

                  return (
                    <tr
                      key={t.id}
                      className="hover:bg-accent/40 transition-colors"
                    >
                      <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        {formatDate(t.competence_date)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-secondary/80 flex items-center justify-center shrink-0">
                            {getTypeIcon(t.type, t.operation_type, t.description)}
                          </div>
                          <div>
                            <div className="font-medium text-foreground text-xs sm:text-sm flex items-center gap-1.5">
                              <span>{t.description}</span>
                              {isPix && <Badge variant="info">PIX</Badge>}
                            </div>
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
                      <td className="py-3.5 px-4 text-xs text-muted-foreground">
                        {getAccountName(t.account_id, t.credit_card_id)}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={t.status === 'completed' ? 'success' : 'warning'}>
                          {t.status === 'completed' ? 'Efetivado' : 'Pendente'}
                        </Badge>
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-semibold whitespace-nowrap ${
                          isTransfer
                            ? 'text-sky-600 dark:text-sky-400'
                            : isPositive
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isTransfer ? '' : isPositive ? '+' : '-'}{' '}
                        {formatCurrency(t.amount)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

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
