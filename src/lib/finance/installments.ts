/**
 * Installment Split & Penny Conservation Engine
 * Accurately divides installment purchases across consecutive credit card billing cycles.
 */

import type { CreditCard, InstallmentGroup, Transaction } from './types.ts';
import { determineInvoiceCycle } from './cards.ts';

export interface GenerateInstallmentsOptions {
  /**
   * Where to allocate the rounding penny remainder:
   * - 'first': Installment 1 absorbs the cent remainder (as required by Technical Proposal §4.3 & DISPATCH).
   * - 'last': Last installment absorbs the cent remainder.
   * Default is 'first'.
   */
  remainderPosition?: 'first' | 'last';
}

export interface GenerateInstallmentsResult {
  group: InstallmentGroup;
  installments: Transaction[];
}

/**
 * Distributes an installment purchase of total amount T into N future invoices.
 *
 * Invariants:
 * 1. Base installment = floor(Total / N * 100) / 100.
 * 2. Remainder = Total - (Base * N).
 * 3. Default cent conservation: Installment 1 gets Base + Remainder;
 *    Installments 2..N get Base.
 * 4. Exact sum conservation: Sum of all installments = Total down to the exact penny.
 * 5. Installments are distributed into N consecutive monthly billing cycles starting
 *    from the cycle determined by `determineInvoiceCycle`.
 * 6. Generates 1 InstallmentGroup and N 'credit_card_expense' transactions.
 */
export function generateInstallments(
  card: CreditCard,
  totalAmount: number,
  totalInstallments: number,
  purchaseDateStr: string,
  description: string,
  categoryId?: string,
  options?: GenerateInstallmentsOptions
): GenerateInstallmentsResult {
  if (totalAmount <= 0) {
    throw new Error('Installment total amount must be positive');
  }

  if (totalInstallments < 1) {
    throw new Error('Installments must be at least 1');
  }

  const remainderPosition = options?.remainderPosition ?? 'first';

  const baseCycle = determineInvoiceCycle(card, purchaseDateStr);
  const [startYStr, startMStr] = baseCycle.referenceMonth.split('-');
  let currentYear = parseInt(startYStr, 10);
  let currentMonth = parseInt(startMStr, 10);

  const groupId = `ig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const baseAmount = Math.floor((totalAmount / totalInstallments) * 100) / 100;
  const remainder = Math.round((totalAmount - baseAmount * totalInstallments) * 100) / 100;

  const installments: Transaction[] = [];

  for (let k = 1; k <= totalInstallments; k++) {
    let installmentAmount: number;

    if (remainderPosition === 'first') {
      installmentAmount = k === 1 ? Math.round((baseAmount + remainder) * 100) / 100 : baseAmount;
    } else {
      installmentAmount =
        k === totalInstallments ? Math.round((baseAmount + remainder) * 100) / 100 : baseAmount;
    }

    const refMonth = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
    const invoiceId = `inv-${card.id}-${refMonth}`;

    installments.push({
      id: `tx-inst-${groupId}-${k}`,
      user_id: card.user_id,
      account_id: card.default_account_id || 'unassigned',
      credit_card_id: card.id,
      type: 'credit_card_expense',
      amount: installmentAmount,
      category_id: categoryId,
      competence_date: `${refMonth}-01`,
      status: 'completed',
      description: `${description} (${k}/${totalInstallments})`,
      installment_group_id: groupId,
      installment_number: k,
      invoice_id: invoiceId,
    });

    // Advance to next calendar month for next installment
    currentMonth += 1;
    if (currentMonth > 12) {
      currentMonth = 1;
      currentYear += 1;
    }
  }

  const group: InstallmentGroup = {
    id: groupId,
    user_id: card.user_id,
    card_id: card.id,
    total_amount: totalAmount,
    total_installments: totalInstallments,
    base_installment_amount: baseAmount,
    description,
    start_invoice_month: baseCycle.referenceMonth,
  };

  return { group, installments };
}
