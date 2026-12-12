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
  ShieldCheck,
  Zap,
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
        'hidden md:flex flex-col border-r border-border/70 bg-card/50 backdrop-blur-md transition-all duration-300 ease-in-out relative select-none shrink-0 z-30',
        isCollapsed ? 'w-[76px]' : 'w-64'
      )}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center px-4 border-b border-border/50 justify-between">
        <Link href="/" className="flex items-center gap-3 overflow-hidden">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center text-white font-bold shadow-md shadow-emerald-500/20 shrink-0">
            <Zap className="w-5 h-5 fill-white" />
          </div>
          {!isCollapsed && (
            <div className="flex flex-col leading-tight">
              <span className="font-bold text-base tracking-tight text-foreground flex items-center gap-1.5">
                Meu Financeiro
              </span>
              <span className="text-[10px] uppercase font-semibold tracking-wider text-emerald-500">
                PWA Desktop Pro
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
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative',
                isActive
                  ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/25 font-semibold'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary/70'
              )}
            >
              <Icon
                className={cn(
                  'w-5 h-5 shrink-0 transition-transform group-hover:scale-105',
                  isActive ? 'text-white' : 'text-muted-foreground group-hover:text-foreground'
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
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  )}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer Banner & Collapse Trigger */}
      <div className="p-3 border-t border-border/50 space-y-2">
        {!isCollapsed && (
          <div className="p-3 rounded-xl bg-secondary/50 border border-border/50 text-xs">
            <div className="flex items-center gap-2 text-emerald-500 font-semibold mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>RLS & Offline Seguro</span>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Consistência contábil rigorosa com recálculo atômico e sincronização.
            </p>
          </div>
        )}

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
