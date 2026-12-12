/**
 * Credit Card Invoice Lifecycle & Payment Engine
 * Handles invoice creation, closing, and liability payment without duplicate consumption expense.
 */

import type { Account, CreditCard, CreditCardInvoice, Transaction } from './types.ts';
import { calculateAvailableCreditLimit, getDaysInMonth } from './cards.ts';

export interface PayInvoiceResult {
  paymentTx: Transaction;
  updatedAccount: Account;
  updatedInvoice: CreditCardInvoice;
  newAvailableLimit: number;
}

export interface PayInvoiceOptions {
  authenticatedUserId?: string;
}

/**
 * Pays a credit card invoice from a bank account.
 *
 * Invariants:
 * 1. Debits paying bank account with type 'invoice_payment'.
 * 2. Updates invoice paid_amount and transitions status ('paid' or 'partially_paid').
 * 3. Restores available credit card limit by the paid amount.
 * 4. Zero duplicate consumption expense: type 'invoice_payment' is strictly
 *    excluded from monthly DRE/P&L calculations.
 * 5. Mitigates IDOR by validating user ownership of the paying bank account and invoice.
 */
export function payCreditCardInvoice(
  account: Account,
  invoice: CreditCardInvoice,
  card: CreditCard,
  paymentDate: string,
  amountToPay?: number,
  options?: PayInvoiceOptions
): PayInvoiceResult {
  // IDOR Mitigation
  if (options?.authenticatedUserId) {
    if (account.user_id && account.user_id !== options.authenticatedUserId) {
      throw new Error('Conta de pagamento não autorizada para o usuário autenticado');
    }
    if (invoice.user_id && invoice.user_id !== options.authenticatedUserId) {
      throw new Error('Fatura não autorizada para o usuário autenticado');
    }
  }

  const unpaidRemaining = Math.max(
    0,
    Math.round((Number(invoice.total_amount || 0) - Number(invoice.paid_amount || 0)) * 100) / 100
  );
  const payAmt = amountToPay ?? unpaidRemaining;

  if (payAmt <= 0) {
    throw new Error('Payment amount must be positive');
  }

  const paymentTx: Transaction = {
    id: `tx-pay-${invoice.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    user_id: account.user_id,
    account_id: account.id,
    credit_card_id: card.id,
    invoice_id: invoice.id,
    type: 'invoice_payment',
    amount: payAmt,
    competence_date: paymentDate,
    settlement_date: paymentDate,
    status: 'completed',
    description: `Pagamento fatura ${card.name} - Ref ${invoice.reference_month}`,
    notes: `Liquidação de fatura ${invoice.id} via conta ${account.name}`,
  };

  const updatedAccount: Account = {
    ...account,
    current_balance:
      Math.round((Number(account.current_balance || 0) - payAmt) * 100) / 100,
  };

  const newPaidAmt = Math.round((Number(invoice.paid_amount || 0) + payAmt) * 100) / 100;
  const isFullyPaid = newPaidAmt >= Number(invoice.total_amount || 0);

  const updatedInvoice: CreditCardInvoice = {
    ...invoice,
    paid_amount: newPaidAmt,
    status: isFullyPaid ? 'paid' : newPaidAmt > 0 ? 'partially_paid' : 'open',
  };

  const newAvailableLimit = calculateAvailableCreditLimit(card, [updatedInvoice]);

  return {
    paymentTx,
    updatedAccount,
    updatedInvoice,
    newAvailableLimit,
  };
}

/**
 * Recalculates the total of an invoice based on its linked credit card transactions.
 */
export function recalculateInvoiceTotal(
  invoice: CreditCardInvoice,
  transactions: Transaction[]
): CreditCardInvoice {
  const linkedCardExpenses = transactions.filter(
    (t) =>
      t.invoice_id === invoice.id &&
      t.type === 'credit_card_expense' &&
      t.status !== 'cancelled'
  );

  const total = linkedCardExpenses.reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const roundedTotal = Math.round(total * 100) / 100;
  const paid = Number(invoice.paid_amount || 0);

  let status = invoice.status;
  if (paid >= roundedTotal && roundedTotal > 0) {
    status = 'paid';
  } else if (paid > 0) {
    status = 'partially_paid';
  }

  return {
    ...invoice,
    total_amount: roundedTotal,
    status,
  };
}

/**
 * Creates an invoice for a given reference month (YYYY-MM).
 */
export function createInvoiceForCycle(
  card: CreditCard,
  referenceMonth: string
): CreditCardInvoice {
  const [yStr, mStr] = referenceMonth.split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);

  const effClosingDay = Math.min(card.closing_day, getDaysInMonth(year, month));
  const closingDate = `${year}-${String(month).padStart(2, '0')}-${String(effClosingDay).padStart(2, '0')}`;

  let dueYear = year;
  let dueMonth = month;
  if (card.due_day <= card.closing_day) {
    dueMonth += 1;
    if (dueMonth > 12) {
      dueMonth = 1;
      dueYear += 1;
    }
  }

  const effDueDay = Math.min(card.due_day, getDaysInMonth(dueYear, dueMonth));
  const dueDate = `${dueYear}-${String(dueMonth).padStart(2, '0')}-${String(effDueDay).padStart(2, '0')}`;

  return {
    id: `inv-${card.id}-${referenceMonth}`,
    user_id: card.user_id,
    card_id: card.id,
    reference_month: referenceMonth,
    closing_date: closingDate,
    due_date: dueDate,
    total_amount: 0.0,
    paid_amount: 0.0,
    status: 'open',
  };
}
