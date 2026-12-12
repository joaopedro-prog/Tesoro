import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateInstallments } from '@/lib/finance/installments';
import { createInvoiceForCycle } from '@/lib/finance/invoices';
import type { CreditCard, CreditCardInvoice } from '@/lib/finance/types';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id: cardId } = params;
    const body = await request.json();
    const {
      amount,
      description,
      purchase_date,
      category_id,
      total_installments = 1,
      remainder_position = 'first',
    } = body;

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return NextResponse.json(
        { error: 'Purchase amount must be a positive number' },
        { status: 400 }
      );
    }

    const numInstallments = parseInt(total_installments, 10);
    if (isNaN(numInstallments) || numInstallments < 1) {
      return NextResponse.json(
        { error: 'Total installments must be an integer >= 1' },
        { status: 400 }
      );
    }

    if (!description || !String(description).trim()) {
      return NextResponse.json(
        { error: 'Description is required' },
        { status: 400 }
      );
    }

    const dateStr = purchase_date || new Date().toISOString().split('T')[0];

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

    let card: CreditCard;

    if (user) {
      const { data: cardData, error: cardError } = await supabase
        .from('credit_cards')
        .select('*')
        .eq('id', cardId)
        .eq('user_id', user.id)
        .single();

      if (cardError || !cardData) {
        return NextResponse.json(
          { error: 'Credit card not found or access denied' },
          { status: 404 }
        );
      }
      card = cardData as CreditCard;
    } else {
      // Standalone / mock fallback card
      card = {
        id: cardId,
        name: 'Cartão de Teste',
        brand: 'Mastercard',
        credit_limit: 10000.0,
        closing_day: 20,
        due_day: 27,
      };
    }

    // Execute domain installment generator
    const { group, installments } = generateInstallments(
      card,
      numAmount,
      numInstallments,
      dateStr,
      String(description).trim(),
      category_id,
      { remainderPosition: remainder_position as 'first' | 'last' }
    );

    if (user) {
      // 1. Insert installment group
      await supabase.from('installment_groups').insert({
        id: group.id,
        user_id: user.id,
        credit_card_id: card.id,
        total_amount: group.total_amount,
        total_installments: group.total_installments,
        base_installment_amount: group.base_installment_amount,
        description: group.description,
        start_invoice_month: group.start_invoice_month,
      });

      // 2. Ensure target invoices exist for each installment month
      const distinctInvoices = Array.from(new Set(installments.map((t) => t.invoice_id)));
      for (const invId of distinctInvoices) {
        if (!invId) continue;
        const refMonth = invId.replace(`inv-${card.id}-`, '');
        const { data: existingInv } = await supabase
          .from('credit_card_invoices')
          .select('id')
          .eq('id', invId)
          .single();

        if (!existingInv) {
          const newInvoice = createInvoiceForCycle(card, refMonth);
          await supabase.from('credit_card_invoices').insert({
            id: newInvoice.id,
            user_id: user.id,
            credit_card_id: card.id,
            reference_month: newInvoice.reference_month,
            closing_date: newInvoice.closing_date,
            due_date: newInvoice.due_date,
            total_amount: 0,
            paid_amount: 0,
            status: 'open',
          });
        }
      }

      // 3. Insert installment transactions
      for (const tx of installments) {
        await supabase.from('transactions').insert({
          id: tx.id,
          user_id: user.id,
          account_id: card.default_account_id,
          credit_card_id: card.id,
          invoice_id: tx.invoice_id,
          type: 'credit_card_expense',
          amount: tx.amount,
          category_id: tx.category_id,
          competence_date: tx.competence_date,
          status: 'completed',
          description: tx.description,
          installment_group_id: tx.installment_group_id,
          installment_number: tx.installment_number,
        });
      }
    }

    return NextResponse.json(
      {
        success: true,
        installment_group: group,
        installments,
        total_created: installments.length,
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Internal Server Error during installment purchase creation' },
      { status: 400 }
    );
  }
}
