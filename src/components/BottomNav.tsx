'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Wallet,
  Plus,
  CreditCard,
  Menu,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  ShoppingBag,
  Building2,
  PieChart,
  Settings,
  LogOut,
  CalendarClock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { createBrowserClient } from '@/lib/supabase/client';

export interface BottomNavProps {
  onOpenNewTransaction?: (type?: 'income' | 'expense' | 'transfer') => void;
}

export function BottomNav({ onOpenNewTransaction }: BottomNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [showActionSheet, setShowActionSheet] = React.useState(false);
  const [showMoreMenu, setShowMoreMenu] = React.useState(false);

  const handleLogout = async () => {
    setShowMoreMenu(false);
    try {
      const supabase = createBrowserClient();
      await supabase.auth.signOut();
    } finally {
      router.refresh();
      router.push('/login');
    }
  };

  return (
    <>
      {/* Mobile Action Sheet Drawer */}
      {showActionSheet && (
        <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            onClick={() => setShowActionSheet(false)}
          />

          <div className="relative w-full rounded-t-3xl border-t border-border/80 bg-card p-6 text-card-foreground shadow-2xl z-10 animate-in slide-in-from-bottom duration-200">
            <div className="w-12 h-1.5 bg-muted-foreground/30 rounded-full mx-auto mb-5" />
            <h4 className="text-sm font-semibold text-muted-foreground mb-4 text-center">
              Adicionar Lançamento
            </h4>

            <div className="grid grid-cols-2 gap-3 pb-4">
              <button
                onClick={() => {
                  setShowActionSheet(false);
                  onOpenNewTransaction?.('income');
                }}
                className="flex items-center gap-3 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-medium text-sm text-left hover:bg-emerald-500/20 transition-colors"
              >
                <div className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-emerald-500/30">
                  <ArrowDownLeft className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-foreground">Receita</div>
                  <div className="text-[11px] text-muted-foreground">Entrada de valor</div>
                </div>
              </button>

              <button
                onClick={() => {
                  setShowActionSheet(false);
                  onOpenNewTransaction?.('expense');
                }}
                className="flex items-center gap-3 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 font-medium text-sm text-left hover:bg-rose-500/20 transition-colors"
              >
                <div className="w-9 h-9 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-rose-500/30">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-foreground">Despesa</div>
                  <div className="text-[11px] text-muted-foreground">Saída da conta</div>
                </div>
              </button>

              <button
                onClick={() => {
                  setShowActionSheet(false);
                  onOpenNewTransaction?.('transfer');
                }}
                className="flex items-center gap-3 p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/20 text-sky-600 dark:text-sky-400 font-medium text-sm text-left hover:bg-sky-500/20 transition-colors"
              >
                <div className="w-9 h-9 rounded-xl bg-sky-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-sky-500/30">
                  <ArrowLeftRight className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-foreground">Transferência</div>
                  <div className="text-[11px] text-muted-foreground">Entre contas próprias</div>
                </div>
              </button>

              <Link
                href="/cartoes"
                onClick={() => setShowActionSheet(false)}
                className="flex items-center gap-3 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 font-medium text-sm text-left hover:bg-amber-500/20 transition-colors"
              >
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-amber-500/30">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-foreground">Compra Cartão</div>
                  <div className="text-[11px] text-muted-foreground">Parcelado ou à vista</div>
                </div>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Mobile "Mais" Navigation Drawer */}
      {showMoreMenu && (
        <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            onClick={() => setShowMoreMenu(false)}
          />
          <div className="relative w-full rounded-t-3xl border-t border-border/80 bg-card p-6 text-card-foreground shadow-2xl z-10 space-y-3">
            <div className="w-12 h-1.5 bg-muted-foreground/30 rounded-full mx-auto mb-3" />
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground text-center mb-2">
              Navegação
            </h4>

            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/planejamento"
                onClick={() => setShowMoreMenu(false)}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-secondary/70 border border-border/60 text-xs font-semibold text-foreground"
              >
                <CalendarClock className="w-4 h-4 text-sky-400 shrink-0" />
                <span>Planejamento</span>
              </Link>
              <Link
                href="/contas"
                onClick={() => setShowMoreMenu(false)}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-secondary/70 border border-border/60 text-xs font-semibold text-foreground"
              >
                <Wallet className="w-4 h-4 text-teal-400 shrink-0" />
                <span>Contas</span>
              </Link>
              <Link
                href="/integracoes"
                onClick={() => setShowMoreMenu(false)}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-secondary/70 border border-border/60 text-xs font-semibold text-foreground"
              >
                <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Open Finance</span>
              </Link>
              <Link
                href="/relatorios"
                onClick={() => setShowMoreMenu(false)}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-secondary/70 border border-border/60 text-xs font-semibold text-foreground"
              >
                <PieChart className="w-4 h-4 text-indigo-400 shrink-0" />
                <span>Relatórios</span>
              </Link>
              <Link
                href="/configuracoes"
                onClick={() => setShowMoreMenu(false)}
                className="flex items-center gap-2.5 p-3 rounded-2xl bg-secondary/70 border border-border/60 text-xs font-semibold text-foreground"
              >
                <Settings className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Configurações</span>
              </Link>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs font-semibold text-rose-400 mt-2"
            >
              <LogOut className="w-4 h-4" />
              <span>Sair da Conta</span>
            </button>
          </div>
        </div>
      )}

      {/* Fixed Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-card/90 backdrop-blur-lg border-t border-border/80 px-4 flex items-center justify-around z-30 select-none pb-safe">
        {/* Início */}
        <Link
          href="/"
          className={cn(
            'flex flex-col items-center gap-1 text-[10px] font-medium transition-colors',
            pathname === '/' ? 'text-foreground font-bold' : 'text-muted-foreground'
          )}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span>Início</span>
        </Link>

        {/* Transações */}
        <Link
          href="/transacoes"
          className={cn(
            'flex flex-col items-center gap-1 text-[10px] font-medium transition-colors',
            pathname.startsWith('/transacoes') ? 'text-foreground font-bold' : 'text-muted-foreground'
          )}
        >
          <ArrowLeftRight className="w-5 h-5" />
          <span>Transações</span>
        </Link>

        {/* Central Floating Button (+) */}
        <div className="relative -top-4">
          <button
            onClick={() => setShowActionSheet(true)}
            className="w-12 h-12 rounded-2xl bg-foreground text-background flex items-center justify-center shadow-lg active:scale-95 transition-all"
            aria-label="Nova Operação"
          >
            <Plus className="w-6 h-6 stroke-[2.5]" />
          </button>
        </div>

        {/* Cartões */}
        <Link
          href="/cartoes"
          className={cn(
            'flex flex-col items-center gap-1 text-[10px] font-medium transition-colors',
            pathname.startsWith('/cartoes') ? 'text-foreground font-bold' : 'text-muted-foreground'
          )}
        >
          <CreditCard className="w-5 h-5" />
          <span>Cartões</span>
        </Link>

        {/* Mais Menu */}
        <button
          type="button"
          onClick={() => setShowMoreMenu(true)}
          className={cn(
            'flex flex-col items-center gap-1 text-[10px] font-medium transition-colors',
            pathname.startsWith('/contas') ||
              pathname.startsWith('/integracoes') ||
              pathname.startsWith('/relatorios') ||
              pathname.startsWith('/configuracoes')
              ? 'text-foreground font-bold'
              : 'text-muted-foreground'
          )}
        >
          <Menu className="w-5 h-5" />
          <span>Mais</span>
        </button>
      </nav>
    </>
  );
}
