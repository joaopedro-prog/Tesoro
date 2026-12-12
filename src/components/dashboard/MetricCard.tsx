'use client';

import * as React from 'react';
import { LucideIcon, TrendingUp, TrendingDown, Eye, EyeOff } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { cn, formatCurrency } from '@/lib/utils';

export interface MetricCardProps {
  title: string;
  value: number;
  formatAs?: 'currency' | 'percentage' | 'number';
  subtitle?: string;
  trendPercentage?: number;
  trendLabel?: string;
  icon: LucideIcon;
  variant?: 'neutral' | 'income' | 'expense' | 'warning' | 'info';
  badgeText?: string;
  badgeVariant?: 'default' | 'success' | 'destructive' | 'warning' | 'info' | 'outline';
  allowPrivacyToggle?: boolean;
}

export function MetricCard({
  title,
  value,
  formatAs = 'currency',
  subtitle,
  trendPercentage,
  trendLabel,
  icon: Icon,
  variant = 'neutral',
  badgeText,
  badgeVariant,
  allowPrivacyToggle = false,
}: MetricCardProps) {
  const [isVisible, setIsVisible] = React.useState(true);

  const variantStyles = {
    neutral: 'text-foreground bg-secondary/50',
    income: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
    expense: 'text-rose-500 bg-rose-500/10 border-rose-500/20',
    warning: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
    info: 'text-sky-500 bg-sky-500/10 border-sky-500/20',
  };

  const formattedValue = React.useMemo(() => {
    if (!isVisible) return '••••••';
    if (formatAs === 'currency') return formatCurrency(value);
    if (formatAs === 'percentage') return `${value.toFixed(1)}%`;
    return value.toLocaleString('pt-BR');
  }, [value, formatAs, isVisible]);

  return (
    <Card hoverEffect className="relative overflow-hidden group">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground tracking-tight">
            {title}
          </span>
          {allowPrivacyToggle && (
            <button
              type="button"
              onClick={() => setIsVisible(!isVisible)}
              className="text-muted-foreground/60 hover:text-foreground transition-colors p-0.5 rounded"
              title={isVisible ? 'Ocultar valor' : 'Mostrar valor'}
            >
              {isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        <div
          className={cn(
            'w-9 h-9 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 border shrink-0',
            variantStyles[variant]
          )}
        >
          <Icon className="w-4 h-4 stroke-[2.2]" />
        </div>
      </div>

      <div className="mt-3 flex items-baseline justify-between gap-2">
        <span
          className={cn(
            'text-xl sm:text-2xl font-bold tracking-tight',
            variant === 'income' && 'text-emerald-600 dark:text-emerald-400',
            variant === 'expense' && 'text-rose-600 dark:text-rose-400',
            variant === 'warning' && 'text-amber-600 dark:text-amber-400',
            variant === 'info' && 'text-sky-600 dark:text-sky-400'
          )}
        >
          {formattedValue}
        </span>

        {badgeText && (
          <Badge variant={badgeVariant || 'default'}>
            {badgeText}
          </Badge>
        )}
      </div>

      {(subtitle || trendPercentage !== undefined) && (
        <div className="mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          {trendPercentage !== undefined && (
            <span
              className={cn(
                'inline-flex items-center font-medium gap-0.5',
                trendPercentage >= 0 ? 'text-emerald-500' : 'text-rose-500'
              )}
            >
              {trendPercentage >= 0 ? (
                <TrendingUp className="w-3.5 h-3.5" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5" />
              )}
              {trendPercentage >= 0 ? `+${trendPercentage.toFixed(1)}%` : `${trendPercentage.toFixed(1)}%`}
            </span>
          )}
          <span>{trendLabel || subtitle}</span>
        </div>
      )}
    </Card>
  );
}
