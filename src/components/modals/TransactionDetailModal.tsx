'use client';

import * as React from 'react';
import {
  CheckCircle2,
  EyeOff,
  FileText,
  Tag,
  Calendar,
  Wallet,
  CreditCard,
  Save,
  RotateCcw,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { useFinance, type PersistedTransaction } from '@/lib/store/FinanceContext';
import { cn, formatCurrency, formatDate } from '@/lib/utils';

export interface TransactionDetailModalProps {
  transaction: PersistedTransaction | null;
  onClose: () => void;
}

export function TransactionDetailModal({
  transaction,
  onClose,
}: TransactionDetailModalProps) {
  const { accounts, cards, categories, updateTransaction } = useFinance();

  const [isConsidered, setIsConsidered] = React.useState(true);
  const [customDescription, setCustomDescription] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [status, setStatus] = React.useState<'completed' | 'pending'>('completed');

  React.useEffect(() => {
    if (!transaction) return;
    setIsConsidered(transaction.is_considered !== false);
    setCustomDescription(transaction.custom_description || '');
    setNotes(transaction.notes || '');
    setCategoryId(transaction.category_id || '');
    setStatus(transaction.status === 'pending' ? 'pending' : 'completed');
  }, [transaction]);

  if (!transaction) return null;

  const isPositive =
    transaction.type === 'income' || transaction.type === 'transfer_in';
  const accountName = transaction.credit_card_id
    ? cards.find((c) => c.id === transaction.credit_card_id)?.name || 'Cartão de Crédito'
    : accounts.find((a) => a.id === transaction.account_id)?.name || 'Conta Bancária';

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateTransaction(transaction.id, {
      is_considered: isConsidered,
      custom_description: customDescription.trim() || undefined,
      notes: notes.trim() || undefined,
      category_id: categoryId || transaction.category_id,
      status,
    });
    onClose();
  };

  return (
    <Modal
      isOpen={Boolean(transaction)}
      onClose={onClose}
      title="Analisar Transação"
      description="Edite a descrição, categoria, observações ou escolha se ela deve entrar nos cálculos."
    >
      <form onSubmit={handleSave} className="space-y-4">
        {/* Top Summary Pill */}
        <div className="rounded-2xl bg-secondary/70 dark:bg-[#17171d] border border-border/70 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="text-xs text-muted-foreground flex items-center gap-1.5">
              {transaction.credit_card_id ? (
                <CreditCard className="w-3.5 h-3.5 text-violet-400" />
              ) : (
                <Wallet className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span className="truncate">{accountName}</span>
              <span>•</span>
              <Calendar className="w-3 h-3" />
              <span>{formatDate(transaction.competence_date)}</span>
            </div>
            <div className="text-sm font-semibold text-foreground truncate">
              {customDescription.trim() || transaction.description}
            </div>
            {customDescription.trim() && (
              <div className="text-[11px] text-muted-foreground truncate">
                Original do banco: {transaction.description}
              </div>
            )}
          </div>

          <div className="text-right shrink-0">
            <div
              className={cn(
                'text-lg font-bold tabular-nums',
                !isConsidered
                  ? 'text-muted-foreground line-through'
                  : isPositive
                    ? 'text-emerald-400'
                    : 'text-rose-400'
              )}
            >
              {isPositive ? '+' : '-'} {formatCurrency(transaction.amount)}
            </div>
            {transaction.operation_type && (
              <Badge variant="outline" className="text-[10px] mt-1">
                {transaction.operation_type}
              </Badge>
            )}
          </div>
        </div>

        {/* Toggle: Considerar nos cálculos */}
        <button
          type="button"
          onClick={() => setIsConsidered((prev) => !prev)}
          className={cn(
            'w-full rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition-all text-left',
            isConsidered
              ? 'bg-emerald-500/10 border-emerald-500/30 text-foreground'
              : 'bg-secondary/60 border-border/70 text-muted-foreground'
          )}
        >
          <div className="flex items-center gap-3">
            {isConsidered ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <EyeOff className="w-5 h-5 text-muted-foreground shrink-0" />
            )}
            <div>
              <div className="text-xs font-semibold text-foreground">
                {isConsidered
                  ? 'Considerar nos cálculos e gráficos'
                  : 'Desconsiderada dos cálculos e gráficos'}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {isConsidered
                  ? 'Entra no total do mês, despesas por categoria e DRE.'
                  : 'Ignorada nos totais, médias e gráficos (continua visível para revisão).'}
              </div>
            </div>
          </div>

          <div
            className={cn(
              'w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center',
              isConsidered ? 'bg-emerald-500 justify-end' : 'bg-muted-foreground/30 justify-start'
            )}
          >
            <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
          </div>
        </button>

        {/* Custom Title / Description */}
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center justify-between">
            <span>Nome / Descrição personalizada</span>
            {customDescription && (
              <button
                type="button"
                onClick={() => setCustomDescription('')}
                className="text-[11px] text-blue-400 hover:underline flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Usar original
              </button>
            )}
          </label>
          <Input
            type="text"
            placeholder={transaction.description}
            value={customDescription}
            onChange={(e) => setCustomDescription(e.target.value)}
          />
        </div>

        {/* Category & Status Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5" />
              Categoria
            </label>
            <select
              className="w-full h-10 rounded-xl border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Selecionar categoria...</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({cat.type === 'income' ? 'Receita' : 'Despesa'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
              Status
            </label>
            <select
              className="w-full h-10 rounded-xl border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'completed' | 'pending')}
            >
              <option value="completed">Efetivada</option>
              <option value="pending">Pendente</option>
            </select>
          </div>
        </div>

        {/* Notes / Detailed Description */}
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" />
            Observações / Detalhes
          </label>
          <textarea
            rows={3}
            placeholder="Ex: Jantar com amigos, dividido em 2x, reembolsável pela empresa..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/50">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            size="sm"
            className="bg-foreground text-background hover:bg-foreground/90 gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            Salvar Alterações
          </Button>
        </div>
      </form>
    </Modal>
  );
}
