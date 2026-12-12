import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { recalculateInvoiceTotal } from '@/lib/finance/invoices';
import type { CreditCardInvoice, Transaction } from '@/lib/finance/types';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    if (user) {
      const { data: invoice, error: invError } = await supabase
        .from('credit_card_invoices')
        .select(`
          *,
          card:credit_cards(*)
        `)
        .eq('id', id)
        .eq('user_id', user.id)
        .single();

      if (!invError && invoice) {
        // Fetch linked transactions
        const { data: txs } = await supabase
          .from('transactions')
          .select('*')
          .eq('invoice_id', id)
          .eq('user_id', user.id)
          .order('competence_date', { ascending: true });

        const enrichedInvoice = recalculateInvoiceTotal(
          invoice as CreditCardInvoice,
          (txs || []) as Transaction[]
        );

        return NextResponse.json({
          invoice: enrichedInvoice,
          transactions: txs || [],
        });
      }
    }

    return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
