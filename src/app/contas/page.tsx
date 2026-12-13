'use client';

import * as React from 'react';
import {
  Wallet,
  Plus,
  ArrowLeftRight,
  TrendingUp,
  Banknote,
  PiggyBank,
  CheckCircle2,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { NewAccountModal } from '@/components/modals/NewAccountModal';
import { NewTransactionModal } from '@/components/modals/NewTransactionModal';
import { useFinance } from '@/lib/store/FinanceContext';
import { getAccountAdjustmentDelta } from '@/lib/finance/adjustments';
import { formatCurrency } from '@/lib/utils';
import type { AccountType } from '@/types';

export default function ContasPage() {
  const {
    accounts,
    categories,
    cards,
    balanceAdjustments,
    getEffectiveBalance,
    addAccount,
    addTransaction,
  } = useFinance();
  const [isNewAccountOpen, setIsNewAccountOpen] = React.useState(false);
  const [isTransferOpen, setIsTransferOpen] = React.useState(false);

  const totalBalance = React.useMemo(
    () => accounts.reduce((sum, acc) => sum + getEffectiveBalance(acc.id), 0),
    [accounts, getEffectiveBalance]
  );

  const liquidBalance = React.useMemo(
    () =>
      accounts
        .filter((acc) => acc.type === 'checking' || acc.type === 'cash')
        .reduce((sum, acc) => sum + getEffectiveBalance(acc.id), 0),
    [accounts, getEffectiveBalance]
  );

  const getTypeIcon = (type: AccountType) => {
    switch (type) {
      case 'checking':
        return <Wallet className="w-5 h-5" />;
      case 'savings':
        return <PiggyBank className="w-5 h-5" />;
      case 'investment':
        return <TrendingUp className="w-5 h-5" />;
      case 'cash':
        return <Banknote className="w-5 h-5" />;
      default:
        return <Wallet className="w-5 h-5" />;
    }
  };

  const getTypeLabel = (type: AccountType) => {
    const map: Record<AccountType, string> = {
      checking: 'Conta Corrente',
      savings: 'Poupança',
      investment: 'Investimentos',
      cash: 'Dinheiro Físico',
      other: 'Outros',
    };
    return map[type] || 'Conta';
  };

  return (
    <AppShell>
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Contas & Carteiras
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Gerencie seus saldos em bancos, carteiras físicas, investimentos e transferências neutras
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsTransferOpen(true)}
            disabled={accounts.length < 2}
            className="gap-2"
          >
            <ArrowLeftRight className="w-4 h-4 text-sky-500" />
            <span>Transferir</span>
          </Button>
          <Button
            variant="emerald"
            size="sm"
            onClick={() => setIsNewAccountOpen(true)}
            className="gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Conta</span>
          </Button>
        </div>
      </div>

      {/* Summary Banner */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="bg-gradient-to-br from-emerald-500/10 to-teal-500/5 border-emerald-500/20">
          <div className="text-xs text-muted-foreground font-medium">Saldo Consolidado (Todas as Contas)</div>
          <div className="text-3xl font-bold text-foreground mt-1">
            {formatCurrency(totalBalance)}
          </div>
          <div className="flex items-center gap-2 mt-2 text-xs text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>Transferências internas preservam Δ PL = 0</span>
          </div>
        </Card>

        <Card>
          <div className="text-xs text-muted-foreground font-medium">Disponibilidade Imediata (Corrente + Dinheiro)</div>
          <div className="text-3xl font-bold text-foreground mt-1">
            {formatCurrency(liquidBalance)}
          </div>
          <div className="text-xs text-muted-foreground mt-2">
            Total de {accounts.length} conta(s) ativa(s)
          </div>
        </Card>
      </div>

      {/* Accounts Grid */}
      {accounts.length === 0 ? (
        <Card className="p-8 text-center border-dashed space-y-2">
          <p className="text-sm font-medium text-foreground">Nenhuma conta cadastrada ou sincronizada</p>
          <p className="text-xs text-muted-foreground">
            Conecte seu banco na aba Integrações ou clique em &ldquo;Nova Conta&rdquo; acima.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map((acc) => (
            <Card key={acc.id} hoverEffect className="flex flex-col justify-between">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-sm"
                    style={{ backgroundColor: acc.color || '#10b981' }}
                  >
                    {getTypeIcon(acc.type)}
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm text-foreground">{acc.name}</h3>
                    <span className="text-[11px] text-muted-foreground">
                      {getTypeLabel(acc.type)}
                    </span>
                  </div>
                </div>

                {acc.include_in_net_worth ? (
                  <Badge variant="success">No Patrimônio</Badge>
                ) : (
                  <Badge variant="outline">Oculto do PL</Badge>
                )}
              </div>

              <div className="mt-6 pt-4 border-t border-border/40 flex items-baseline justify-between">
                <span className="text-xs text-muted-foreground">Saldo Atual</span>
                {(() => {
                  const eff = getEffectiveBalance(acc.id);
                  const delta = getAccountAdjustmentDelta(balanceAdjustments, acc.id);
                  return (
                    <div className="text-right">
                      <span
                        className={`text-xl font-bold ${
                          eff >= 0 ? 'text-foreground' : 'text-rose-500'
                        }`}
                      >
                        {formatCurrency(eff)}
                      </span>
                      {delta !== 0 && (
                        <div className="text-[11px] text-amber-400 tabular-nums">
                          Banco: {formatCurrency(acc.current_balance)} ({delta > 0 ? '+' : ''}
                          {formatCurrency(delta)})
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* New Account Modal */}
      <NewAccountModal
        isOpen={isNewAccountOpen}
        onClose={() => setIsNewAccountOpen(false)}
        onSubmit={addAccount}
      />

      {/* Transfer Modal */}
      <NewTransactionModal
        isOpen={isTransferOpen}
        onClose={() => setIsTransferOpen(false)}
        accounts={accounts}
        categories={categories}
        creditCards={cards}
        initialType="transfer"
        onSubmit={addTransaction}
      />
    </AppShell>
  );
}
