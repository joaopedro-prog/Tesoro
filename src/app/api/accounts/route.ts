import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import type { Account } from '@/lib/finance/types';

// In-memory fallback cache for development/test mode without Supabase connection
const inMemoryAccounts: Map<string, Account> = new Map([
  [
    'acc-default-1',
    {
      id: 'acc-default-1',
      name: 'Nubank Conta Principal',
      type: 'checking',
      color: '#820ad1',
      icon: 'credit-card',
      initial_balance: 1000.0,
      current_balance: 1000.0,
      is_active: true,
      include_in_net_worth: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ],
  [
    'acc-default-2',
    {
      id: 'acc-default-2',
      name: 'Reserva de Emergência',
      type: 'savings',
      color: '#10b981',
      icon: 'piggy-bank',
      initial_balance: 5000.0,
      current_balance: 5000.0,
      is_active: true,
      include_in_net_worth: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ],
]);

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    if (user) {
      const { data, error } = await supabase
        .from('accounts')
        .select('*')
        .eq('user_id', user.id)
        .order('name');

      if (!error && data) {
        return NextResponse.json({ accounts: data, total: data.length });
      }
    }

    // Fallback to in-memory accounts
    const accounts = Array.from(inMemoryAccounts.values());
    return NextResponse.json({ accounts, total: accounts.length });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, type, color, icon, initial_balance, include_in_net_worth } = body;

    if (!name || !type) {
      return NextResponse.json(
        { error: 'Name and type are required fields' },
        { status: 400 }
      );
    }

    const initBal = Number(initial_balance ?? 0);
    if (!Number.isFinite(initBal)) {
      return NextResponse.json(
        { error: 'Initial balance must be a valid number' },
        { status: 400 }
      );
    }

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    const newAccount: Account = {
      id: body.id || `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      user_id: user?.id,
      name: String(name).trim(),
      type: type as any,
      color: color || '#3b82f6',
      icon: icon || 'wallet',
      initial_balance: Math.round(initBal * 100) / 100,
      current_balance: Math.round(initBal * 100) / 100,
      is_active: true,
      include_in_net_worth: include_in_net_worth !== false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (user) {
      const { data, error } = await supabase
        .from('accounts')
        .insert({
          id: newAccount.id,
          user_id: user.id,
          name: newAccount.name,
          type: newAccount.type,
          color: newAccount.color,
          icon: newAccount.icon,
          initial_balance: newAccount.initial_balance,
          current_balance: newAccount.current_balance,
          is_active: newAccount.is_active,
          include_in_net_worth: newAccount.include_in_net_worth,
        })
        .select()
        .single();

      if (!error && data) {
        return NextResponse.json({ account: data }, { status: 201 });
      }
    }

    inMemoryAccounts.set(newAccount.id, newAccount);
    return NextResponse.json({ account: newAccount }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
