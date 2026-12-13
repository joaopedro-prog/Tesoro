'use client';

import * as React from 'react';
import { createBrowserClient } from '@/lib/supabase/client';
import {
  DEFAULT_JOAO_PEDRO_PLANNING_ITEMS,
  type PlanningItem,
} from '@/lib/finance/planning';
import {
  getEffectiveAccountBalance,
  reconcileAdjustmentsOnSync,
  type PendingBalanceAdjustment,
} from '@/lib/finance/adjustments';
import type {
  Account,
  AccountType,
  BudgetLimitAlert,
  CashFlowPoint,
  Category,
  CategoryBreakdown,
  CreditCard,
  CreditCardInvoice,
  DashboardMetrics,
  Transaction,
  UpcomingBill,
} from '@/types';

export interface MonthlyComparisonPoint {
  month: string;
  receitas: number;
  despesas: number;
}

export interface SavedPluggyItem {
  itemId: string;
  connectorName: string;
  lastSyncAt: string;
  accountsCount: number;
  isMock: boolean;
}

export interface PersistedTransaction extends Transaction {
  operation_type?: string;
  is_considered?: boolean;
  custom_description?: string;
}

interface PersistedState {
  accounts: Account[];
  cards: CreditCard[];
  invoices: CreditCardInvoice[];
  transactions: PersistedTransaction[];
  pluggyItems: SavedPluggyItem[];
  goalTarget: number;
  goalName: string;
  planningItems?: PlanningItem[];
  planningInitialBalance?: number;
  planningOperationalFloor?: number;
  planningIncludeVA?: boolean;
  customCardSettings?: Record<string, { name?: string; color?: string }>;
  balanceAdjustments?: PendingBalanceAdjustment[];
}

const STORAGE_STATE_KEY = 'meu_financeiro_real_state_v1';
const LEGACY_PLUGGY_ITEMS_KEY = 'meu_financeiro_pluggy_items_v1';

export const SYSTEM_CATEGORIES: Category[] = [
  { id: 'cat-salario', name: 'Salário', type: 'income', color: '#10b981', icon: 'briefcase' },
  { id: 'cat-rendimentos', name: 'Rendimentos / Extras', type: 'income', color: '#059669', icon: 'trending-up' },
  { id: 'cat-pix-in', name: 'Pix Recebido', type: 'income', color: '#14b8a6', icon: 'arrow-down-left' },
  { id: 'cat-alimentacao', name: 'Alimentação', type: 'expense', color: '#f59e0b', icon: 'utensils' },
  { id: 'cat-moradia', name: 'Moradia', type: 'expense', color: '#6366f1', icon: 'home' },
  { id: 'cat-transporte', name: 'Transporte', type: 'expense', color: '#3b82f6', icon: 'car' },
  { id: 'cat-saude', name: 'Saúde', type: 'expense', color: '#ec4899', icon: 'heart' },
  { id: 'cat-lazer', name: 'Lazer & Assinaturas', type: 'expense', color: '#8b5cf6', icon: 'gamepad-2' },
  { id: 'cat-compras', name: 'Compras', type: 'expense', color: '#0ea5e9', icon: 'shopping-bag' },
  { id: 'cat-pix-out', name: 'Pix Enviado', type: 'expense', color: '#f97316', icon: 'zap' },
  { id: 'cat-tarifas', name: 'Tarifas & Seguros', type: 'expense', color: '#64748b', icon: 'shield' },
  { id: 'cat-outros', name: 'Outros', type: 'expense', color: '#94a3b8', icon: 'tag' },
];

const EMPTY_STATE: PersistedState = {
  accounts: [],
  cards: [],
  invoices: [],
  transactions: [],
  pluggyItems: [],
  goalTarget: 0,
  goalName: 'Objetivo Principal',
  planningItems: DEFAULT_JOAO_PEDRO_PLANNING_ITEMS,
  planningInitialBalance: 1620, // SESI recebido no último dia do mês anterior
  planningOperationalFloor: 1000,
  balanceAdjustments: [],
};

function getCurrentMonthISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function mapPluggyCategory(
  rawCategory: string | undefined,
  description: string,
  operationType: string | undefined,
  isIncome: boolean
): string {
  const desc = description.toLowerCase();
  const cat = (rawCategory || '').toLowerCase();
  const op = (operationType || '').toUpperCase();

  if (isIncome) {
    if (desc.includes('salário') || desc.includes('salario') || op === 'FOLHA_PAGAMENTO') {
      return 'cat-salario';
    }
    if (op === 'PIX' || desc.includes('pix')) {
      return 'cat-pix-in';
    }
    return 'cat-rendimentos';
  }

  if (op === 'PIX' || desc.includes('pix enviado') || desc.includes('pix ')) return 'cat-pix-out';
  if (cat.includes('food') || cat.includes('grocer') || desc.includes('ifood') || desc.includes('mercado') || desc.includes('restaur')) {
    return 'cat-alimentacao';
  }
  if (cat.includes('transport') || desc.includes('uber') || desc.includes('99') || desc.includes('posto')) {
    return 'cat-transporte';
  }
  if (cat.includes('health') || cat.includes('pharmac') || desc.includes('drogaria') || desc.includes('farmacia')) {
    return 'cat-saude';
  }
  if (cat.includes('housing') || cat.includes('utilit') || desc.includes('energia') || desc.includes('internet') || desc.includes('aluguel')) {
    return 'cat-moradia';
  }
  if (cat.includes('entertainment') || cat.includes('digital') || desc.includes('netflix') || desc.includes('spotify')) {
    return 'cat-lazer';
  }
  if (desc.includes('seguro') || desc.includes('tarifa') || desc.includes('iof')) {
    return 'cat-tarifas';
  }
  if (cat.includes('shop') || cat.includes('retail')) {
    return 'cat-compras';
  }
  return 'cat-outros';
}

function parseDayFromISO(isoDate: string | undefined, fallback: number): number {
  if (!isoDate) return fallback;
  const part = isoDate.split('T')[0]?.split('-')[2];
  const day = Number(part);
  return Number.isFinite(day) && day >= 1 && day <= 31 ? day : fallback;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
}

export interface FinanceContextValue {
  userProfile: UserProfile | null;
  accounts: Account[];
  categories: Category[];
  cards: CreditCard[];
  invoices: CreditCardInvoice[];
  transactions: PersistedTransaction[];
  pluggyItems: SavedPluggyItem[];
  planningItems: PlanningItem[];
  planningInitialBalance: number;
  planningOperationalFloor: number;
  balanceAdjustments: PendingBalanceAdjustment[];
  getEffectiveBalance: (accountId: string) => number;
  goalTarget: number;
  goalName: string;
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  isHydrated: boolean;
  isSyncing: boolean;
  syncError: string | null;
  syncMessage: string | null;
  metrics: DashboardMetrics;
  savingsRate: number;
  cashFlowSeries: CashFlowPoint[];
  monthlyComparisonSeries: MonthlyComparisonPoint[];
  yearlySeries: MonthlyComparisonPoint[];
  categoryBreakdown: CategoryBreakdown[];
  upcomingBills: UpcomingBill[];
  budgetAlerts: BudgetLimitAlert[];
  updateUserProfile: (data: { fullName: string; goalTarget?: number; goalName?: string }) => Promise<void>;
  updateCard: (cardId: string, patch: { name?: string; color?: string }) => void;
  setPlanningConfig: (patch: { initialBalance?: number; operationalFloor?: number }) => void;
  upsertPlanningItem: (item: PlanningItem) => void;
  deletePlanningItem: (id: string) => void;
  resetPlanningToDefault: () => void;
  updateTransaction: (
    id: string,
    patch: Partial<Pick<PersistedTransaction, 'is_considered' | 'custom_description' | 'notes' | 'category_id' | 'status'>>
  ) => void;
  toggleTransactionConsidered: (id: string) => void;
  syncPluggyItem: (itemId: string, fallbackConnectorName?: string) => Promise<void>;
  syncAllPluggyItems: () => Promise<void>;
  removePluggyItem: (itemId: string) => void;
  addAccount: (data: {
    name: string;
    type: AccountType;
    initial_balance: number;
    color: string;
    include_in_net_worth: boolean;
  }) => void;
  addTransaction: (data: any) => void;
  payInvoice: (data: {
    invoice_id: string;
    payment_account_id: string;
    amount: number;
    payment_date?: string;
  }) => void;
  markBillPaid: (transactionId: string) => void;
  addBalanceAdjustment: (data: {
    account_id: string;
    type: 'outflow' | 'inflow';
    amount: number;
    description: string;
  }) => void;
  removeBalanceAdjustment: (id: string) => void;
  reconcileBalanceAdjustment: (id: string) => void;
  clearAllData: () => void;
}

const FinanceContext = React.createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<PersistedState>(EMPTY_STATE);
  const [categories, setCategories] = React.useState<Category[]>(SYSTEM_CATEGORIES);
  const [userProfile, setUserProfile] = React.useState<UserProfile | null>(null);
  const [selectedMonth, setSelectedMonth] = React.useState<string>('2026-12');
  const [isHydrated, setIsHydrated] = React.useState(false);
  const [isSyncing, setIsSyncing] = React.useState(false);
  const [syncError, setSyncError] = React.useState<string | null>(null);
  const [syncMessage, setSyncMessage] = React.useState<string | null>(null);
  const isCloudHydratedRef = React.useRef(false);
  const lastCloudJsonRef = React.useRef<string>('');

  // Hydrate from localStorage on mount, then merge pluggy_connections from Supabase if authenticated
  React.useEffect(() => {
    setSelectedMonth(getCurrentMonthISO());
    let localItems: SavedPluggyItem[] = [];
    let localAccountsCount = 0;

    try {
      const raw = localStorage.getItem(STORAGE_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        localItems = parsed.pluggyItems || [];
        localAccountsCount = parsed.accounts?.length || 0;
        setState({
          accounts: parsed.accounts || [],
          cards: parsed.cards || [],
          invoices: parsed.invoices || [],
          transactions: parsed.transactions || [],
          pluggyItems: localItems,
          goalTarget: parsed.goalTarget || 0,
          goalName: parsed.goalName || 'Objetivo Principal',
          planningItems:
            Array.isArray(parsed.planningItems) && parsed.planningItems.length > 0
              ? parsed.planningItems
              : DEFAULT_JOAO_PEDRO_PLANNING_ITEMS,
          planningInitialBalance: parsed.planningInitialBalance ?? 1620,
          planningOperationalFloor: parsed.planningOperationalFloor ?? 1000,
        });
      } else {
        const legacyRaw = localStorage.getItem(LEGACY_PLUGGY_ITEMS_KEY);
        if (legacyRaw) {
          const legacyItems = JSON.parse(legacyRaw) as SavedPluggyItem[];
          if (Array.isArray(legacyItems) && legacyItems.length > 0) {
            localItems = legacyItems;
            setState((prev) => ({ ...prev, pluggyItems: legacyItems }));
          }
        }
      }
    } catch {
      // Ignore corrupted localStorage
    } finally {
      setIsHydrated(true);
    }

    (async () => {
      try {
        const supabase = createBrowserClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;

        // Load real profile from Supabase
        const { data: profileRow } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', user.id)
          .maybeSingle();

        const fallbackName =
          profileRow?.full_name ||
          (user.user_metadata?.full_name as string | undefined) ||
          (user.email ? user.email.split('@')[0] : 'Usuário');

        setUserProfile({
          id: user.id,
          email: user.email || '',
          fullName: fallbackName,
        });

        // Load real categories from Supabase
        const { data: remoteCats } = await supabase
          .from('categories')
          .select('id, name, type, icon, color')
          .order('name');

        if (Array.isArray(remoteCats) && remoteCats.length > 0) {
          setCategories(
            remoteCats.map((c: any) => ({
              id: c.id,
              name: c.name,
              type: c.type,
              icon: c.icon || 'tag',
              color: c.color || '#94a3b8',
            }))
          );
        }

        // Load cloud-synced finance state from Supabase (single source of truth across PC, Vercel & mobile)
        const { data: cloudRow } = await supabase
          .from('user_finance_state')
          .select('state, updated_at')
          .eq('user_id', user.id)
          .maybeSingle();

        const remote = (cloudRow?.state || null) as Partial<PersistedState> | null;
        const remoteHasData = Boolean(
          remote &&
            ((remote.accounts && remote.accounts.length > 0) ||
              (remote.cards && remote.cards.length > 0) ||
              (remote.transactions && remote.transactions.length > 0) ||
              (remote.pluggyItems && remote.pluggyItems.length > 0) ||
              (remote.goalTarget && remote.goalTarget > 0))
        );

        let hydratedAccountsCount = localAccountsCount;

        if (remoteHasData && remote) {
          const normalizedRemote: PersistedState = {
            accounts: remote.accounts || [],
            cards: remote.cards || [],
            invoices: remote.invoices || [],
            transactions: remote.transactions || [],
            pluggyItems: remote.pluggyItems || [],
            goalTarget: remote.goalTarget || 0,
            goalName: remote.goalName || 'Objetivo Principal',
            planningItems:
              Array.isArray(remote.planningItems) && remote.planningItems.length > 0
                ? remote.planningItems
                : DEFAULT_JOAO_PEDRO_PLANNING_ITEMS,
            planningInitialBalance: remote.planningInitialBalance ?? 1620,
            planningOperationalFloor: remote.planningOperationalFloor ?? 1000,
            customCardSettings: remote.customCardSettings || {},
          };
          hydratedAccountsCount = normalizedRemote.accounts.length;
          lastCloudJsonRef.current = JSON.stringify(normalizedRemote);
          setState(normalizedRemote);
        } else {
          // If cloud is empty but this browser has local data, migrate it to Supabase automatically
          const rawLocal = localStorage.getItem(STORAGE_STATE_KEY);
          if (rawLocal) {
            const parsedLocal = JSON.parse(rawLocal) as Partial<PersistedState>;
            const localHasData =
              (parsedLocal.accounts?.length || 0) > 0 ||
              (parsedLocal.cards?.length || 0) > 0 ||
              (parsedLocal.transactions?.length || 0) > 0 ||
              (parsedLocal.pluggyItems?.length || 0) > 0;
            if (localHasData) {
              const normalizedLocal: PersistedState = {
                accounts: parsedLocal.accounts || [],
                cards: parsedLocal.cards || [],
                invoices: parsedLocal.invoices || [],
                transactions: parsedLocal.transactions || [],
                pluggyItems: parsedLocal.pluggyItems || [],
                goalTarget: parsedLocal.goalTarget || 0,
                goalName: parsedLocal.goalName || 'Objetivo Principal',
              };
              lastCloudJsonRef.current = JSON.stringify(normalizedLocal);
              await supabase.from('user_finance_state').upsert(
                {
                  user_id: user.id,
                  state: normalizedLocal,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'user_id' }
              );
              if (normalizedLocal.pluggyItems.length > 0) {
                await supabase.from('pluggy_connections').upsert(
                  normalizedLocal.pluggyItems.map((item) => ({
                    user_id: user.id,
                    item_id: item.itemId,
                    connector_id: 0,
                    connector_name: item.connectorName || 'Banco Conectado',
                    status: 'ACTIVE',
                    last_synced_at: item.lastSyncAt || new Date().toISOString(),
                  })),
                  { onConflict: 'user_id,item_id' }
                );
              }
            }
          }
        }

        const { data: remoteConns } = await supabase
          .from('pluggy_connections')
          .select('item_id, connector_name, last_synced_at')
          .eq('user_id', user.id);

        if (Array.isArray(remoteConns) && remoteConns.length > 0) {
          const remoteMapped: SavedPluggyItem[] = remoteConns.map((c: any) => ({
            itemId: c.item_id,
            connectorName: c.connector_name || 'Banco Conectado',
            lastSyncAt: c.last_synced_at || new Date().toISOString(),
            accountsCount: hydratedAccountsCount,
            isMock: false,
          }));

          setState((prev) => {
            const byId = new Map<string, SavedPluggyItem>();
            for (const item of prev.pluggyItems) byId.set(item.itemId, item);
            for (const r of remoteMapped) {
              if (!byId.has(r.itemId)) byId.set(r.itemId, r);
            }
            return { ...prev, pluggyItems: Array.from(byId.values()) };
          });
        }

        isCloudHydratedRef.current = true;
      } catch {
        isCloudHydratedRef.current = true;
      }
    })();
  }, []);

  // Persist to localStorage AND Supabase cloud state whenever state changes (after cloud hydration)
  React.useEffect(() => {
    if (!isHydrated) return;
    const serialized = JSON.stringify(state);
    try {
      localStorage.setItem(STORAGE_STATE_KEY, serialized);
      localStorage.setItem(LEGACY_PLUGGY_ITEMS_KEY, JSON.stringify(state.pluggyItems));
    } catch {
      // Ignore quota errors
    }

    if (!isCloudHydratedRef.current || !userProfile?.id) return;
    if (serialized === lastCloudJsonRef.current) return;
    lastCloudJsonRef.current = serialized;

    (async () => {
      try {
        const supabase = createBrowserClient();
        await supabase.from('user_finance_state').upsert(
          {
            user_id: userProfile.id,
            state,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
      } catch {
        // Ignore offline errors
      }
    })();
  }, [state, isHydrated, userProfile?.id]);

  // Sync due bills & open credit card invoices to Supabase `due_reminders` for push alerts
  const lastDueSyncHashRef = React.useRef<string>('');
  React.useEffect(() => {
    if (!isHydrated || !userProfile?.id) return;

    const remindersPayload: Array<{
      user_id: string;
      source_key: string;
      kind: 'bill' | 'invoice';
      title: string;
      amount: number;
      due_date: string;
      is_paid: boolean;
      url: string;
      updated_at: string;
    }> = [];

    const nowIso = new Date().toISOString();

    // 1. Pending expense transactions (bills)
    for (const tx of state.transactions) {
      if (tx.status === 'cancelled' || tx.is_considered === false) continue;
      if (tx.type !== 'expense' && tx.type !== 'credit_card_expense') continue;
      if (tx.status !== 'pending') continue;
      remindersPayload.push({
        user_id: userProfile.id,
        source_key: `tx-${tx.id}`,
        kind: 'bill',
        title: tx.custom_description || tx.description,
        amount: tx.amount,
        due_date: tx.competence_date.slice(0, 10),
        is_paid: false,
        url: `/transacoes?tx=${encodeURIComponent(tx.id)}`,
        updated_at: nowIso,
      });
    }

    // 2. Open credit card invoices
    for (const inv of state.invoices) {
      if (inv.status === 'paid') continue;
      const remaining = Math.max(inv.total_amount - inv.paid_amount, 0);
      if (remaining <= 0) continue;
      const card = state.cards.find((c) => c.id === inv.card_id);
      remindersPayload.push({
        user_id: userProfile.id,
        source_key: `inv-${inv.id}`,
        kind: 'invoice',
        title: card ? `Fatura ${card.name}` : `Fatura ${inv.reference_month}`,
        amount: remaining,
        due_date: inv.due_date.slice(0, 10),
        is_paid: false,
        url: '/cartoes',
        updated_at: nowIso,
      });
    }

    const hash = JSON.stringify(
      remindersPayload.map((r) => [r.source_key, r.amount, r.due_date, r.title])
    );
    if (hash === lastDueSyncHashRef.current) return;
    lastDueSyncHashRef.current = hash;

    (async () => {
      try {
        const supabase = createBrowserClient();
        if (remindersPayload.length > 0) {
          await supabase
            .from('due_reminders')
            .upsert(remindersPayload, { onConflict: 'user_id,source_key' });
          await fetch('/api/notifications/check-due', { method: 'POST' }).catch(() => {});
        }
      } catch {
        // Non-blocking
      }
    })();
  }, [isHydrated, userProfile?.id, state.transactions, state.invoices, state.cards]);

  const syncPluggyItem = React.useCallback(
    async (itemId: string, fallbackConnectorName?: string) => {
      setIsSyncing(true);
      setSyncError(null);
      setSyncMessage(null);

      try {
        const res = await fetch('/api/integrations/pluggy/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemId }),
        });

        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.errors?.[0] || data.error || 'Falha ao sincronizar item na Pluggy.');
        }

        const pluggyAccounts: any[] = data.accounts || [];
        const pluggyTxs: any[] = data.newTransactions || [];
        const connectorName = data.connectorName || fallbackConnectorName || 'Banco Conectado';
        const nowIso = new Date().toISOString();
        const currentMonth = getCurrentMonthISO();

        const newlyAddedAlerts: Array<{
          id: string;
          type: 'income' | 'expense' | 'credit_card_expense';
          amount: number;
          description: string;
          originName?: string;
        }> = [];
        let isSubsequentSync = false;

        setState((prev) => {
          isSubsequentSync = prev.pluggyItems.some((i) => i.itemId === itemId);
          const nextAccounts = [...prev.accounts];
          const nextCards = [...prev.cards];
          const nextInvoices = [...prev.invoices];

          for (const pAcc of pluggyAccounts) {
            if (pAcc.type === 'CREDIT') {
              const cardId = `pluggy-card-${pAcc.id}`;
              const creditLimit = Number(pAcc.creditData?.creditLimit ?? pAcc.balance ?? 0);
              const availableLimit = Number(
                pAcc.creditData?.availableCreditLimit ?? Math.max(creditLimit - Number(pAcc.balance || 0), 0)
              );
              const closingDay = parseDayFromISO(pAcc.creditData?.balanceCloseDate, 10);
              const dueDay = parseDayFromISO(pAcc.creditData?.balanceDueDate, 17);

              const custom = prev.customCardSettings?.[cardId];
              const existingCard = nextCards.find((c) => c.id === cardId);
              const defaultName = pAcc.name?.toLowerCase().includes(connectorName.toLowerCase())
                ? pAcc.name
                : `${connectorName} • ${pAcc.name || 'Cartão'}`;

              const cardObj: CreditCard = {
                id: cardId,
                name: custom?.name || existingCard?.name || defaultName,
                brand: pAcc.creditData?.brand || connectorName,
                credit_limit: creditLimit,
                available_limit: availableLimit,
                closing_day: closingDay,
                due_day: dueDay,
                color: custom?.color || existingCard?.color || '#7c3aed',
                is_active: true,
              };

              const cIdx = nextCards.findIndex((c) => c.id === cardId);
              if (cIdx >= 0) nextCards[cIdx] = cardObj;
              else nextCards.push(cardObj);

              const invoiceId = `pluggy-inv-${pAcc.id}-${currentMonth}`;
              const closingDate =
                pAcc.creditData?.balanceCloseDate?.split('T')[0] ||
                `${currentMonth}-${String(closingDay).padStart(2, '0')}`;
              const dueDate =
                pAcc.creditData?.balanceDueDate?.split('T')[0] ||
                `${currentMonth}-${String(dueDay).padStart(2, '0')}`;

              const invObj: CreditCardInvoice = {
                id: invoiceId,
                card_id: cardId,
                reference_month: currentMonth,
                closing_date: closingDate,
                due_date: dueDate,
                total_amount: Math.abs(Number(pAcc.balance || 0)),
                paid_amount: 0,
                status: 'open',
              };

              const iIdx = nextInvoices.findIndex((i) => i.id === invoiceId);
              if (iIdx >= 0) {
                nextInvoices[iIdx] = {
                  ...invObj,
                  paid_amount: nextInvoices[iIdx].paid_amount,
                  status:
                    nextInvoices[iIdx].paid_amount >= invObj.total_amount
                      ? 'paid'
                      : 'open',
                };
              } else {
                nextInvoices.push(invObj);
              }
            } else {
              const accId = `pluggy-acc-${pAcc.id}`;
              const accType: AccountType =
                pAcc.subtype === 'SAVINGS_ACCOUNT'
                  ? 'savings'
                  : pAcc.subtype === 'INVESTMENT'
                    ? 'investment'
                    : 'checking';

              const rawAccName = pAcc.name || connectorName;
              const accDisplayName = rawAccName.toLowerCase().includes(connectorName.toLowerCase())
                ? rawAccName
                : `${connectorName} • ${rawAccName}`;
              const accObj: Account = {
                id: accId,
                name: `${accDisplayName}${pAcc.number ? ` (${pAcc.number})` : ''}`,
                type: accType,
                color: '#10b981',
                initial_balance: Number(pAcc.balance || 0),
                current_balance: Number(pAcc.balance || 0),
                is_active: true,
                include_in_net_worth: true,
                updated_at: nowIso,
              };

              const aIdx = nextAccounts.findIndex((a) => a.id === accId);
              if (aIdx >= 0) nextAccounts[aIdx] = accObj;
              else nextAccounts.push(accObj);
            }
          }

          // Merge transactions deduplicating by external_id
          const seenExternal = new Set(
            prev.transactions.map((t) => t.external_id).filter(Boolean) as string[]
          );
          const mergedTransactions = [...prev.transactions];
          const newlyAddedTxs: PersistedTransaction[] = [];

          for (const rawTx of pluggyTxs) {
            if (rawTx.external_id && seenExternal.has(rawTx.external_id)) {
              continue;
            }
            const isCard = rawTx.pluggyAccountType === 'CREDIT';
            const isIncome = rawTx.type === 'income';
            const absAmount = Math.abs(Number(rawTx.amount || 0));
            const catId = mapPluggyCategory(
              rawTx.category,
              rawTx.description || '',
              rawTx.operationType,
              isIncome
            );

            const metaInstNum = Number(rawTx.creditCardMetadata?.installmentNumber);
            const metaTotalInst = Number(rawTx.creditCardMetadata?.totalInstallments);
            let installmentNumber =
              Number.isFinite(metaInstNum) && metaInstNum >= 1 ? metaInstNum : undefined;
            let totalInstallments =
              Number.isFinite(metaTotalInst) && metaTotalInst >= 2 ? metaTotalInst : undefined;

            if (!installmentNumber || !totalInstallments) {
              const match = (rawTx.description || '').match(
                /(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*\/\s*(\d{1,2})\b/i
              );
              if (match) {
                const n = parseInt(match[1], 10);
                const tot = parseInt(match[2], 10);
                if (n >= 1 && tot >= 2 && tot <= 48 && n <= tot) {
                  installmentNumber = n;
                  totalInstallments = tot;
                }
              }
            }

            const txObj: PersistedTransaction = {
              id: `pluggy-tx-${rawTx.external_id || Math.random().toString(36).slice(2)}`,
              account_id: isCard ? undefined : `pluggy-acc-${rawTx.account_id}`,
              credit_card_id: isCard ? `pluggy-card-${rawTx.account_id}` : undefined,
              category_id: catId,
              type: isCard ? 'credit_card_expense' : isIncome ? 'income' : 'expense',
              amount: absAmount,
              competence_date: rawTx.date,
              settlement_date: rawTx.date,
              status: rawTx.status === 'pending' ? 'pending' : 'completed',
              description: rawTx.description || 'Transação bancária',
              external_id: rawTx.external_id,
              operation_type: rawTx.operationType,
              installment_number: installmentNumber,
              total_installments: totalInstallments,
              created_at: nowIso,
            };

            mergedTransactions.push(txObj);
            newlyAddedTxs.push(txObj);
            if (rawTx.external_id) seenExternal.add(rawTx.external_id);

            const originName = isCard
              ? nextCards.find((c) => c.id === txObj.credit_card_id)?.name || connectorName
              : nextAccounts.find((a) => a.id === txObj.account_id)?.name || connectorName;

            newlyAddedAlerts.push({
              id: txObj.id,
              type: isCard ? 'credit_card_expense' : isIncome ? 'income' : 'expense',
              amount: txObj.amount,
              description: txObj.description,
              originName,
            });
          }

          mergedTransactions.sort((a, b) =>
            b.competence_date.localeCompare(a.competence_date)
          );

          const nextItems = prev.pluggyItems.some((i) => i.itemId === itemId)
            ? prev.pluggyItems.map((i) =>
                i.itemId === itemId
                  ? {
                      itemId,
                      connectorName,
                      lastSyncAt: nowIso,
                      accountsCount: pluggyAccounts.length,
                      isMock: Boolean(data.isMock),
                    }
                  : i
              )
            : [
                ...prev.pluggyItems,
                {
                  itemId,
                  connectorName,
                  lastSyncAt: nowIso,
                  accountsCount: pluggyAccounts.length,
                  isMock: Boolean(data.isMock),
                },
              ];

          const { adjustments: nextAdjustments } = reconcileAdjustmentsOnSync({
            adjustments: prev.balanceAdjustments ?? [],
            updatedAccounts: nextAccounts,
            newlyAddedTxs,
            nowIso,
          });

          return {
            ...prev,
            accounts: nextAccounts,
            cards: nextCards,
            invoices: nextInvoices,
            transactions: mergedTransactions,
            pluggyItems: nextItems,
            balanceAdjustments: nextAdjustments,
          };
        });

        setSyncMessage(
          `Sincronizado (${connectorName}): ${pluggyAccounts.length} conta(s) e ${pluggyTxs.length} transação(ões) reais carregadas.`
        );

        if (isSubsequentSync && newlyAddedAlerts.length > 0) {
          void fetch('/api/notifications/transaction', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ transactions: newlyAddedAlerts.slice(0, 5) }),
          }).catch(() => {});
        }

        // Persist connection itemId to Supabase so any device (PC/mobile) loads it automatically
        try {
          const supabase = createBrowserClient();
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (user) {
            await supabase.from('pluggy_connections').upsert(
              {
                user_id: user.id,
                item_id: itemId,
                connector_id: 0,
                connector_name: connectorName,
                status: 'ACTIVE',
                last_synced_at: nowIso,
              },
              { onConflict: 'user_id,item_id' }
            );
          }
        } catch {
          // Non-blocking if unauthenticated
        }
      } catch (err: any) {
        setSyncError(err.message || 'Erro ao sincronizar conexão Pluggy.');
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  const syncAllPluggyItems = React.useCallback(async () => {
    for (const item of state.pluggyItems) {
      await syncPluggyItem(item.itemId, item.connectorName);
    }
  }, [state.pluggyItems, syncPluggyItem]);

  // Auto-sync Pluggy items automatically on startup and when returning to the app if stale (>15 min)
  const autoSyncedRef = React.useRef(false);
  React.useEffect(() => {
    if (!isHydrated || state.pluggyItems.length === 0) return;
    const STALE_MS = 15 * 60 * 1000;
    const now = Date.now();
    const needsSync =
      state.accounts.length === 0 ||
      state.pluggyItems.some((item) => {
        const ts = Date.parse(item.lastSyncAt || '');
        return !Number.isFinite(ts) || now - ts > STALE_MS;
      });

    if (needsSync && !autoSyncedRef.current && !isSyncing) {
      autoSyncedRef.current = true;
      void syncAllPluggyItems().finally(() => {
        autoSyncedRef.current = false;
      });
    }
  }, [isHydrated, state.pluggyItems, state.accounts.length, isSyncing, syncAllPluggyItems]);

  const removePluggyItem = React.useCallback((itemId: string) => {
    setState((prev) => ({
      ...prev,
      pluggyItems: prev.pluggyItems.filter((i) => i.itemId !== itemId),
    }));
    (async () => {
      try {
        const supabase = createBrowserClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          await supabase
            .from('pluggy_connections')
            .delete()
            .eq('user_id', user.id)
            .eq('item_id', itemId);
        }
      } catch {
        // Ignore
      }
    })();
  }, []);

  const addAccount = React.useCallback(
    (data: {
      name: string;
      type: AccountType;
      initial_balance: number;
      color: string;
      include_in_net_worth: boolean;
    }) => {
      const newAcc: Account = {
        id: `acc-${Date.now()}`,
        name: data.name,
        type: data.type,
        color: data.color,
        initial_balance: data.initial_balance,
        current_balance: data.initial_balance,
        is_active: true,
        include_in_net_worth: data.include_in_net_worth,
      };
      setState((prev) => ({ ...prev, accounts: [...prev.accounts, newAcc] }));
    },
    []
  );

  const addTransaction = React.useCallback((data: any) => {
    let createdAlert: {
      id: string;
      type: 'income' | 'expense' | 'credit_card_expense';
      amount: number;
      description: string;
      originName?: string;
    } | null = null;

    setState((prev) => {
      const amount = Math.abs(Number(data.amount || 0));
      const nowIso = new Date().toISOString();

      if (data.type === 'transfer') {
        const fee = Number(data.fee || 0);
        const date = data.competence_date || new Date().toISOString().split('T')[0];
        const nextAccounts = prev.accounts.map((acc) => {
          if (acc.id === data.source_account_id) {
            return { ...acc, current_balance: acc.current_balance - amount - fee };
          }
          if (acc.id === data.destination_account_id) {
            return { ...acc, current_balance: acc.current_balance + amount };
          }
          return acc;
        });

        const txOut: PersistedTransaction = {
          id: `tx-tout-${Date.now()}`,
          account_id: data.source_account_id,
          type: 'transfer_out',
          amount,
          competence_date: date,
          settlement_date: date,
          status: 'completed',
          description: data.description || 'Transferência entre contas',
          created_at: nowIso,
        };
        const txIn: PersistedTransaction = {
          id: `tx-tin-${Date.now() + 1}`,
          account_id: data.destination_account_id,
          type: 'transfer_in',
          amount,
          competence_date: date,
          settlement_date: date,
          status: 'completed',
          description: data.description || 'Transferência entre contas',
          created_at: nowIso,
        };

        return {
          ...prev,
          accounts: nextAccounts,
          transactions: [txOut, txIn, ...prev.transactions],
        };
      }

      const isCard = data.type === 'expense' && Boolean(data.credit_card_id);
      const txStatus = data.status === 'pending' ? 'pending' : 'completed';
      const newTx: PersistedTransaction = {
        id: `tx-${Date.now()}`,
        account_id: isCard ? undefined : data.account_id,
        credit_card_id: isCard ? data.credit_card_id : undefined,
        category_id: data.category_id,
        type: isCard ? 'credit_card_expense' : data.type,
        amount,
        competence_date: data.competence_date || new Date().toISOString().split('T')[0],
        status: txStatus,
        description: data.description || 'Lançamento',
        notes: data.notes,
        created_at: nowIso,
      };

      const nextAccounts =
        !isCard && txStatus === 'completed'
          ? prev.accounts.map((acc) => {
              if (acc.id !== data.account_id) return acc;
              const delta = data.type === 'income' ? amount : -amount;
              return { ...acc, current_balance: acc.current_balance + delta };
            })
          : prev.accounts;

      const originName = isCard
        ? prev.cards.find((c) => c.id === data.credit_card_id)?.name
        : prev.accounts.find((a) => a.id === data.account_id)?.name;

      createdAlert = {
        id: newTx.id,
        type: isCard ? 'credit_card_expense' : data.type === 'income' ? 'income' : 'expense',
        amount,
        description: newTx.description,
        originName,
      };

      return {
        ...prev,
        accounts: nextAccounts,
        transactions: [newTx, ...prev.transactions],
      };
    });

    if (createdAlert) {
      void fetch('/api/notifications/transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transaction: createdAlert }),
      }).catch(() => {});
    }
  }, []);

  const payInvoice = React.useCallback(
    (data: {
      invoice_id: string;
      payment_account_id: string;
      amount: number;
      payment_date?: string;
    }) => {
      setState((prev) => {
        const payDate = data.payment_date || new Date().toISOString().split('T')[0];
        const nextInvoices = prev.invoices.map((inv) => {
          if (inv.id !== data.invoice_id) return inv;
          const newPaid = inv.paid_amount + data.amount;
          return {
            ...inv,
            paid_amount: newPaid,
            status: newPaid >= inv.total_amount ? ('paid' as const) : ('open' as const),
          };
        });
        const nextAccounts = prev.accounts.map((acc) =>
          acc.id === data.payment_account_id
            ? { ...acc, current_balance: acc.current_balance - data.amount }
            : acc
        );
        const paymentTx: PersistedTransaction = {
          id: `tx-payinv-${Date.now()}`,
          account_id: data.payment_account_id,
          invoice_id: data.invoice_id,
          type: 'invoice_payment',
          amount: data.amount,
          competence_date: payDate,
          settlement_date: payDate,
          status: 'completed',
          description: 'Pagamento de fatura de cartão',
        };
        return {
          ...prev,
          invoices: nextInvoices,
          accounts: nextAccounts,
          transactions: [paymentTx, ...prev.transactions],
        };
      });
    },
    []
  );

  const markBillPaid = React.useCallback((transactionId: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        t.id === transactionId ? { ...t, status: 'completed' } : t
      ),
    }));
  }, []);

  const updateTransaction = React.useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          PersistedTransaction,
          'is_considered' | 'custom_description' | 'notes' | 'category_id' | 'status'
        >
      >
    ) => {
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) =>
          t.id === id ? { ...t, ...patch } : t
        ),
      }));
    },
    []
  );

  const toggleTransactionConsidered = React.useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        t.id === id ? { ...t, is_considered: t.is_considered === false ? true : false } : t
      ),
    }));
  }, []);

  const updateUserProfile = React.useCallback(
    async (data: { fullName: string; goalTarget?: number; goalName?: string }) => {
      const trimmedName = data.fullName.trim();
      setState((prev) => ({
        ...prev,
        goalTarget: data.goalTarget !== undefined ? Math.max(0, Number(data.goalTarget) || 0) : prev.goalTarget,
        goalName: data.goalName !== undefined ? data.goalName.trim() || prev.goalName : prev.goalName,
      }));

      setUserProfile((prev) =>
        prev ? { ...prev, fullName: trimmedName || prev.fullName } : prev
      );

      try {
        const supabase = createBrowserClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          await supabase.from('profiles').upsert(
            {
              id: user.id,
              full_name: trimmedName,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' }
          );
        }
      } catch {
        // Ignore if offline
      }
    },
    []
  );

  const updateCard = React.useCallback(
    (cardId: string, patch: { name?: string; color?: string }) => {
      setState((prev) => {
        const nextCustom = {
          ...(prev.customCardSettings || {}),
          [cardId]: {
            ...(prev.customCardSettings?.[cardId] || {}),
            ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
            ...(patch.color !== undefined ? { color: patch.color } : {}),
          },
        };
        const nextCards = prev.cards.map((c) =>
          c.id === cardId
            ? {
                ...c,
                ...(patch.name !== undefined && patch.name.trim()
                  ? { name: patch.name.trim() }
                  : {}),
                ...(patch.color !== undefined ? { color: patch.color } : {}),
              }
            : c
        );
        return {
          ...prev,
          cards: nextCards,
          customCardSettings: nextCustom,
        };
      });
    },
    []
  );

  const setPlanningConfig = React.useCallback(
    (patch: { initialBalance?: number; operationalFloor?: number }) => {
      setState((prev) => ({
        ...prev,
        planningInitialBalance:
          patch.initialBalance !== undefined
            ? patch.initialBalance
            : prev.planningInitialBalance ?? 1620,
        planningOperationalFloor:
          patch.operationalFloor !== undefined
            ? Math.max(0, patch.operationalFloor)
            : prev.planningOperationalFloor ?? 1000,
      }));
    },
    []
  );

  const upsertPlanningItem = React.useCallback((item: PlanningItem) => {
    setState((prev) => {
      const current = prev.planningItems ?? DEFAULT_JOAO_PEDRO_PLANNING_ITEMS;
      const exists = current.some((i) => i.id === item.id);
      const next = exists
        ? current.map((i) => (i.id === item.id ? item : i))
        : [...current, item];
      return { ...prev, planningItems: next };
    });
  }, []);

  const deletePlanningItem = React.useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      planningItems: (prev.planningItems ?? DEFAULT_JOAO_PEDRO_PLANNING_ITEMS).filter(
        (i) => i.id !== id
      ),
    }));
  }, []);

  const resetPlanningToDefault = React.useCallback(() => {
    setState((prev) => ({
      ...prev,
      planningItems: DEFAULT_JOAO_PEDRO_PLANNING_ITEMS,
    }));
  }, []);

  const clearAllData = React.useCallback(() => {
    setState(EMPTY_STATE);
    localStorage.removeItem(STORAGE_STATE_KEY);
    localStorage.removeItem(LEGACY_PLUGGY_ITEMS_KEY);
  }, []);

  const addBalanceAdjustment = React.useCallback(
    (data: {
      account_id: string;
      type: 'outflow' | 'inflow';
      amount: number;
      description: string;
    }) => {
      const amount = Math.round(Math.abs(Number(data.amount) || 0) * 100) / 100;
      if (amount <= 0) return;

      setState((prev) => {
        const acc = prev.accounts.find((a) => a.id === data.account_id);
        if (!acc) return prev;

        const newAdj: PendingBalanceAdjustment = {
          id: `adj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          account_id: acc.id,
          account_name: acc.name,
          type: data.type,
          amount,
          description: data.description.trim() || (data.type === 'outflow' ? 'Saída já realizada' : 'Entrada já recebida'),
          base_pluggy_balance: Number(acc.current_balance || 0),
          created_at: new Date().toISOString(),
          status: 'active',
        };

        return {
          ...prev,
          balanceAdjustments: [newAdj, ...(prev.balanceAdjustments ?? [])],
        };
      });
    },
    []
  );

  const removeBalanceAdjustment = React.useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      balanceAdjustments: (prev.balanceAdjustments ?? []).filter((a) => a.id !== id),
    }));
  }, []);

  const reconcileBalanceAdjustment = React.useCallback((id: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      balanceAdjustments: (prev.balanceAdjustments ?? []).map((a) =>
        a.id === id
          ? {
              ...a,
              status: 'reconciled' as const,
              reconciled_at: nowIso,
              reconciled_reason: 'Conciliado manualmente',
            }
          : a
      ),
    }));
  }, []);

  const getEffectiveBalance = React.useCallback(
    (accountId: string) => {
      const acc = state.accounts.find((a) => a.id === accountId);
      if (!acc) return 0;
      return getEffectiveAccountBalance(acc, state.balanceAdjustments ?? []);
    },
    [state.accounts, state.balanceAdjustments]
  );

  // Derived Real Analytics
  const derived = React.useMemo(() => {
    const adjustments = state.balanceAdjustments ?? [];
    const activeAccounts = state.accounts.filter((a) => a.is_active);
    const effectiveBalanceOf = (a: Account) => getEffectiveAccountBalance(a, adjustments);

    const totalAvailableBalance = activeAccounts
      .filter((a) => a.type === 'checking' || a.type === 'cash')
      .reduce((sum, a) => sum + effectiveBalanceOf(a), 0);

    const totalInvestments = activeAccounts
      .filter((a) => a.type === 'savings' || a.type === 'investment')
      .reduce((sum, a) => sum + effectiveBalanceOf(a), 0);

    const openInvoicesTotal = state.invoices
      .filter((inv) => inv.status !== 'paid')
      .reduce((sum, inv) => sum + Math.max(inv.total_amount - inv.paid_amount, 0), 0);

    const totalAssets = activeAccounts
      .filter((a) => a.include_in_net_worth && effectiveBalanceOf(a) > 0)
      .reduce((sum, a) => sum + effectiveBalanceOf(a), 0);

    const overdraftDebt = activeAccounts
      .filter((a) => effectiveBalanceOf(a) < 0)
      .reduce((sum, a) => sum + Math.abs(effectiveBalanceOf(a)), 0);

    const totalDebts = openInvoicesTotal + overdraftDebt;
    const netWorth = totalAssets - totalDebts;

    const consideredTxs = state.transactions.filter(
      (t) => t.status !== 'cancelled' && t.is_considered !== false
    );

    const monthTxs = consideredTxs.filter((t) =>
      t.competence_date.startsWith(selectedMonth)
    );

    const monthlyIncome = monthTxs
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);

    const monthlyExpense = monthTxs
      .filter((t) => t.type === 'expense' || t.type === 'credit_card_expense')
      .reduce((sum, t) => sum + t.amount, 0);

    const monthlyResult = monthlyIncome - monthlyExpense;
    const savingsRate = monthlyIncome > 0 ? (monthlyResult / monthlyIncome) * 100 : 0;

    // Last 12 months series ending at selectedMonth
    const [selYear, selMonthNum] = selectedMonth.split('-').map(Number);
    const monthLabels = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const last12Months: Array<{ key: string; label: string }> = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(selYear, selMonthNum - 1 - i, 1);
      const y = d.getFullYear();
      const m = d.getMonth() + 1;
      last12Months.push({
        key: `${y}-${String(m).padStart(2, '0')}`,
        label: `${monthLabels[m - 1]}`,
      });
    }

    const yearlySeries: MonthlyComparisonPoint[] = last12Months.map(({ key, label }) => {
      const txs = consideredTxs.filter((t) => t.competence_date.startsWith(key));
      const receitas = txs
        .filter((t) => t.type === 'income')
        .reduce((s, t) => s + t.amount, 0);
      const despesas = txs
        .filter((t) => t.type === 'expense' || t.type === 'credit_card_expense')
        .reduce((s, t) => s + t.amount, 0);
      return { month: label, receitas, despesas };
    });

    const monthlyComparisonSeries: MonthlyComparisonPoint[] = yearlySeries.slice(-6);

    const cashFlowSeries: CashFlowPoint[] = monthlyComparisonSeries.map((pt) => ({
      date: pt.month,
      income: pt.receitas,
      expense: pt.despesas,
      balance: pt.receitas - pt.despesas,
    }));

    // Category Breakdown for selectedMonth
    const catTotals = new Map<string, number>();
    for (const t of monthTxs) {
      if (t.type !== 'expense' && t.type !== 'credit_card_expense') continue;
      const cid = t.category_id || 'cat-outros';
      catTotals.set(cid, (catTotals.get(cid) || 0) + t.amount);
    }

    const categoryBreakdown: CategoryBreakdown[] = Array.from(catTotals.entries())
      .map(([cid, amount]) => {
        const cat =
          categories.find((c) => c.id === cid) ||
          SYSTEM_CATEGORIES.find((c) => c.id === cid) ||
          SYSTEM_CATEGORIES[SYSTEM_CATEGORIES.length - 1];
        return {
          category_id: cid,
          category_name: cat.name,
          color: cat.color || '#94a3b8',
          amount,
          percentage: monthlyExpense > 0 ? Math.round((amount / monthlyExpense) * 1000) / 10 : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount);

    const todayMs = new Date().setHours(0, 0, 0, 0);
    const upcomingBills: UpcomingBill[] = consideredTxs
      .filter(
        (t) =>
          t.status === 'pending' &&
          (t.type === 'expense' || t.type === 'credit_card_expense')
      )
      .slice(0, 10)
      .map((t) => {
        const dueMs = new Date(`${t.competence_date}T00:00:00`).getTime();
        const daysUntil = Math.round((dueMs - todayMs) / (1000 * 60 * 60 * 24));
        const accName =
          state.accounts.find((a) => a.id === t.account_id)?.name ||
          state.cards.find((c) => c.id === t.credit_card_id)?.name ||
          'Conta';
        return {
          id: t.id,
          description: t.description,
          amount: t.amount,
          due_date: t.competence_date,
          days_until_due: Number.isFinite(daysUntil) ? daysUntil : 0,
          is_paid: false,
          type: t.type === 'credit_card_expense' ? 'invoice' : 'expense',
          account_or_card_name: accName,
        };
      });

    const upcomingDueTotal = upcomingBills.reduce((s, b) => s + b.amount, 0);

    const metrics: DashboardMetrics = {
      totalAvailableBalance,
      monthlyIncome,
      monthlyExpense,
      monthlyResult,
      netWorth,
      totalDebts,
      totalInvestments,
      openInvoicesTotal,
      upcomingDueCount: upcomingBills.length,
      upcomingDueTotal,
      savingsGoalProgress:
        state.goalTarget > 0 ? Math.min((totalInvestments / state.goalTarget) * 100, 100) : 0,
      budgetLimitAlerts: [],
      incomeChangePercentage: 0,
      expenseChangePercentage: 0,
      savingsGoalCurrent: totalInvestments,
      savingsGoalTarget: state.goalTarget,
    };

    return {
      metrics,
      savingsRate,
      cashFlowSeries,
      monthlyComparisonSeries,
      yearlySeries,
      categoryBreakdown,
      upcomingBills,
      budgetAlerts: [] as BudgetLimitAlert[],
    };
  }, [state, selectedMonth, categories]);

  const value: FinanceContextValue = {
    userProfile,
    accounts: state.accounts,
    categories,
    cards: state.cards,
    invoices: state.invoices,
    transactions: state.transactions,
    pluggyItems: state.pluggyItems,
    planningItems: state.planningItems ?? DEFAULT_JOAO_PEDRO_PLANNING_ITEMS,
    planningInitialBalance: state.planningInitialBalance ?? 1620,
    planningOperationalFloor: state.planningOperationalFloor ?? 1000,
    balanceAdjustments: state.balanceAdjustments ?? [],
    getEffectiveBalance,
    goalTarget: state.goalTarget,
    goalName: state.goalName,
    selectedMonth,
    setSelectedMonth,
    isHydrated,
    isSyncing,
    syncError,
    syncMessage,
    ...derived,
    updateUserProfile,
    updateCard,
    setPlanningConfig,
    upsertPlanningItem,
    deletePlanningItem,
    resetPlanningToDefault,
    updateTransaction,
    toggleTransactionConsidered,
    syncPluggyItem,
    syncAllPluggyItems,
    removePluggyItem,
    addAccount,
    addTransaction,
    payInvoice,
    markBillPaid,
    addBalanceAdjustment,
    removeBalanceAdjustment,
    reconcileBalanceAdjustment,
    clearAllData,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance(): FinanceContextValue {
  const ctx = React.useContext(FinanceContext);
  if (!ctx) {
    throw new Error('useFinance must be used within a FinanceProvider');
  }
  return ctx;
}
