/**
 * Account Balance & Ledger Recalculation Engine
 * Enforces strict mathematical balance and net worth invariants.
 */

import type { Account, Transaction, MonthlyPnL } from './types.ts';

/**
 * Calculates account balance based on strictly completed transactions.
 * Invariant: Initial + completed income + completed transfer_in
 *            - completed expense - completed transfer_out - completed invoice_payment.
 *
 * Pending or cancelled transactions have zero effect on available balance.
 * Credit card expenses affect credit card invoices, not direct bank accounts.
 * Prevents IEEE 754 floating-point drift by rounding to two decimal places.
 */
export function calculateAccountBalance(account: Account, transactions: Transaction[]): number {
  let balance = Number(account.initial_balance || 0);

  const accountTransactions = transactions.filter(
    (t) => t.account_id === account.id && t.status === 'completed'
  );

  for (const t of accountTransactions) {
    const amt = Number(t.amount);
    if (!Number.isFinite(amt) || amt < 0) {
      continue;
    }

    switch (t.type) {
      case 'income':
      case 'transfer_in':
        balance += amt;
        break;
      case 'expense':
      case 'transfer_out':
      case 'invoice_payment':
        balance -= amt;
        break;
      case 'credit_card_expense':
        // Card expenses hit card invoices, not direct bank account balance!
        break;
    }
  }

  return Math.round(balance * 100) / 100;
}

/**
 * Calculates net worth across all active accounts flagged `include_in_net_worth`.
 * Accounts marked `include_in_net_worth: false` are excluded from the total sum.
 */
export function calculateNetWorth(accounts: Account[]): number {
  const sum = accounts
    .filter((a) => a.is_active && a.include_in_net_worth)
    .reduce((acc, curr) => acc + Number(curr.current_balance || 0), 0);

  return Math.round(sum * 100) / 100;
}

/**
 * Computes Monthly Profit & Loss (DRE / Resultado Mensal).
 *
 * Invariant:
 * - Total Income: sum of 'income' transactions only.
 * - Total Expense: sum of 'expense' and 'credit_card_expense' transactions.
 * - transfer_in, transfer_out, and invoice_payment are strictly EXCLUDED!
 * - Net Result = Total Income - Total Expense.
 */
export function computeMonthlyPnL(
  transactions: Transaction[],
  yearMonth: string // YYYY-MM
): MonthlyPnL {
  let totalIncome = 0;
  let totalExpense = 0;

  for (const t of transactions) {
    if (t.status !== 'completed') continue;
    if (!t.competence_date || !t.competence_date.startsWith(yearMonth)) continue;

    const amt = Number(t.amount);
    if (!Number.isFinite(amt) || amt < 0) continue;

    if (t.type === 'income') {
      totalIncome += amt;
    } else if (t.type === 'expense' || t.type === 'credit_card_expense') {
      totalExpense += amt;
    }
    // transfer_in, transfer_out, and invoice_payment are strictly excluded from P&L
  }

  totalIncome = Math.round(totalIncome * 100) / 100;
  totalExpense = Math.round(totalExpense * 100) / 100;
  const netResult = Math.round((totalIncome - totalExpense) * 100) / 100;

  return { totalIncome, totalExpense, netResult };
}

/**
 * Replays ledger transactions against an account to verify consistency
 * and detect any balance drift between stored current_balance and ledger sum.
 */
export function recalculateAccountBalance(
  account: Account,
  transactions: Transaction[]
): {
  newBalance: number;
  storedBalance: number;
  delta: number;
  transactionCount: number;
  hasDrift: boolean;
} {
  const newBalance = calculateAccountBalance(account, transactions);
  const storedBalance = Number(account.current_balance || 0);
  const delta = Math.round((newBalance - storedBalance) * 100) / 100;
  const completedTxCount = transactions.filter(
    (t) => t.account_id === account.id && t.status === 'completed'
  ).length;

  return {
    newBalance,
    storedBalance,
    delta,
    transactionCount: completedTxCount,
    hasDrift: Math.abs(delta) > 0.0001,
  };
}
