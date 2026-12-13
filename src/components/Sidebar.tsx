'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  CreditCard,
  Building2,
  PieChart,
  Settings,
  ChevronLeft,
  ChevronRight,
  Zap,
  CalendarClock,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface NavItem {
  name: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
}

const navItems: NavItem[] = [
  { name: 'Dashboard', href: '/', icon: LayoutDashboard },
  { name: 'Planejamento', href: '/planejamento', icon: CalendarClock },
  { name: 'Contas & Carteiras', href: '/contas', icon: Wallet },
  { name: 'Transações', href: '/transacoes', icon: ArrowLeftRight },
  { name: 'Cartões & Faturas', href: '/cartoes', icon: CreditCard },
  { name: 'Integrações & Open Finance', href: '/integracoes', icon: Building2, badge: 'Pluggy' },
  { name: 'Relatórios & DRE', href: '/relatorios', icon: PieChart },
  { name: 'Configurações', href: '/configuracoes', icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const [isCollapsed, setIsCollapsed] = React.useState(false);

  React.useEffect(() => {
    const saved = localStorage.getItem('mf_sidebar_collapsed');
    if (saved !== null) {
      setIsCollapsed(saved === 'true');
    }
  }, []);

  const toggleCollapse = () => {
    const next = !isCollapsed;
    setIsCollapsed(next);
    localStorage.setItem('mf_sidebar_collapsed', String(next));
  };

  return (
    <aside
      className={cn(
        'hidden md:flex flex-col border-r border-border/60 bg-card/70 dark:bg-[#0c0c0f] backdrop-blur-xl transition-all duration-300 ease-in-out relative select-none shrink-0 z-30',
        isCollapsed ? 'w-[76px]' : 'w-60'
      )}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center px-4 border-b border-border/40 justify-between">
        <Link href="/" className="flex items-center gap-3 overflow-hidden">
          <img
            src="/icons/icon-192x192.png"
            alt="Tesoro"
            className="w-9 h-9 rounded-xl border border-border/60 shadow-sm shrink-0 object-cover"
          />
          {!isCollapsed && (
            <div className="flex flex-col leading-tight">
              <span className="font-bold text-base tracking-tight text-foreground">
                Tesoro
              </span>
              <span className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground">
                Finanças Pessoais
              </span>
            </div>
          )}
        </Link>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === '/'
              ? pathname === '/'
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              title={isCollapsed ? item.name : undefined}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-2xl text-sm font-medium transition-all group relative',
                isActive
                  ? 'bg-foreground text-background shadow-md font-semibold'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary/70'
              )}
            >
              <Icon
                className={cn(
                  'w-5 h-5 shrink-0 transition-transform group-hover:scale-105',
                  isActive ? 'text-background' : 'text-muted-foreground group-hover:text-foreground'
                )}
              />
              {!isCollapsed && (
                <span className="truncate flex-1">{item.name}</span>
              )}
              {!isCollapsed && item.badge && (
                <span
                  className={cn(
                    'text-[10px] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wider',
                    isActive
                      ? 'bg-background/15 text-background'
                      : 'bg-blue-500/15 text-blue-400'
                  )}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Collapse Trigger */}
      <div className="p-3 border-t border-border/50">
        <button
          onClick={toggleCollapse}
          className="w-full flex items-center justify-center p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors text-xs font-medium gap-2"
          title={isCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
        >
          {isCollapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <>
              <ChevronLeft className="w-4 h-4" />
              <span>Recolher</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
