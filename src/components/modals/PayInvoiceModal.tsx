'use client';

import * as React from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { formatCurrency } from '@/lib/utils';
import type { Account, CreditCardInvoice } from '@/types';

export interface PayInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: CreditCardInvoice | null;
  accounts: Account[];
  onSubmit: (data: {
    invoice_id: string;
    payment_account_id: string;
    amount: number;
    payment_date: string;
  }) => void;
}

export function PayInvoiceModal({
  isOpen,
  onClose,
  invoice,
  accounts,
  onSubmit,
}: PayInvoiceModalProps) {
  const [accountId, setAccountId] = React.useState(accounts[0]?.id || '');
  const [amount, setAmount] = React.useState('');
  const [date, setDate] = React.useState(new Date().toISOString().split('T')[0]);

  React.useEffect(() => {
    if (invoice) {
      const remaining = Math.max(invoice.total_amount - invoice.paid_amount, 0);
      setAmount(remaining.toFixed(2));
    }
  }, [invoice]);

  React.useEffect(() => {
    if (accounts.length > 0 && !accountId) {
      setAccountId(accounts[0].id);
    }
  }, [accounts, accountId]);

  if (!invoice) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount.replace(',', '.'));
    if (isNaN(num) || num <= 0) return;

    onSubmit({
      invoice_id: invoice.id,
      payment_account_id: accountId,
      amount: num,
      payment_date: date,
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Pagamento de Fatura de Cartão"
      description={`Quitação da fatura de ${invoice.reference_month} (${invoice.card?.name || 'Cartão'})`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3.5 rounded-xl bg-secondary/50 border border-border/50 flex justify-between items-center text-xs">
          <div>
            <div className="text-muted-foreground">Valor Total da Fatura</div>
            <div className="text-base font-bold text-foreground">
              {formatCurrency(invoice.total_amount)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-muted-foreground">Já Pago / Restante</div>
            <div className="text-sm font-semibold text-emerald-500">
              {formatCurrency(invoice.paid_amount)} / {formatCurrency(invoice.total_amount - invoice.paid_amount)}
            </div>
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">
            Conta Pagadora (Debitar) *
          </label>
          <select
            className="w-full h-10 rounded-xl border border-input bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name} — Saldo: {formatCurrency(acc.current_balance)}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">
              Valor do Pagamento (R$) *
            </label>
            <Input
              type="text"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">
              Data do Pagamento *
            </label>
            <Input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-700 dark:text-emerald-300">
          <strong>Garantia Antiduplicidade:</strong> O pagamento quita o passivo da fatura e restaura o limite do cartão sem gerar uma segunda despesa nos seus relatórios mensais.
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/40">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="emerald">
            Confirmar Pagamento
          </Button>
        </div>
      </form>
    </Modal>
  );
}
