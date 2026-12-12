'use client';

import * as React from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { AccountType } from '@/types';

export interface NewAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    type: AccountType;
    initial_balance: number;
    color: string;
    include_in_net_worth: boolean;
  }) => void;
}

export function NewAccountModal({ isOpen, onClose, onSubmit }: NewAccountModalProps) {
  const [name, setName] = React.useState('');
  const [type, setType] = React.useState<AccountType>('checking');
  const [balance, setBalance] = React.useState('0,00');
  const [color, setColor] = React.useState('#10b981');
  const [includeInNetWorth, setIncludeInNetWorth] = React.useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(balance.replace(',', '.'));
    onSubmit({
      name,
      type,
      initial_balance: isNaN(num) ? 0 : num,
      color,
      include_in_net_worth: includeInNetWorth,
    });
    setName('');
    setBalance('0,00');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Nova Conta ou Carteira"
      description="Cadastre uma conta corrente, poupança, investimento ou carteira física"
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">
            Nome da Conta *
          </label>
          <Input
            type="text"
            required
            placeholder="Ex: Nubank Conta, Itaú Corrente, Carteira Dinheiro..."
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">
              Tipo de Conta *
            </label>
            <select
              className="w-full h-10 rounded-xl border border-input bg-card px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              value={type}
              onChange={(e) => setType(e.target.value as AccountType)}
            >
              <option value="checking">Conta Corrente</option>
              <option value="savings">Poupança</option>
              <option value="investment">Investimentos</option>
              <option value="cash">Dinheiro Físico / Carteira</option>
              <option value="other">Outro</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">
              Saldo Inicial (R$) *
            </label>
            <Input
              type="text"
              required
              placeholder="0,00"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
            Cor Identificadora
          </label>
          <div className="flex items-center gap-2">
            {['#10b981', '#0ea5e9', '#8b5cf6', '#ec4899', '#f59e0b', '#64748b'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-7 h-7 rounded-full border-2 transition-transform ${
                  color === c ? 'scale-110 border-white shadow-md' : 'border-transparent'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <input
            type="checkbox"
            id="net_worth"
            checked={includeInNetWorth}
            onChange={(e) => setIncludeInNetWorth(e.target.checked)}
            className="rounded border-input text-primary focus:ring-primary h-4 w-4"
          />
          <label htmlFor="net_worth" className="text-xs text-foreground cursor-pointer">
            Incluir saldo no cálculo do Patrimônio Líquido
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/40">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="emerald">
            Criar Conta
          </Button>
        </div>
      </form>
    </Modal>
  );
}
