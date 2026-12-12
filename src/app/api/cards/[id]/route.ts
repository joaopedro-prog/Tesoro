import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { calculateAvailableCreditLimit } from '@/lib/finance/cards';
import type { CreditCard, CreditCardInvoice } from '@/lib/finance/types';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    if (user) {
      const { data: card, error: cardError } = await supabase
        .from('credit_cards')
        .select('*')
        .eq('id', id)
        .eq('user_id', user.id)
        .single();

      if (!cardError && card) {
        const { data: invoices } = await supabase
          .from('credit_card_invoices')
          .select('*')
          .eq('card_id', id)
          .neq('status', 'paid');

        const available = calculateAvailableCreditLimit(
          card as CreditCard,
          (invoices || []) as CreditCardInvoice[]
        );

        return NextResponse.json({
          card: {
            ...card,
            available_limit: available,
          },
        });
      }
    }

    return NextResponse.json({ error: 'Credit card not found' }, { status: 404 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const body = await request.json();
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (body.name !== undefined) updates.name = String(body.name).trim();
    if (body.brand !== undefined) updates.brand = String(body.brand).trim();
    if (body.credit_limit !== undefined) updates.credit_limit = Number(body.credit_limit);
    if (body.closing_day !== undefined) updates.closing_day = parseInt(body.closing_day, 10);
    if (body.due_day !== undefined) updates.due_day = parseInt(body.due_day, 10);
    if (body.color !== undefined) updates.color = body.color;
    if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);

    if (user) {
      const { data, error } = await supabase
        .from('credit_cards')
        .update(updates)
        .eq('id', id)
        .eq('user_id', user.id)
        .select()
        .single();

      if (!error && data) {
        return NextResponse.json({ card: data });
      }
    }

    return NextResponse.json({ card: { id, ...updates } });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    if (user) {
      const { error } = await supabase
        .from('credit_cards')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    }

    return NextResponse.json({ success: true, message: 'Credit card deleted' });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
