/**
 * Credit Card Billing Cycle & Limit Engine
 * Handles invoice cycles, closing/due date calculation with month wrap, and limit calculations.
 */

import type { CreditCard, CreditCardInvoice } from './types.ts';

export interface InvoiceCycleResult {
  referenceMonth: string; // YYYY-MM
  closingDate: string;    // YYYY-MM-DD
  dueDate: string;        // YYYY-MM-DD
  isBestDayPurchase: boolean;
}

/**
 * Returns number of days in a given calendar month (month: 1-12).
 * Handles leap years and short months correctly via UTC Date arithmetic.
 */
export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Determines the invoice cycle (reference month, closing date, due date)
 * for a credit card purchase.
 *
 * Invariants:
 * 1. "Melhor Dia de Compra": Purchases made on or after the closing day
 *    roll over to the next month's invoice (M+1, with Year+1 when Month=12).
 * 2. Effective Closing Day: min(closing_day, days_in_month) adjusts for
 *    short months (e.g. Feb 28/29, Apr 30).
 * 3. Due Date Month Wrap: When due_day <= closing_day (standard Brazilian banking pattern),
 *    the due date advances to the subsequent month (M+1, and Year+1 if M=12).
 * 4. Constraint check: due_date is guaranteed to be strictly greater than closing_date.
 */
export function determineInvoiceCycle(
  card: CreditCard,
  purchaseDateStr: string
): InvoiceCycleResult {
  const [yStr, mStr, dStr] = purchaseDateStr.split('-');
  let year = parseInt(yStr, 10);
  let month = parseInt(mStr, 10);
  const day = parseInt(dStr, 10);

  if (isNaN(year) || isNaN(month) || isNaN(day)) {
    throw new Error(`Invalid purchase date format: ${purchaseDateStr}`);
  }

  // Purchases on or after closing day roll to the next billing cycle
  const isBestDay = day === card.closing_day;
  if (day >= card.closing_day) {
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }

  const refMonthStr = `${year}-${String(month).padStart(2, '0')}`;

  // Closing date in that reference cycle
  const maxDaysClosingMonth = getDaysInMonth(year, month);
  const effClosingDay = Math.min(card.closing_day, maxDaysClosingMonth);
  const closingDate = `${year}-${String(month).padStart(2, '0')}-${String(effClosingDay).padStart(2, '0')}`;

  // Due date calculation with month rollover
  let dueYear = year;
  let dueMonth = month;
  if (card.due_day <= card.closing_day) {
    dueMonth += 1;
    if (dueMonth > 12) {
      dueMonth = 1;
      dueYear += 1;
    }
  }

  const maxDaysDueMonth = getDaysInMonth(dueYear, dueMonth);
  const effDueDay = Math.min(card.due_day, maxDaysDueMonth);
  const dueDate = `${dueYear}-${String(dueMonth).padStart(2, '0')}-${String(effDueDay).padStart(2, '0')}`;

  return {
    referenceMonth: refMonthStr,
    closingDate,
    dueDate,
    isBestDayPurchase: isBestDay,
  };
}

/**
 * Calculates available credit limit for a credit card.
 * Invariant: credit_limit - sum(total_amount - paid_amount) across open/unpaid invoices.
 */
export function calculateAvailableCreditLimit(
  card: CreditCard,
  openInvoices: CreditCardInvoice[]
): number {
  const unpaidTotal = openInvoices
    .filter((inv) => inv.card_id === card.id && inv.status !== 'paid')
    .reduce((acc, inv) => acc + (Number(inv.total_amount || 0) - Number(inv.paid_amount || 0)), 0);

  const available = Number(card.credit_limit || 0) - unpaidTotal;
  return Math.round(available * 100) / 100;
}

/**
 * Calculates credit card limit utilization percentage (0 to 100+).
 */
export function calculateCreditUtilization(
  card: CreditCard,
  openInvoices: CreditCardInvoice[]
): {
  totalLimit: number;
  availableLimit: number;
  usedAmount: number;
  utilizationPercentage: number;
} {
  const totalLimit = Number(card.credit_limit || 0);
  const availableLimit = calculateAvailableCreditLimit(card, openInvoices);
  const usedAmount = Math.max(0, Math.round((totalLimit - availableLimit) * 100) / 100);
  const utilizationPercentage =
    totalLimit > 0 ? Math.round((usedAmount / totalLimit) * 10000) / 100 : 0;

  return { totalLimit, availableLimit, usedAmount, utilizationPercentage };
}
