import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { calculateAvailableCreditLimit } from '@/lib/finance/cards';
import type { CreditCard, CreditCardInvoice } from '@/lib/finance/types';

export async function GET() {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: cards, error: cardsError } = await supabase
      .from('credit_cards')
      .select('*')
      .eq('user_id', user.id)
      .order('name');

    if (cardsError) {
      return NextResponse.json({ error: cardsError.message }, { status: 400 });
    }

    // Fetch unpaid invoices to enrich cards with live available limits
    const { data: invoices } = await supabase
      .from('credit_card_invoices')
      .select('*')
      .eq('user_id', user.id)
      .neq('status', 'paid');

    const enrichedCards = ((cards || []) as CreditCard[]).map((c) => {
      const cardInvoices = ((invoices || []) as CreditCardInvoice[]).filter(
        (inv) => inv.card_id === c.id || (inv as any).credit_card_id === c.id
      );
      return {
        ...c,
        available_limit: calculateAvailableCreditLimit(c, cardInvoices),
      };
    });

    return NextResponse.json({ cards: enrichedCards, total: enrichedCards.length });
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
    const { name, brand, credit_limit, closing_day, due_day, default_account_id, color } = body;

    if (!name || !brand) {
      return NextResponse.json(
        { error: 'Card name and brand are required' },
        { status: 400 }
      );
    }

    const limit = Number(credit_limit);
    if (!Number.isFinite(limit) || limit <= 0) {
      return NextResponse.json(
        { error: 'Credit limit must be a positive number' },
        { status: 400 }
      );
    }

    const cDay = parseInt(closing_day, 10);
    const dDay = parseInt(due_day, 10);

    if (isNaN(cDay) || cDay < 1 || cDay > 31) {
      return NextResponse.json(
        { error: 'Closing day must be an integer between 1 and 31' },
        { status: 400 }
      );
    }

    if (isNaN(dDay) || dDay < 1 || dDay > 31) {
      return NextResponse.json(
        { error: 'Due day must be an integer between 1 and 31' },
        { status: 400 }
      );
    }

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data, error } = await supabase
      .from('credit_cards')
      .insert({
        user_id: user.id,
        name: String(name).trim(),
        brand: String(brand).trim().toLowerCase(),
        limit_amount: limit,
        closing_day: cDay,
        due_day: dDay,
        default_payment_account_id: default_account_id || null,
        color: color || '#820ad1',
        is_active: true,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ card: data }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
