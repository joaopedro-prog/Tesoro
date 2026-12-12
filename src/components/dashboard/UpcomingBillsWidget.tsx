'use client';

import * as React from 'react';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { UpcomingBill } from '@/types';

export interface UpcomingBillsWidgetProps {
  bills: UpcomingBill[];
  onMarkAsPaid?: (billId: string) => void;
}

export function UpcomingBillsWidget({ bills, onMarkAsPaid }: UpcomingBillsWidgetProps) {
  const [items, setItems] = React.useState<UpcomingBill[]>(bills);

  React.useEffect(() => {
    setItems(bills);
  }, [bills]);

  const handlePay = (id: string) => {
    setItems((prev) =>
      prev.map((b) => (b.id === id ? { ...b, is_paid: true } : b))
    );
    onMarkAsPaid?.(id);
  };

  const pendingBills = items.filter((b) => !b.is_paid);

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              Contas Próximas ao Vencimento
            </CardTitle>
            <CardDescription>
              Compromissos pendentes nos próximos 7 dias
            </CardDescription>
          </div>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/20">
            {pendingBills.length} pendentes
          </span>
        </div>
      </CardHeader>

      <div className="flex-1 space-y-2.5 overflow-y-auto max-h-72 pr-1">
        {pendingBills.length === 0 ? (
          <div className="h-40 flex flex-col items-center justify-center text-center p-4">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2" />
            <span className="text-sm font-semibold text-foreground">Tudo em dia!</span>
            <span className="text-xs text-muted-foreground mt-0.5">
              Nenhuma conta vence nos próximos 7 dias.
            </span>
          </div>
        ) : (
          pendingBills.map((bill) => (
            <div
              key={bill.id}
              className="flex items-center justify-between p-3 rounded-xl border border-border/60 bg-secondary/20 hover:bg-secondary/50 transition-colors gap-3"
            >
              <div className="flex items-start gap-3 truncate">
                <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertCircle className="w-4 h-4" />
                </div>
                <div className="truncate">
                  <div className="text-xs font-semibold text-foreground truncate">
                    {bill.description}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Vence em {formatDate(bill.due_date)} • {bill.account_or_card_name}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <div className="text-xs font-bold text-foreground">
                    {formatCurrency(bill.amount)}
                  </div>
                  <span className="text-[10px] font-medium text-amber-500">
                    {bill.days_until_due === 0
                      ? 'Vence hoje'
                      : bill.days_until_due === 1
                      ? 'Vence amanhã'
                      : `Em ${bill.days_until_due} dias`}
                  </span>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handlePay(bill.id)}
                  className="h-7 px-2.5 text-xs text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
                >
                  Pagar
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}
