'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  CreditCard,
  Building2,
  PieChart,
  Settings,
  PlusCircle,
  FileSpreadsheet,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenNewTransaction?: (type?: 'income' | 'expense' | 'transfer') => void;
}

export function CommandPalette({
  isOpen,
  onClose,
  onOpenNewTransaction,
}: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = React.useState('');
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery('');
      setSelectedIndex(0);
    }
  }, [isOpen]);

  const items = React.useMemo(() => {
    const list = [
      {
        id: 'dash',
        name: 'Dashboard Principal',
        category: 'Navegação',
        icon: LayoutDashboard,
        action: () => router.push('/'),
      },
      {
        id: 'contas',
        name: 'Contas & Carteiras',
        category: 'Navegação',
        icon: Wallet,
        action: () => router.push('/contas'),
      },
      {
        id: 'transacoes',
        name: 'Todas as Transações',
        category: 'Navegação',
        icon: ArrowLeftRight,
        action: () => router.push('/transacoes'),
      },
      {
        id: 'cartoes',
        name: 'Cartões & Faturas',
        category: 'Navegação',
        icon: CreditCard,
        action: () => router.push('/cartoes'),
      },
      {
        id: 'integracoes',
        name: 'Integrações (Pluggy & OFX/CSV)',
        category: 'Navegação',
        icon: Building2,
        action: () => router.push('/integracoes'),
      },
      {
        id: 'relatorios',
        name: 'Relatórios & DRE Pessoal',
        category: 'Navegação',
        icon: PieChart,
        action: () => router.push('/relatorios'),
      },
      {
        id: 'configuracoes',
        name: 'Configurações do Perfil',
        category: 'Navegação',
        icon: Settings,
        action: () => router.push('/configuracoes'),
      },
      // Actions
      {
        id: 'nova-despesa',
        name: 'Nova Despesa',
        category: 'Ações Rápidas',
        icon: PlusCircle,
        action: () => {
          onClose();
          onOpenNewTransaction?.('expense');
        },
      },
      {
        id: 'nova-receita',
        name: 'Nova Receita',
        category: 'Ações Rápidas',
        icon: PlusCircle,
        action: () => {
          onClose();
          onOpenNewTransaction?.('income');
        },
      },
      {
        id: 'nova-transf',
        name: 'Nova Transferência Neutra',
        category: 'Ações Rápidas',
        icon: ArrowLeftRight,
        action: () => {
          onClose();
          onOpenNewTransaction?.('transfer');
        },
      },
      {
        id: 'importar-ofx',
        name: 'Importar Extrato OFX / CSV',
        category: 'Ações Rápidas',
        icon: FileSpreadsheet,
        action: () => router.push('/integracoes'),
      },
    ];

    if (!query.trim()) return list;
    const lower = query.toLowerCase();
    return list.filter(
      (item) =>
        item.name.toLowerCase().includes(lower) ||
        item.category.toLowerCase().includes(lower)
    );
  }, [query, router, onClose, onOpenNewTransaction]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % (items.length || 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + items.length) % (items.length || 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (items[selectedIndex]) {
          items[selectedIndex].action();
          onClose();
        }
      } else if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, items, selectedIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      <div className="relative w-full max-w-xl rounded-2xl border border-border/80 bg-card p-0 shadow-2xl z-10 overflow-hidden animate-in zoom-in-95">
        {/* Search Input Bar */}
        <div className="flex items-center px-4 py-3.5 border-b border-border/50 gap-3">
          <Search className="w-5 h-5 text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Digite para buscar páginas, ações ou relatórios... (Ex: 'contas', 'despesa')"
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-muted-foreground hover:bg-secondary transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results List */}
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Nenhum resultado encontrado para &quot;{query}&quot;
            </div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={cn(
                    'flex items-center justify-between px-3.5 py-2.5 rounded-xl cursor-pointer text-sm transition-colors',
                    isSelected
                      ? 'bg-primary text-primary-foreground font-medium'
                      : 'text-foreground hover:bg-secondary/60'
                  )}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      className={cn(
                        'w-4 h-4',
                        isSelected ? 'text-primary-foreground' : 'text-muted-foreground'
                      )}
                    />
                    <span>{item.name}</span>
                  </div>
                  <span
                    className={cn(
                      'text-xs',
                      isSelected ? 'text-primary-foreground/80' : 'text-muted-foreground'
                    )}
                  >
                    {item.category}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="px-4 py-2 border-t border-border/40 bg-secondary/30 flex items-center justify-between text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>Navegar: <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border">↑</kbd> <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border">↓</kbd></span>
            <span>Selecionar: <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border">Enter</kbd></span>
          </div>
          <span>Fechar: <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border">Esc</kbd></span>
        </div>
      </div>
    </div>
  );
}
