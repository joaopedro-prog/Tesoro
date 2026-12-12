'use client';

import * as React from 'react';
import {
  Calendar,
  Clock,
  Receipt,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PayInvoiceModal } from '@/components/modals/PayInvoiceModal';
import { useFinance } from '@/lib/store/FinanceContext';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { CreditCardInvoice } from '@/types';

export default function FaturasPage() {
  const { invoices, cards, accounts, payInvoice } = useFinance();
  const [selectedInvoice, setSelectedInvoice] = React.useState<CreditCardInvoice | null>(null);
  const [isPayModalOpen, setIsPayModalOpen] = React.useState(false);

  const getCardName = (cardId: string) => {
    return cards.find((c) => c.id === cardId)?.name || 'Cartão de Crédito';
  };

  const handleOpenPay = (inv: CreditCardInvoice) => {
    setSelectedInvoice(inv);
    setIsPayModalOpen(true);
  };

  return (
    <AppShell>
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Histórico & Linha do Tempo de Faturas
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Ciclos de cobrança, faturas abertas, liquidações e quitações de passivos de cartões
        </p>
      </div>

      {/* Invoice List */}
      {invoices.length === 0 ? (
        <Card className="p-8 text-center border-dashed space-y-2">
          <p className="text-sm font-medium text-foreground">Nenhuma fatura registrada</p>
          <p className="text-xs text-muted-foreground">
            Sincronize um cartão de crédito na aba Integrações para acompanhar suas faturas aqui.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {invoices.map((inv) => {
            const isPaid = inv.status === 'paid';
            const remaining = Math.max(inv.total_amount - inv.paid_amount, 0);

            return (
              <Card key={inv.id} hoverEffect className="p-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                        isPaid
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      <Receipt className="w-6 h-6" />
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-base text-foreground">
                          Fatura {inv.reference_month} • {getCardName(inv.card_id)}
                        </h3>
                        <Badge variant={isPaid ? 'success' : 'warning'}>
                          {isPaid ? 'Fatura Paga' : 'Fatura Aberta'}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground mt-2">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          Fechamento: {formatDate(inv.closing_date)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          Vencimento: {formatDate(inv.due_date)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-5 pt-3 md:pt-0 border-t md:border-t-0 border-border/40">
                    <div className="text-right">
                      <span className="text-[11px] text-muted-foreground block">Valor Total</span>
                      <span className="text-lg font-bold text-foreground">
                        {formatCurrency(inv.total_amount)}
                      </span>
                      {!isPaid && (
                        <span className="text-[11px] text-amber-500 font-medium block">
                          Resta pagar {formatCurrency(remaining)}
                        </span>
                      )}
                    </div>

                    {!isPaid && (
                      <Button
                        size="sm"
                        variant="emerald"
                        onClick={() => handleOpenPay(inv)}
                      >
                        Pagar Fatura
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pay Modal */}
      <PayInvoiceModal
        isOpen={isPayModalOpen}
        onClose={() => setIsPayModalOpen(false)}
        invoice={selectedInvoice}
        accounts={accounts}
        onSubmit={payInvoice}
      />
    </AppShell>
  );
}
