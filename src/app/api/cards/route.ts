import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { calculateAvailableCreditLimit } from '@/lib/finance/cards';
import type { CreditCard, CreditCardInvoice } from '@/lib/finance/types';

const inMemoryCards: Map<string, CreditCard> = new Map([
  [
    'card-default-1',
    {
      id: 'card-default-1',
      name: 'Nubank Ultravioleta',
      brand: 'Mastercard',
      credit_limit: 10000.0,
      closing_day: 20,
      due_day: 27,
      color: '#820ad1',
      is_active: true,
      created_at: new Date().toISOString(),
    },
  ],
]);

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    if (user) {
      const { data: cards, error: cardsError } = await supabase
        .from('credit_cards')
        .select('*')
        .eq('user_id', user.id)
        .order('name');

      if (!cardsError && cards) {
        // Fetch unpaid invoices to enrich cards with live available limits
        const { data: invoices } = await supabase
          .from('credit_card_invoices')
          .select('*')
          .eq('user_id', user.id)
          .neq('status', 'paid');

        const enrichedCards = (cards as CreditCard[]).map((c) => {
          const cardInvoices = ((invoices || []) as CreditCardInvoice[]).filter(
            (inv) => inv.card_id === c.id
          );
          return {
            ...c,
            available_limit: calculateAvailableCreditLimit(c, cardInvoices),
          };
        });

        return NextResponse.json({ cards: enrichedCards, total: enrichedCards.length });
      }
    }

    const cards = Array.from(inMemoryCards.values()).map((c) => ({
      ...c,
      available_limit: c.credit_limit,
    }));
    return NextResponse.json({ cards, total: cards.length });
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
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    const newCard: CreditCard = {
      id: body.id || `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      user_id: user?.id,
      name: String(name).trim(),
      brand: String(brand).trim(),
      credit_limit: limit,
      closing_day: cDay,
      due_day: dDay,
      default_account_id,
      color: color || '#820ad1',
      is_active: true,
      created_at: new Date().toISOString(),
    };

    if (user) {
      const { data, error } = await supabase
        .from('credit_cards')
        .insert({
          id: newCard.id,
          user_id: user.id,
          name: newCard.name,
          brand: newCard.brand,
          credit_limit: newCard.credit_limit,
          closing_day: newCard.closing_day,
          due_day: newCard.due_day,
          default_account_id: newCard.default_account_id,
          color: newCard.color,
          is_active: newCard.is_active,
        })
        .select()
        .single();

      if (!error && data) {
        return NextResponse.json({ card: data }, { status: 201 });
      }
    }

    inMemoryCards.set(newCard.id, newCard);
    return NextResponse.json({ card: newCard }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
