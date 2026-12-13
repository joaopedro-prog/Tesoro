'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Plus,
  User,
  Zap,
  LogOut,
  Bell,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/Button';
import { useFinance } from '@/lib/store/FinanceContext';
import { createBrowserClient } from '@/lib/supabase/client';

export interface HeaderProps {
  onOpenCommandPalette: () => void;
  onOpenNewTransaction: () => void;
  selectedMonth?: string; // YYYY-MM
  onMonthChange?: (month: string) => void;
}

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

export function Header({
  onOpenCommandPalette,
  onOpenNewTransaction,
  selectedMonth,
  onMonthChange,
}: HeaderProps) {
  const router = useRouter();
  const { userProfile } = useFinance();

  const effectiveMonth = React.useMemo(() => {
    if (selectedMonth) return selectedMonth;
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, [selectedMonth]);

  const [currentYear, currentMonthIndex] = React.useMemo(() => {
    const [y, m] = effectiveMonth.split('-').map(Number);
    return [y, (m || 1) - 1];
  }, [effectiveMonth]);

  const handleLogout = async () => {
    try {
      const supabase = createBrowserClient();
      await supabase.auth.signOut();
    } finally {
      router.refresh();
      router.push('/login');
    }
  };

  const monthLabel = `${MONTH_NAMES[currentMonthIndex]} de ${currentYear}`;
  const shortMonthLabel = `${MONTH_NAMES[currentMonthIndex].slice(0, 3)}/${String(currentYear).slice(2)}`;

  const handlePrevMonth = () => {
    let newMonth = currentMonthIndex - 1;
    let newYear = currentYear;
    if (newMonth < 0) {
      newMonth = 11;
      newYear -= 1;
    }
    const formatted = `${newYear}-${String(newMonth + 1).padStart(2, '0')}`;
    onMonthChange?.(formatted);
  };

  const handleNextMonth = () => {
    let newMonth = currentMonthIndex + 1;
    let newYear = currentYear;
    if (newMonth > 11) {
      newMonth = 0;
      newYear += 1;
    }
    const formatted = `${newYear}-${String(newMonth + 1).padStart(2, '0')}`;
    onMonthChange?.(formatted);
  };

  return (
    <header className="h-16 border-b border-border/50 bg-background/80 backdrop-blur-xl px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-20">
      {/* Mobile Brand */}
      <div className="flex items-center gap-2 md:hidden shrink-0">
        <div className="w-8 h-8 rounded-xl bg-foreground text-background flex items-center justify-center font-bold shadow-sm">
          <Zap className="w-4 h-4 fill-current" />
        </div>
        <span className="font-bold text-sm tracking-tight hidden sm:inline">Tesoro</span>
      </div>

      {/* Month & Period Selector */}
      <div className="flex items-center gap-1 bg-card border border-border/70 rounded-full px-1.5 sm:px-2 py-1 shadow-sm shrink-0">
        <button
          onClick={handlePrevMonth}
          className="p-1 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
          title="Mês anterior"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span
          suppressHydrationWarning
          className="text-xs sm:text-sm font-semibold px-1.5 sm:px-2 min-w-[72px] sm:min-w-[140px] text-center select-none text-foreground"
        >
          <span className="sm:hidden">{shortMonthLabel}</span>
          <span className="hidden sm:inline">{monthLabel}</span>
        </span>
        <button
          onClick={handleNextMonth}
          className="p-1 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
          title="Próximo mês"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Right Actions: Command Search, Quick Action, Bell, ThemeToggle, User */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {/* Command Palette Trigger */}
        <button
          onClick={onOpenCommandPalette}
          className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-full border border-border/70 bg-card hover:bg-secondary/70 text-xs text-muted-foreground hover:text-foreground transition-all min-w-[150px] lg:min-w-[210px] justify-between"
          title="Abrir busca rápida"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5" />
            <span>Buscar...</span>
          </span>
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded-md bg-secondary border border-border/60 text-[10px] font-mono">
            Ctrl K
          </kbd>
        </button>

        {/* Quick Action Button (hidden on mobile because BottomNav has the central + FAB) */}
        <Button
          onClick={onOpenNewTransaction}
          size="sm"
          className="hidden md:inline-flex rounded-full bg-foreground text-background hover:bg-foreground/90 font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Nova Movimentação</span>
        </Button>

        {/* Notifications Shortcut */}
        <Link
          href="/configuracoes#notificacoes"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-border/70 bg-card hover:bg-secondary/70 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          title="Notificações Push"
        >
          <Bell className="w-4 h-4" />
        </Link>

        {/* Theme Toggle */}
        <ThemeToggle />

        {/* User Profile Pill */}
        <div className="flex items-center gap-1.5 sm:gap-2 pl-1.5 sm:pl-2 border-l border-border/50">
          <div className="hidden sm:flex w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500/20 to-teal-500/30 border border-emerald-500/30 items-center justify-center text-emerald-600 dark:text-emerald-400 font-bold text-xs">
            <User className="w-4 h-4" />
          </div>
          <div className="hidden xl:flex flex-col text-left leading-none">
            <span className="text-xs font-semibold text-foreground">
              {userProfile?.fullName || 'Minha Conta'}
            </span>
            <span className="text-[10px] text-muted-foreground">
              {userProfile?.email || 'Autenticado'}
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="w-8 h-8 rounded-full hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-rose-500 transition-colors"
            title="Sair"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
