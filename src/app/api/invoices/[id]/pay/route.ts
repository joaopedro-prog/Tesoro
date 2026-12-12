import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { payCreditCardInvoice } from '@/lib/finance/invoices';
import type { Account, CreditCard, CreditCardInvoice } from '@/lib/finance/types';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id: invoiceId } = params;
    const body = await request.json();
    const { payment_account_id, payment_date, amount } = body;

    if (!payment_account_id) {
      return NextResponse.json(
        { error: 'Payment account ID is required' },
        { status: 400 }
      );
    }

    const payDate = payment_date || new Date().toISOString().split('T')[0];
    const numAmount = amount !== undefined ? Number(amount) : undefined;
    if (numAmount !== undefined && (!Number.isFinite(numAmount) || numAmount <= 0)) {
      return NextResponse.json(
        { error: 'Payment amount must be a positive number' },
        { status: 400 }
      );
    }

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    let account: Account;
    let invoice: CreditCardInvoice;
    let card: CreditCard;

    if (user) {
      // 1. Fetch invoice and ensure ownership
      const { data: invData, error: invError } = await supabase
        .from('credit_card_invoices')
        .select(`
          *,
          card:credit_cards(*)
        `)
        .eq('id', invoiceId)
        .eq('user_id', user.id)
        .single();

      if (invError || !invData) {
        return NextResponse.json(
          { error: 'Invoice not found or access denied' },
          { status: 404 }
        );
      }
      invoice = invData as CreditCardInvoice;
      card = (invData as any).card as CreditCard;

      // 2. Fetch paying bank account and enforce IDOR mitigation
      const { data: accData, error: accError } = await supabase
        .from('accounts')
        .select('*')
        .eq('id', payment_account_id)
        .eq('user_id', user.id)
        .single();

      if (accError || !accData) {
        return NextResponse.json(
          { error: 'Payment account not authorized or not found' },
          { status: 403 }
        );
      }
      account = accData as Account;
    } else {
      // Standalone / mock fallback
      account = {
        id: payment_account_id,
        name: 'Conta Corrente',
        type: 'checking',
        initial_balance: 5000.0,
        current_balance: 5000.0,
        is_active: true,
        include_in_net_worth: true,
      };
      card = {
        id: 'card-1',
        name: 'Nubank Roxinho',
        brand: 'Mastercard',
        credit_limit: 8000.0,
        closing_day: 15,
        due_day: 22,
      };
      invoice = {
        id: invoiceId,
        card_id: card.id,
        reference_month: '2026-11',
        closing_date: '2026-11-15',
        due_date: '2026-11-22',
        total_amount: numAmount || 1000.0,
        paid_amount: 0.0,
        status: 'open',
      };
    }

    // Execute domain engine logic
    const result = payCreditCardInvoice(
      account,
      invoice,
      card,
      payDate,
      numAmount,
      { authenticatedUserId: user?.id }
    );

    if (user) {
      // 1. Insert payment transaction (invoice_payment)
      await supabase.from('transactions').insert({
        id: result.paymentTx.id,
        user_id: user.id,
        account_id: account.id,
        credit_card_id: card.id,
        invoice_id: invoice.id,
        type: 'invoice_payment',
        amount: result.paymentTx.amount,
        competence_date: payDate,
        settlement_date: payDate,
        status: 'completed',
        description: result.paymentTx.description,
        notes: result.paymentTx.notes,
      });

      // 2. Update account balance
      await supabase
        .from('accounts')
        .update({
          current_balance: result.updatedAccount.current_balance,
          updated_at: new Date().toISOString(),
        })
        .eq('id', account.id)
        .eq('user_id', user.id);

      // 3. Update invoice paid_amount and status
      await supabase
        .from('credit_card_invoices')
        .update({
          paid_amount: result.updatedInvoice.paid_amount,
          status: result.updatedInvoice.status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', invoice.id)
        .eq('user_id', user.id);
    }

    return NextResponse.json({
      success: true,
      payment_transaction: result.paymentTx,
      updated_account: {
        id: account.id,
        current_balance: result.updatedAccount.current_balance,
      },
      updated_invoice: {
        id: invoice.id,
        paid_amount: result.updatedInvoice.paid_amount,
        status: result.updatedInvoice.status,
      },
      new_available_limit: result.newAvailableLimit,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Internal Server Error during invoice payment' },
      { status: 400 }
    );
  }
}
