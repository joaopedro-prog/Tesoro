'use client';

import * as React from 'react';
import { Sidebar } from '@/components/Sidebar';
import { Header } from '@/components/Header';
import { BottomNav } from '@/components/BottomNav';
import { CommandPalette } from '@/components/CommandPalette';
import { NewTransactionModal } from '@/components/modals/NewTransactionModal';
import { useFinance } from '@/lib/store/FinanceContext';

export interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const {
    accounts,
    categories,
    cards,
    selectedMonth,
    setSelectedMonth,
    addTransaction,
  } = useFinance();

  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = React.useState(false);
  const [isNewTransactionOpen, setIsNewTransactionOpen] = React.useState(false);
  const [transactionType, setTransactionType] = React.useState<'income' | 'expense' | 'transfer'>('expense');

  // Keyboard shortcut Ctrl+K / Cmd+K
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleOpenTransaction = (type: 'income' | 'expense' | 'transfer' = 'expense') => {
    setTransactionType(type);
    setIsNewTransactionOpen(true);
  };

  const handleCreateTransaction = (data: any) => {
    addTransaction(data);
  };

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden">
      {/* Collapsible Sidebar (Desktop) */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
        <Header
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onOpenNewTransaction={() => handleOpenTransaction('expense')}
          selectedMonth={selectedMonth}
          onMonthChange={setSelectedMonth}
        />

        {/* Scrollable Page Body */}
        <main className="flex-1 overflow-y-auto pb-20 md:pb-8 p-4 md:p-6 lg:p-8">
          <div className="max-w-7xl mx-auto space-y-6">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <BottomNav onOpenNewTransaction={handleOpenTransaction} />

      {/* Command Palette (Ctrl+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onOpenNewTransaction={handleOpenTransaction}
      />

      {/* New Transaction Modal */}
      <NewTransactionModal
        isOpen={isNewTransactionOpen}
        onClose={() => setIsNewTransactionOpen(false)}
        accounts={accounts}
        categories={categories}
        creditCards={cards}
        initialType={transactionType}
        onSubmit={handleCreateTransaction}
      />
    </div>
  );
}
