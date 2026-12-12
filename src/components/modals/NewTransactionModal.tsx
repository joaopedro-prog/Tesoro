'use client';

import * as React from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { cn, formatCurrency } from '@/lib/utils';
import type { Account, Category, CreditCard } from '@/types';

export interface NewTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  categories: Category[];
  creditCards?: CreditCard[];
  initialType?: 'income' | 'expense' | 'transfer';
  onSubmit: (data: any) => void;
}

export function NewTransactionModal({
  isOpen,
  onClose,
  accounts,
  categories,
  creditCards = [],
  initialType = 'expense',
  onSubmit,
}: NewTransactionModalProps) {
  const [tab, setTab] = React.useState<'expense' | 'income' | 'transfer' | 'card'>('expense');
  const [amount, setAmount] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [accountId, setAccountId] = React.useState(accounts[0]?.id || '');
  const [destinationAccountId, setDestinationAccountId] = React.useState(accounts[1]?.id || '');
  const [cardId, setCardId] = React.useState(creditCards[0]?.id || '');
  const [categoryId, setCategoryId] = React.useState(categories[0]?.id || '');
  const [date, setDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [fee, setFee] = React.useState('');
  const [installments, setInstallments] = React.useState('1');
  const [notes, setNotes] = React.useState('');

  React.useEffect(() => {
    if (initialType) {
      setTab(initialType);
    }
  }, [initialType]);

  React.useEffect(() => {
    if (accounts.length > 0 && !accountId) {
      setAccountId(accounts[0].id);
    }
    if (accounts.length > 1 && !destinationAccountId) {
      setDestinationAccountId(accounts[1].id);
    }
    if (creditCards.length > 0 && !cardId) {
      setCardId(creditCards[0].id);
    }
    if (categories.length > 0 && !categoryId) {
      setCategoryId(categories[0].id);
    }
  }, [accounts, creditCards, categories, accountId, destinationAccountId, cardId, categoryId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount.replace(',', '.'));
    if (isNaN(numAmount) || numAmount <= 0) return;

    if (tab === 'transfer') {
      onSubmit({
        type: 'transfer',
        amount: numAmount,
        source_account_id: accountId,
        destination_account_id: destinationAccountId,
        transfer_date: date,
        fee: fee ? parseFloat(fee.replace(',', '.')) : 0,
        notes,
      });
    } else if (tab === 'card') {
      onSubmit({
        type: 'credit_card_expense',
        credit_card_id: cardId,
        amount: numAmount,
        description,
        category_id: categoryId,
        competence_date: date,
        total_installments: parseInt(installments, 10) || 1,
        notes,
      });
    } else {
      onSubmit({
        type: tab,
        account_id: accountId,
        amount: numAmount,
        description,
        category_id: categoryId,
        competence_date: date,
        settlement_date: date,
        status: 'completed',
        notes,
      });
    }

    onClose();
    setAmount('');
    setDescription('');
    setNotes('');
  };

  const installmentPreview = React.useMemo(() => {
    const n = parseInt(installments, 10);
    const numAmount = parseFloat(amount.replace(',', '.'));
    if (!n || n <= 1 || isNaN(numAmount) || numAmount <= 0) return null;
    const base = Math.floor((numAmount / n) * 100) / 100;
    const remainder = Number((numAmount - base * n).toFixed(2));
    const first = Number((base + remainder).toFixed(2));
    return {
      first,
      subsequent: base,
      count: n,
    };
  }, [installments, amount]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Nova Movimentação Financeira"
      description="Cadastre despesas, receitas, transferências neutras ou compras parceladas"
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Type Switcher Tabs */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-secondary/60 border border-border/50 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('expense')}
            className={cn(
              'py-2 rounded-lg transition-all',
              tab === 'expense'
                ? 'bg-rose-500 text-white shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Despesa
          </button>
          <button
            type="button"
            onClick={() => setTab('income')}
            className={cn(
              'py-2 rounded-lg transition-all',
              tab === 'income'
                ? 'bg-emerald-500 text-white shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Receita
          </button>
          <button
            type="button"
            onClick={() => setTab('transfer')}
            className={cn(
              'py-2 rounded-lg transition-all',
              tab === 'transfer'
                ? 'bg-sky-500 text-white shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Transferência
          </button>
          <button
            type="button"
            onClick={() => setTab('card')}
            className={cn(
              'py-2 rounded-lg transition-all',
              tab === 'card'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            No Cartão
          </button>
        </div>

        {/* Amount Input */}
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">
            Valor (R$) *
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground">
              R$
            </span>
            <Input
              type="text"
              required
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="pl-10 text-lg font-bold"
            />
          </div>
        </div>

        {/* Description Input (not needed for simple transfers) */}
        {tab !== 'transfer' && (
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">
              Descrição *
            </label>
            <Input
              type="text"
              required
              placeholder="Ex: Supermercado, Aluguel, Salário, Compra na Amazon..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        )}

        {/* Transfer Legs */}
        {tab === 'transfer' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/20">
            <div>
              <label className="text-xs font-semibold text-sky-600 dark:text-sky-400 mb-1 block">
                Conta de Origem (Debitar)
              </label>
              <select
                className="w-full h-10 rounded-xl border border-input bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({formatCurrency(acc.current_balance)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-sky-600 dark:text-sky-400 mb-1 block">
                Conta de Destino (Creditar)
              </label>
              <select
                className="w-full h-10 rounded-xl border border-input bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                value={destinationAccountId}
                onChange={(e) => setDestinationAccountId(e.target.value)}
              >
                {accounts
                  .filter((acc) => acc.id !== accountId)
                  .map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatCurrency(acc.current_balance)})
                    </option>
                  ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Tarifa Bancária (Opcional - R$)
              </label>
              <Input
                type="text"
                placeholder="0,00"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
              />
              <span className="text-[10px] text-muted-foreground mt-1 block">
                Se houver tarifa, ela será registrada como despesa de Tarifas Bancárias, mantendo a consistência do patrimônio líquido.
              </span>
            </div>
          </div>
        ) : tab === 'card' ? (
          /* Card Purchase Fields */
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Cartão de Crédito *
              </label>
              <select
                className="w-full h-10 rounded-xl border border-input bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                value={cardId}
                onChange={(e) => setCardId(e.target.value)}
              >
                {creditCards.map((card) => (
                  <option key={card.id} value={card.id}>
                    {card.name} ({card.brand})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Parcelamento *
              </label>
              <select
                className="w-full h-10 rounded-xl border border-input bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                value={installments}
                onChange={(e) => setInstallments(e.target.value)}
              >
                <option value="1">À vista (1x)</option>
                {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24].map((num) => (
                  <option key={num} value={num}>
                    {num}x parcelas
                  </option>
                ))}
              </select>
            </div>

            {installmentPreview && (
              <div className="sm:col-span-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300">
                <span>
                  Divisão exata: 1ª parcela de {formatCurrency(installmentPreview.first)} e {installmentPreview.count - 1}x de {formatCurrency(installmentPreview.subsequent)} (soma exata de centavos sem arredondamento fantasma).
                </span>
              </div>
            )}
          </div>
        ) : (
          /* Regular Income/Expense Account */
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Conta Bancária / Carteira *
              </label>
              <select
                className="w-full h-10 rounded-xl border border-input bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({formatCurrency(acc.current_balance)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Categoria *
              </label>
              <select
                className="w-full h-10 rounded-xl border border-input bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {categories
                  .filter((cat) => cat.type === (tab === 'income' ? 'income' : 'expense'))
                  .map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
        )}

        {/* Date and Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">
              Data de Competência *
            </label>
            <Input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">
              Observações (Opcional)
            </label>
            <Input
              type="text"
              placeholder="Notas adicionais, número de nota fiscal..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/40">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant={
              tab === 'expense'
                ? 'destructive'
                : tab === 'income'
                ? 'emerald'
                : 'primary'
            }
          >
            Confirmar Lançamento
          </Button>
        </div>
      </form>
    </Modal>
  );
}
