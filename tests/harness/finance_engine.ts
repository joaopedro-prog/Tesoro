/**
 * Reference Financial Engine Harness
 * Authoritative implementations of mathematical invariants and domain rules
 * as defined in PROJECT.md and survey_datamodel.md.
 */

export type AccountType = 'checking' | 'savings' | 'investment' | 'cash' | 'other';
export type TransactionType = 'income' | 'expense' | 'transfer_in' | 'transfer_out' | 'credit_card_expense' | 'invoice_payment';
export type TransactionStatus = 'pending' | 'completed' | 'cancelled';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  initial_balance: number;
  current_balance: number;
  is_active: boolean;
  include_in_net_worth: boolean;
}

export interface Transaction {
  id: string;
  account_id: string;
  type: TransactionType;
  amount: number; // always positive in transactions table
  category_id?: string;
  competence_date: string; // YYYY-MM-DD
  settlement_date?: string; // YYYY-MM-DD
  status: TransactionStatus;
  description: string;
  installment_group_id?: string;
  installment_number?: number;
  invoice_id?: string;
  external_id?: string;
}

export interface Transfer {
  id: string;
  source_account_id: string;
  destination_account_id: string;
  source_transaction_id: string;
  destination_transaction_id: string;
  amount: number;
  transfer_date: string;
  fee?: number;
  notes?: string;
}

export interface CreditCard {
  id: string;
  name: string;
  brand: string;
  credit_limit: number;
  closing_day: number; // 1-31
  due_day: number;     // 1-31
  default_account_id?: string;
}

export interface CreditCardInvoice {
  id: string;
  card_id: string;
  reference_month: string; // YYYY-MM
  closing_date: string;    // YYYY-MM-DD
  due_date: string;        // YYYY-MM-DD
  total_amount: number;
  paid_amount: number;
  status: 'open' | 'closed' | 'paid' | 'overdue';
}

export interface InstallmentGroup {
  id: string;
  card_id: string;
  total_amount: number;
  total_installments: number;
  installment_amount: number;
  description: string;
  start_invoice_month: string;
}

/**
 * Recalculates account balance based on strictly completed transactions
 * Invariant: Initial + completed income + completed transfer_in - completed expense - completed transfer_out - completed invoice_payment
 */
export function calculateAccountBalance(account: Account, transactions: Transaction[]): number {
  let balance = Number(account.initial_balance);
  const accountTransactions = transactions.filter(
    (t) => t.account_id === account.id && t.status === 'completed'
  );

  for (const t of accountTransactions) {
    const amt = Number(t.amount);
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
        // Card expenses affect card invoices, not direct bank account balance!
        break;
    }
  }

  // Return rounded to 2 decimal places to prevent floating-point drift
  return Math.round(balance * 100) / 100;
}

/**
 * Calculates net worth across all active accounts flagged include_in_net_worth
 */
export function calculateNetWorth(accounts: Account[]): number {
  const sum = accounts
    .filter((a) => a.is_active && a.include_in_net_worth)
    .reduce((acc, curr) => acc + curr.current_balance, 0);
  return Math.round(sum * 100) / 100;
}

/**
 * Executes a neutral internal transfer between two accounts
 * Invariant: Creates 2 atomic transaction legs (transfer_out & transfer_in).
 * Net worth change is strictly 0.
 */
export function executeNeutralTransfer(
  source: Account,
  destination: Account,
  amount: number,
  date: string,
  notes?: string
): {
  transfer: Transfer;
  sourceTx: Transaction;
  destTx: Transaction;
  updatedSource: Account;
  updatedDest: Account;
} {
  if (amount <= 0) throw new Error('Transfer amount must be positive');
  if (source.id === destination.id) throw new Error('Cannot transfer to identical account');

  const transferId = `tr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const srcTxId = `tx-src-${transferId}`;
  const dstTxId = `tx-dst-${transferId}`;

  const sourceTx: Transaction = {
    id: srcTxId,
    account_id: source.id,
    type: 'transfer_out',
    amount,
    competence_date: date,
    settlement_date: date,
    status: 'completed',
    description: notes ? `Transferência enviada: ${notes}` : `Transferência para ${destination.name}`,
  };

  const destTx: Transaction = {
    id: dstTxId,
    account_id: destination.id,
    type: 'transfer_in',
    amount,
    competence_date: date,
    settlement_date: date,
    status: 'completed',
    description: notes ? `Transferência recebida: ${notes}` : `Transferência de ${source.name}`,
  };

  const transfer: Transfer = {
    id: transferId,
    source_account_id: source.id,
    destination_account_id: destination.id,
    source_transaction_id: srcTxId,
    destination_transaction_id: dstTxId,
    amount,
    transfer_date: date,
    notes,
  };

  const updatedSource: Account = {
    ...source,
    current_balance: Math.round((source.current_balance - amount) * 100) / 100,
  };

  const updatedDest: Account = {
    ...destination,
    current_balance: Math.round((destination.current_balance + amount) * 100) / 100,
  };

  return { transfer, sourceTx, destTx, updatedSource, updatedDest };
}

/**
 * Helper to get days in a given year/month (month 1-12)
 */
export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Determines the invoice cycle (reference month YYYY-MM) and closing date for a purchase date
 * Invariant: If purchase day >= card.closing_day, purchase belongs to month M+1
 * Handles short months (e.g. Feb 28/29, April 30) gracefully.
 */
export function determineInvoiceCycle(
  card: CreditCard,
  purchaseDateStr: string
): {
  referenceMonth: string;
  closingDate: string;
  dueDate: string;
  isBestDayPurchase: boolean;
} {
  const [yStr, mStr, dStr] = purchaseDateStr.split('-');
  let year = parseInt(yStr, 10);
  let month = parseInt(mStr, 10);
  const day = parseInt(dStr, 10);

  // If purchase is on or after the closing day, it enters next month's invoice
  const isBestDay = day === card.closing_day;
  if (day >= card.closing_day) {
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }

  const refMonthStr = `${year}-${String(month).padStart(2, '0')}`;

  // Determine actual closing date in that reference month
  const maxDaysClosingMonth = getDaysInMonth(year, month);
  const effClosingDay = Math.min(card.closing_day, maxDaysClosingMonth);
  const closingDate = `${year}-${String(month).padStart(2, '0')}-${String(effClosingDay).padStart(2, '0')}`;

  // Due date can be in same month or next month if due_day <= closing_day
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

  return { referenceMonth: refMonthStr, closingDate, dueDate, isBestDayPurchase: isBestDay };
}

/**
 * Distributes an installment purchase of total amount T into N future invoices.
 * Invariant:
 * - Creates 1 installment_group record
 * - Creates N transactions of type 'credit_card_expense'
 * - Sum of all installments = total_amount exactly down to the penny
 * - Installments are placed in N consecutive reference months
 */
export function generateInstallments(
  card: CreditCard,
  totalAmount: number,
  totalInstallments: number,
  purchaseDateStr: string,
  description: string,
  categoryId?: string
): {
  group: InstallmentGroup;
  installments: Transaction[];
} {
  if (totalAmount <= 0) throw new Error('Installment total amount must be positive');
  if (totalInstallments < 1) throw new Error('Installments must be at least 1');

  const baseCycle = determineInvoiceCycle(card, purchaseDateStr);
  const [startYStr, startMStr] = baseCycle.referenceMonth.split('-');
  let currentYear = parseInt(startYStr, 10);
  let currentMonth = parseInt(startMStr, 10);

  const groupId = `ig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const baseAmount = Math.floor((totalAmount / totalInstallments) * 100) / 100;
  let allocatedSum = 0;

  const installments: Transaction[] = [];

  for (let k = 1; k <= totalInstallments; k++) {
    const isLast = k === totalInstallments;
    const installmentAmount = isLast
      ? Math.round((totalAmount - allocatedSum) * 100) / 100
      : baseAmount;
    allocatedSum += installmentAmount;

    const refMonth = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
    const invoiceId = `inv-${card.id}-${refMonth}`;

    installments.push({
      id: `tx-inst-${groupId}-${k}`,
      account_id: card.default_account_id || 'unassigned',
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

    // Advance to next month for next installment
    currentMonth += 1;
    if (currentMonth > 12) {
      currentMonth = 1;
      currentYear += 1;
    }
  }

  const group: InstallmentGroup = {
    id: groupId,
    card_id: card.id,
    total_amount: totalAmount,
    total_installments: totalInstallments,
    installment_amount: baseAmount,
    description,
    start_invoice_month: baseCycle.referenceMonth,
  };

  return { group, installments };
}

/**
 * Calculates available credit limit
 * Invariant: credit_limit - sum of unpaid invoices / transactions
 */
export function calculateAvailableCreditLimit(
  card: CreditCard,
  openInvoices: CreditCardInvoice[]
): number {
  const unpaidTotal = openInvoices
    .filter((inv) => inv.card_id === card.id && inv.status !== 'paid')
    .reduce((acc, inv) => acc + (inv.total_amount - inv.paid_amount), 0);

  const available = card.credit_limit - unpaidTotal;
  return Math.round(available * 100) / 100;
}

/**
 * Pays a credit card invoice from a bank account
 * Invariant:
 * - Debits payment_account
 * - Invoice status -> 'paid'
 * - Restores available credit limit
 * - Invariant Anti-duplication: Does NOT generate an expense in monthly P&L!
 */
export function payCreditCardInvoice(
  account: Account,
  invoice: CreditCardInvoice,
  card: CreditCard,
  paymentDate: string,
  amountToPay?: number
): {
  paymentTx: Transaction;
  updatedAccount: Account;
  updatedInvoice: CreditCardInvoice;
  newAvailableLimit: number;
} {
  const payAmt = amountToPay ?? (invoice.total_amount - invoice.paid_amount);
  if (payAmt <= 0) throw new Error('Payment amount must be positive');

  const paymentTx: Transaction = {
    id: `tx-pay-${invoice.id}-${Date.now()}`,
    account_id: account.id,
    type: 'invoice_payment',
    amount: payAmt,
    competence_date: paymentDate,
    settlement_date: paymentDate,
    status: 'completed',
    description: `Pagamento fatura ${card.name} - Ref ${invoice.reference_month}`,
    invoice_id: invoice.id,
  };

  const updatedAccount: Account = {
    ...account,
    current_balance: Math.round((account.current_balance - payAmt) * 100) / 100,
  };

  const newPaidAmt = Math.round((invoice.paid_amount + payAmt) * 100) / 100;
  const isFullyPaid = newPaidAmt >= invoice.total_amount;

  const updatedInvoice: CreditCardInvoice = {
    ...invoice,
    paid_amount: newPaidAmt,
    status: isFullyPaid ? 'paid' : 'open',
  };

  // Remaining unpaid across this card
  const newAvailableLimit = calculateAvailableCreditLimit(card, [updatedInvoice]);

  return {
    paymentTx,
    updatedAccount,
    updatedInvoice,
    newAvailableLimit,
  };
}

/**
 * Computes Monthly P&L (DRE / Resultado Mensal)
 * Invariant:
 * - Total Income: sum of 'income' transactions only
 * - Total Expense: sum of 'expense' and 'credit_card_expense' transactions
 * - Transfer_in, Transfer_out, and Invoice_payment are strictly EXCLUDED!
 */
export function computeMonthlyPnL(
  transactions: Transaction[],
  yearMonth: string // YYYY-MM
): {
  totalIncome: number;
  totalExpense: number;
  netResult: number;
} {
  let totalIncome = 0;
  let totalExpense = 0;

  for (const t of transactions) {
    if (t.status !== 'completed') continue;
    if (!t.competence_date.startsWith(yearMonth)) continue;

    const amt = Number(t.amount);
    if (t.type === 'income') {
      totalIncome += amt;
    } else if (t.type === 'expense' || t.type === 'credit_card_expense') {
      totalExpense += amt;
    }
    // transfer_in, transfer_out, invoice_payment are ignored in P&L
  }

  totalIncome = Math.round(totalIncome * 100) / 100;
  totalExpense = Math.round(totalExpense * 100) / 100;
  const netResult = Math.round((totalIncome - totalExpense) * 100) / 100;

  return { totalIncome, totalExpense, netResult };
}
