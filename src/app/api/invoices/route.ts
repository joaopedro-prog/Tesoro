import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import type { CreditCardInvoice } from '@/lib/finance/types';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const cardId = searchParams.get('card_id');
    const status = searchParams.get('status');

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    if (user) {
      let query = supabase
        .from('credit_card_invoices')
        .select(`
          *,
          card:credit_cards(id, name, brand, credit_limit, closing_day, due_day)
        `)
        .eq('user_id', user.id)
        .order('reference_month', { ascending: false });

      if (cardId) query = query.eq('credit_card_id', cardId);
      if (status) query = query.eq('status', status);

      const { data, error } = await query;
      if (!error && data) {
        return NextResponse.json({ invoices: data, total: data.length });
      }
    }

    return NextResponse.json({ invoices: [], total: 0 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
