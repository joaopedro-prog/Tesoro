'use client';

import * as React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Plus,
  User,
  Zap,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/Button';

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
  selectedMonth = '2026-11',
  onMonthChange,
}: HeaderProps) {
  const [currentYear, currentMonthIndex] = React.useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    return [y, (m || 11) - 1];
  }, [selectedMonth]);

  const monthLabel = `${MONTH_NAMES[currentMonthIndex]} de ${currentYear}`;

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
    <header className="h-16 border-b border-border/60 bg-card/40 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
      {/* Mobile Brand */}
      <div className="flex items-center gap-2 md:hidden">
        <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center text-white font-bold shadow-sm">
          <Zap className="w-4 h-4 fill-white" />
        </div>
        <span className="font-bold text-sm tracking-tight">Meu Financeiro</span>
      </div>

      {/* Month & Period Selector */}
      <div className="flex items-center gap-1.5 bg-secondary/50 border border-border/40 rounded-xl px-2 py-1 shadow-inner">
        <button
          onClick={handlePrevMonth}
          className="p-1 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
          title="Mês anterior"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span
          suppressHydrationWarning
          className="text-xs sm:text-sm font-semibold px-2 min-w-[130px] sm:min-w-[150px] text-center select-none text-foreground"
        >
          {monthLabel}
        </span>
        <button
          onClick={handleNextMonth}
          className="p-1 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
          title="Próximo mês"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Right Actions: Command Search, Quick Action, ThemeToggle, User */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Command Palette Trigger */}
        <button
          onClick={onOpenCommandPalette}
          className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border/60 bg-secondary/30 hover:bg-secondary/70 text-xs text-muted-foreground hover:text-foreground transition-all"
          title="Abrir busca rápida"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Buscar...</span>
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-card border border-border/60 text-[10px] font-mono shadow-sm">
            Ctrl K
          </kbd>
        </button>

        {/* Quick Action Button */}
        <Button
          onClick={onOpenNewTransaction}
          variant="emerald"
          size="sm"
          className="shadow-sm shadow-emerald-500/20 font-semibold"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Nova Movimentação</span>
        </Button>

        {/* Theme Toggle */}
        <ThemeToggle />

        {/* User Profile Pill */}
        <div className="flex items-center gap-2 pl-2 border-l border-border/50">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500/20 to-teal-500/30 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 font-bold text-xs">
            <User className="w-4 h-4" />
          </div>
          <div className="hidden xl:flex flex-col text-left leading-none">
            <span className="text-xs font-semibold text-foreground">João Pedro</span>
            <span className="text-[10px] text-muted-foreground">Admin Pro</span>
          </div>
        </div>
      </div>
    </header>
  );
}
