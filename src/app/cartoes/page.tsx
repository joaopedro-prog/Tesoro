'use client';

import * as React from 'react';
import {
  CreditCard as CardIcon,
  Calendar,
  Clock,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PayInvoiceModal } from '@/components/modals/PayInvoiceModal';
import { useFinance } from '@/lib/store/FinanceContext';
import { formatCurrency } from '@/lib/utils';
import type { CreditCardInvoice } from '@/types';

export default function CartoesPage() {
  const { cards, invoices, accounts, payInvoice } = useFinance();
  const [selectedInvoice, setSelectedInvoice] = React.useState<CreditCardInvoice | null>(null);
  const [isPayModalOpen, setIsPayModalOpen] = React.useState(false);

  const handleOpenPay = (inv: CreditCardInvoice) => {
    setSelectedInvoice(inv);
    setIsPayModalOpen(true);
  };

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Cartões de Crédito & Faturas
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Acompanhe limites, ciclos de fechamento, melhor dia de compra e liquidação sem duplicidade
          </p>
        </div>
      </div>

      {/* Cards List Grid */}
      {cards.length === 0 ? (
        <Card className="p-8 text-center border-dashed space-y-2">
          <p className="text-sm font-medium text-foreground">Nenhum cartão de crédito sincronizado</p>
          <p className="text-xs text-muted-foreground">
            Conecte seu banco na aba Integrações para importar seus cartões, limites e faturas reais.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {cards.map((card) => {
            const usedLimit = Math.max((card.credit_limit || 0) - (card.available_limit || 0), 0);
            const limitPercentage = Math.min(
              ((usedLimit || 0) / (card.credit_limit || 1)) * 100,
              100
            );

            const currentInvoice = invoices.find((inv) => inv.card_id === card.id);

            return (
              <Card key={card.id} hoverEffect className="flex flex-col justify-between">
                <div>
                  <div
                    className="rounded-2xl p-5 text-white shadow-lg relative overflow-hidden mb-5"
                    style={{
                      background: `linear-gradient(135deg, ${card.color || '#1e1b4b'}, #09090b)`,
                    }}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-[10px] uppercase font-bold tracking-widest opacity-70">
                          {card.brand}
                        </span>
                        <h3 className="text-base font-bold mt-0.5">{card.name}</h3>
                      </div>
                      <CardIcon className="w-6 h-6 opacity-80" />
                    </div>

                    <div className="mt-8 flex justify-between items-end">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider opacity-70 block">
                          Limite Total
                        </span>
                        <span className="text-lg font-bold">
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

                  {/* Limit Progress Bar */}
                  <div className="space-y-1.5 mb-4">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-muted-foreground">Limite Utilizado</span>
                      <span className="text-foreground font-semibold">
                        {formatCurrency(usedLimit)} ({limitPercentage.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                        style={{ width: `${limitPercentage}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>Disponível: {formatCurrency(card.available_limit || 0)}</span>
                      <span>Teto: {formatCurrency(card.credit_limit)}</span>
                    </div>
                  </div>

                  {/* Billing Cycle Details */}
                  <div className="grid grid-cols-2 gap-2 text-xs p-3 rounded-xl bg-secondary/40 border border-border/40">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-muted-foreground" />
                      <div>
                        <span className="text-muted-foreground block text-[10px]">Fechamento</span>
                        <span className="font-semibold text-foreground">Todo dia {card.closing_day}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-muted-foreground" />
                      <div>
                        <span className="text-muted-foreground block text-[10px]">Vencimento</span>
                        <span className="font-semibold text-foreground">Todo dia {card.due_day}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Invoice Action Footer */}
                {currentInvoice && (
                  <div className="mt-5 pt-4 border-t border-border/50 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] text-muted-foreground block">
                        Fatura de {currentInvoice.reference_month}
                      </span>
                      <span className="text-base font-bold text-foreground">
                        {formatCurrency(currentInvoice.total_amount)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Badge
                        variant={currentInvoice.status === 'paid' ? 'success' : 'warning'}
                      >
                        {currentInvoice.status === 'paid' ? 'Paga' : 'Aberta'}
                      </Badge>

                      {currentInvoice.status !== 'paid' && (
                        <Button
                          size="sm"
                          variant="emerald"
                          onClick={() => handleOpenPay(currentInvoice)}
                        >
                          Pagar Fatura
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Pay Invoice Modal */}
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
