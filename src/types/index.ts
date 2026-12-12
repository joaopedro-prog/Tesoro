/**
 * Domain TypeScript Types — Meu Financeiro PWA
 * Authoritative types matching TECHNICAL_PROPOSAL.md, PROJECT.md and the Relational Schema.
 */

export type AccountType = 'checking' | 'savings' | 'investment' | 'cash' | 'other';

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

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer_in'
  | 'transfer_out'
  | 'credit_card_expense'
  | 'invoice_payment';

export type TransactionStatus = 'pending' | 'completed' | 'cancelled';

export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface Transaction {
  id: string;
  user_id?: string;
  account_id?: string;
  credit_card_id?: string;
  invoice_id?: string;
  category_id?: string;
  type: TransactionType;
  amount: number; // Always positive
  competence_date: string; // YYYY-MM-DD
  settlement_date?: string; // YYYY-MM-DD
  status: TransactionStatus;
  description: string;
  notes?: string;
  recurrence?: RecurrenceFrequency;
  installment_group_id?: string;
  installment_number?: number;
  total_installments?: number;
  external_id?: string;
  category?: Category;
  account?: Account;
  created_at?: string;
  updated_at?: string;
}

export interface Category {
  id: string;
  user_id?: string | null; // null for system defaults
  parent_id?: string | null;
  name: string;
  type: 'income' | 'expense';
  icon?: string;
  color?: string;
  is_active?: boolean;
  budget_limit?: number;
  subcategories?: Category[];
}

export interface Transfer {
  id: string;
  user_id?: string;
  source_account_id: string;
  destination_account_id: string;
  source_transaction_id: string;
  destination_transaction_id: string;
  fee_transaction_id?: string;
  amount: number;
  transfer_date: string; // YYYY-MM-DD
  fee?: number;
  notes?: string;
  source_account?: Account;
  destination_account?: Account;
  created_at?: string;
}

export interface CreditCard {
  id: string;
  user_id?: string;
  name: string;
  brand: string;
  credit_limit: number;
  available_limit?: number;
  closing_day: number; // 1-31
  due_day: number; // 1-31
  default_account_id?: string;
  color?: string;
  is_active: boolean;
  created_at?: string;
}

export type InvoiceStatus = 'open' | 'closed' | 'paid' | 'overdue';

export interface CreditCardInvoice {
  id: string;
  user_id?: string;
  card_id: string;
  reference_month: string; // YYYY-MM
  closing_date: string; // YYYY-MM-DD
  due_date: string; // YYYY-MM-DD
  total_amount: number;
  paid_amount: number;
  status: InvoiceStatus;
  card?: CreditCard;
  transactions?: Transaction[];
  created_at?: string;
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

export interface BudgetLimitAlert {
  category_id: string;
  category_name: string;
  spent: number;
  budget_limit: number;
  percentage: number;
  is_exceeded: boolean;
  color: string;
}

export interface UpcomingBill {
  id: string;
  description: string;
  amount: number;
  due_date: string;
  days_until_due: number;
  type: 'expense' | 'invoice';
  account_or_card_name: string;
  is_paid: boolean;
}

export interface DashboardMetrics {
  // 11 Core Metrics from TECHNICAL_PROPOSAL.md & DISPATCH.md
  totalAvailableBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  monthlyResult: number; // monthlyIncome - monthlyExpense
  netWorth: number;
  totalDebts: number;
  totalInvestments: number;
  openInvoicesTotal: number;
  upcomingDueCount: number;
  upcomingDueTotal: number;
  savingsGoalProgress: number; // Percentage (0-100)
  budgetLimitAlerts: BudgetLimitAlert[];
  // Extra Trend Indicators
  incomeChangePercentage?: number;
  expenseChangePercentage?: number;
  savingsGoalCurrent?: number;
  savingsGoalTarget?: number;
}

export interface CashFlowPoint {
  date: string; // Label (e.g., '01/11', 'Semana 1')
  income: number;
  expense: number;
  balance: number;
}

export interface CategoryBreakdown {
  category_id: string;
  category_name: string;
  color: string;
  amount: number;
  percentage: number;
}

export interface PluggyConnection {
  id: string;
  user_id?: string;
  item_id: string;
  connector_id: number;
  connector_name: string;
  connector_logo_url?: string;
  status: 'UPDATED' | 'UPDATING' | 'WAITING_USER_INPUT' | 'LOGIN_ERROR' | 'OUTDATED';
  last_sync_at: string;
  accounts_count: number;
}

export interface ImportBatch {
  id: string;
  user_id?: string;
  account_id: string;
  source_type: 'ofx' | 'csv' | 'pluggy';
  filename?: string;
  total_records: number;
  imported_records: number;
  duplicate_records: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  created_at: string;
}

export type DeduplicationStatus =
  | 'NEW'
  | 'DUPLICATE_FITID'
  | 'DUPLICATE_HASH'
  | 'RECONCILED_FUZZY'
  | 'CONFLICT';

export interface DeduplicationResult {
  status: DeduplicationStatus;
  similarity_score?: number;
  matched_transaction_id?: string;
  message: string;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name?: string;
  avatar_url?: string;
  currency: string;
  monthly_savings_goal?: number;
  theme_preference: 'dark' | 'light' | 'system';
}
