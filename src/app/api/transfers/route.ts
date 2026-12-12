import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { executeNeutralTransfer } from '@/lib/finance/transfers';
import type { Account, Transfer } from '@/lib/finance/types';

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    if (user) {
      const { data, error } = await supabase
        .from('transfers')
        .select(`
          *,
          source_account:accounts!source_account_id(id, name, type, color),
          destination_account:accounts!destination_account_id(id, name, type, color)
        `)
        .eq('user_id', user.id)
        .order('transfer_date', { ascending: false });

      if (!error && data) {
        return NextResponse.json({ transfers: data, total: data.length });
      }
    }

    return NextResponse.json({ transfers: [], total: 0 });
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
    const {
      source_account_id,
      destination_account_id,
      amount,
      transfer_date,
      fee,
      notes,
      fee_category_id,
    } = body;

    if (!source_account_id || !destination_account_id) {
      return NextResponse.json(
        { error: 'Source and destination accounts are required' },
        { status: 400 }
      );
    }

    if (source_account_id === destination_account_id) {
      return NextResponse.json(
        { error: 'Cannot transfer to identical account' },
        { status: 400 }
      );
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return NextResponse.json(
        { error: 'Transfer amount must be a positive number' },
        { status: 400 }
      );
    }

    const numFee = Number(fee || 0);
    if (!Number.isFinite(numFee) || numFee < 0) {
      return NextResponse.json(
        { error: 'Transfer fee cannot be negative' },
        { status: 400 }
      );
    }

    const effectiveDate = transfer_date || new Date().toISOString().split('T')[0];

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    let sourceAccount: Account;
    let destAccount: Account;

    if (user) {
      // Fetch both accounts from database ensuring user ownership
      const { data: srcData, error: srcError } = await supabase
        .from('accounts')
        .select('*')
        .eq('id', source_account_id)
        .eq('user_id', user.id)
        .single();

      if (srcError || !srcData) {
        return NextResponse.json(
          { error: 'Source account not found or access denied' },
          { status: 404 }
        );
      }

      const { data: dstData, error: dstError } = await supabase
        .from('accounts')
        .select('*')
        .eq('id', destination_account_id)
        .eq('user_id', user.id)
        .single();

      if (dstError || !dstData) {
        return NextResponse.json(
          { error: 'Destination account not found or access denied' },
          { status: 404 }
        );
      }

      sourceAccount = srcData as Account;
      destAccount = dstData as Account;
    } else {
      // Standalone / mock fallback accounts
      sourceAccount = {
        id: source_account_id,
        name: 'Conta Origem',
        type: 'checking',
        initial_balance: 5000.0,
        current_balance: 5000.0,
        is_active: true,
        include_in_net_worth: true,
      };
      destAccount = {
        id: destination_account_id,
        name: 'Conta Destino',
        type: 'savings',
        initial_balance: 1000.0,
        current_balance: 1000.0,
        is_active: true,
        include_in_net_worth: true,
      };
    }

    // Execute domain engine logic
    const result = executeNeutralTransfer(
      sourceAccount,
      destAccount,
      numAmount,
      effectiveDate,
      notes,
      numFee,
      fee_category_id
    );

    if (user) {
      // 1. Insert source transaction (transfer_out)
      const { error: txSrcErr } = await supabase.from('transactions').insert({
        id: result.sourceTx.id,
        user_id: user.id,
        account_id: source_account_id,
        type: 'transfer_out',
        amount: numAmount,
        competence_date: effectiveDate,
        settlement_date: effectiveDate,
        status: 'completed',
        description: result.sourceTx.description,
        notes,
      });

      // 2. Insert destination transaction (transfer_in)
      const { error: txDstErr } = await supabase.from('transactions').insert({
        id: result.destTx.id,
        user_id: user.id,
        account_id: destination_account_id,
        type: 'transfer_in',
        amount: numAmount,
        competence_date: effectiveDate,
        settlement_date: effectiveDate,
        status: 'completed',
        description: result.destTx.description,
        notes,
      });

      // 3. Insert fee transaction if fee > 0
      if (result.feeTx) {
        await supabase.from('transactions').insert({
          id: result.feeTx.id,
          user_id: user.id,
          account_id: source_account_id,
          type: 'expense',
          amount: numFee,
          category_id: fee_category_id,
          competence_date: effectiveDate,
          settlement_date: effectiveDate,
          status: 'completed',
          description: result.feeTx.description,
        });
      }

      // 4. Insert transfer link record
      await supabase.from('transfers').insert({
        id: result.transfer.id,
        user_id: user.id,
        source_account_id,
        destination_account_id,
        source_transaction_id: result.sourceTx.id,
        destination_transaction_id: result.destTx.id,
        fee_transaction_id: result.feeTx?.id,
        amount: numAmount,
        fee: numFee,
        transfer_date: effectiveDate,
        notes,
      });

      // 5. Update account balances
      await supabase
        .from('accounts')
        .update({ current_balance: result.updatedSource.current_balance, updated_at: new Date().toISOString() })
        .eq('id', source_account_id);

      await supabase
        .from('accounts')
        .update({ current_balance: result.updatedDest.current_balance, updated_at: new Date().toISOString() })
        .eq('id', destination_account_id);
    }

    return NextResponse.json(
      {
        success: true,
        transfer: result.transfer,
        source_transaction: result.sourceTx,
        destination_transaction: result.destTx,
        fee_transaction: result.feeTx,
        updated_source: {
          id: source_account_id,
          current_balance: result.updatedSource.current_balance,
        },
        updated_destination: {
          id: destination_account_id,
          current_balance: result.updatedDest.current_balance,
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Internal Server Error during transfer execution' },
      { status: 400 }
    );
  }
}
