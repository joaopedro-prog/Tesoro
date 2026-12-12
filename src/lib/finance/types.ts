/**
 * Core Domain Models & Financial Interfaces
 * Reflecting the PostgreSQL schema and domain invariants of Meu Financeiro.
 */

export type AccountType = 'checking' | 'savings' | 'investment' | 'cash' | 'other';

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer_in'
  | 'transfer_out'
  | 'credit_card_expense'
  | 'invoice_payment';

export type TransactionStatus = 'pending' | 'completed' | 'cancelled';

export interface Account {
  id: string;
  user_id?: string;
  name: string;
  type: AccountType;
  color?: string;
  icon?: string;
  initial_balance: number;
  current_balance: number;
  is_active: boolean;
  include_in_net_worth: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Transaction {
  id: string;
  user_id?: string;
  account_id: string;
  type: TransactionType;
  amount: number; // Always positive magnitude
  category_id?: string;
  credit_card_id?: string;
  invoice_id?: string;
  installment_group_id?: string;
  installment_number?: number;
  competence_date: string; // YYYY-MM-DD
  settlement_date?: string; // YYYY-MM-DD
  status: TransactionStatus;
  description: string;
  notes?: string;
  external_id?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Transfer {
  id: string;
  user_id?: string;
  source_account_id: string;
  destination_account_id: string;
  source_transaction_id: string;
  destination_transaction_id: string;
  amount: number;
  fee?: number;
  fee_transaction_id?: string;
  transfer_date: string;
  notes?: string;
  created_at?: string;
}

export interface CreditCard {
  id: string;
  user_id?: string;
  name: string;
  brand: string;
  credit_limit: number;
  closing_day: number; // 1-31
  due_day: number;     // 1-31
  default_account_id?: string;
  color?: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export type InvoiceStatus = 'open' | 'closed' | 'paid' | 'partially_paid' | 'overdue';

export interface CreditCardInvoice {
  id: string;
  user_id?: string;
  card_id: string;
  reference_month: string; // YYYY-MM
  closing_date: string;    // YYYY-MM-DD
  due_date: string;        // YYYY-MM-DD
  total_amount: number;
  paid_amount: number;
  status: InvoiceStatus;
  created_at?: string;
  updated_at?: string;
}

export interface InstallmentGroup {
  id: string;
  user_id?: string;
  card_id: string;
  total_amount: number;
  total_installments: number;
  base_installment_amount: number;
  description: string;
  start_invoice_month: string; // YYYY-MM
  created_at?: string;
}

export interface MonthlyPnL {
  totalIncome: number;
  totalExpense: number;
  netResult: number;
}
