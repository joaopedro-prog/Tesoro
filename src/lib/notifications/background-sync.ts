import type { SupabaseClient } from '@supabase/supabase-js';
import { PluggySyncEngine } from '@/lib/pluggy/sync';
import {
  buildTransactionPushPayload,
  getTodayISOInTimezone,
  sendPushToSubscriptions,
  type PushSubscriptionRecord,
} from '@/lib/notifications/push';

function parseDayFromISO(isoDate: string | undefined, fallback: number): number {
  if (!isoDate) return fallback;
  const part = isoDate.split('T')[0]?.split('-')[2];
  const day = Number(part);
  return Number.isFinite(day) && day >= 1 && day <= 31 ? day : fallback;
}

function getCurrentMonthISO(timezone = 'America/Sao_Paulo'): string {
  return getTodayISOInTimezone(timezone).slice(0, 7);
}

export async function syncPluggyItemInCloudForUser(
  supabase: SupabaseClient,
  userId: string,
  itemId: string,
  fallbackConnectorName?: string
): Promise<{ newCount: number; pushed: number }> {
  const syncEngine = new PluggySyncEngine();
  const result = await syncEngine.syncItem({ itemId });

  if (result.status === 'ERROR') {
    return { newCount: 0, pushed: 0 };
  }

  const nowIso = new Date().toISOString();
  const todayISO = getTodayISOInTimezone('America/Sao_Paulo');
  const currentMonth = getCurrentMonthISO('America/Sao_Paulo');
  const connectorName = result.connectorName || fallbackConnectorName || 'Banco Conectado';

  const [{ data: cloudRow }, { data: prefs }, { data: subs }] = await Promise.all([
    supabase
      .from('user_finance_state')
      .select('state')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('push_subscriptions')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true),
  ]);

  const state: any = cloudRow?.state || {
    accounts: [],
    cards: [],
    invoices: [],
    transactions: [],
    pluggyItems: [],
    goalTarget: 0,
    goalName: 'Objetivo Principal',
    customCardSettings: {},
  };

  const accounts: any[] = [...(state.accounts || [])];
  const cards: any[] = [...(state.cards || [])];
  const invoices: any[] = [...(state.invoices || [])];
  const transactions: any[] = [...(state.transactions || [])];
  const customCardSettings: Record<string, { name?: string; color?: string }> =
    state.customCardSettings || {};
  const pluggyItems: any[] = [...(state.pluggyItems || [])];

  const isSubsequentSync =
    pluggyItems.some((i) => i.itemId === itemId) && transactions.length > 0;

  for (const rawAcc of result.accounts || []) {
    const pAcc = rawAcc as any;
    if (pAcc.type === 'CREDIT') {
      const cardId = `pluggy-card-${pAcc.id}`;
      const creditLimit = Number(pAcc.creditData?.creditLimit ?? pAcc.balance ?? 0);
      const availableLimit = Number(
        pAcc.creditData?.availableCreditLimit ??
          Math.max(creditLimit - Number(pAcc.balance || 0), 0)
      );
      const closingDay = parseDayFromISO(pAcc.creditData?.balanceCloseDate, 10);
      const dueDay = parseDayFromISO(pAcc.creditData?.balanceDueDate, 17);
      const custom = customCardSettings[cardId];
      const existingCard = cards.find((c) => c.id === cardId);
      const defaultName = pAcc.name?.toLowerCase().includes(connectorName.toLowerCase())
        ? pAcc.name
        : `${connectorName} • ${pAcc.name || 'Cartão'}`;

      const cardObj = {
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

      const cIdx = cards.findIndex((c) => c.id === cardId);
      if (cIdx >= 0) cards[cIdx] = cardObj;
      else cards.push(cardObj);

      const invoiceId = `pluggy-inv-${pAcc.id}-${currentMonth}`;
      const invObj = {
        id: invoiceId,
        card_id: cardId,
        reference_month: currentMonth,
        closing_date:
          pAcc.creditData?.balanceCloseDate?.split('T')[0] ||
          `${currentMonth}-${String(closingDay).padStart(2, '0')}`,
        due_date:
          pAcc.creditData?.balanceDueDate?.split('T')[0] ||
          `${currentMonth}-${String(dueDay).padStart(2, '0')}`,
        total_amount: Math.abs(Number(pAcc.balance || 0)),
        paid_amount: 0,
        status: 'open',
      };
      const iIdx = invoices.findIndex((i) => i.id === invoiceId);
      if (iIdx >= 0) invoices[iIdx] = { ...invObj, paid_amount: invoices[iIdx].paid_amount };
      else invoices.push(invObj);
    } else {
      const accId = `pluggy-acc-${pAcc.id}`;
      const rawAccName = pAcc.name || connectorName;
      const accDisplayName = rawAccName.toLowerCase().includes(connectorName.toLowerCase())
        ? rawAccName
        : `${connectorName} • ${rawAccName}`;
      const accObj = {
        id: accId,
        name: `${accDisplayName}${pAcc.number ? ` (${pAcc.number})` : ''}`,
        type:
          pAcc.subtype === 'SAVINGS_ACCOUNT'
            ? 'savings'
            : pAcc.subtype === 'INVESTMENT'
              ? 'investment'
              : 'checking',
        color: '#10b981',
        initial_balance: Number(pAcc.balance || 0),
        current_balance: Number(pAcc.balance || 0),
        is_active: true,
        include_in_net_worth: true,
        updated_at: nowIso,
      };
      const aIdx = accounts.findIndex((a) => a.id === accId);
      if (aIdx >= 0) accounts[aIdx] = accObj;
      else accounts.push(accObj);
    }
  }

  const seenExternal = new Set(
    transactions.map((t) => t.external_id).filter(Boolean) as string[]
  );
  const newAlerts: Array<{
    id: string;
    type: 'income' | 'expense' | 'credit_card_expense';
    amount: number;
    description: string;
    originName?: string;
  }> = [];

  for (const rawTx of result.newTransactions || []) {
    if (rawTx.external_id && seenExternal.has(rawTx.external_id)) continue;

    const isCard = (rawTx as any).pluggyAccountType === 'CREDIT';
    const isIncome = rawTx.type === 'income';
    const txId = `pluggy-tx-${rawTx.external_id || Math.random().toString(36).slice(2)}`;
    const txType = isCard ? 'credit_card_expense' : isIncome ? 'income' : 'expense';

    const txObj = {
      id: txId,
      account_id: isCard ? undefined : `pluggy-acc-${rawTx.account_id}`,
      credit_card_id: isCard ? `pluggy-card-${rawTx.account_id}` : undefined,
      category_id: 'cat-outros',
      type: txType,
      amount: Math.abs(Number(rawTx.amount || 0)),
      competence_date: rawTx.date,
      settlement_date: rawTx.date,
      status: rawTx.status === 'pending' ? 'pending' : 'completed',
      description: rawTx.description || 'Transação bancária',
      external_id: rawTx.external_id,
      operation_type: (rawTx as any).operationType,
      installment_number: (rawTx as any).creditCardMetadata?.installmentNumber,
      total_installments: (rawTx as any).creditCardMetadata?.totalInstallments,
      created_at: nowIso,
    };

    transactions.push(txObj);
    if (rawTx.external_id) seenExternal.add(rawTx.external_id);

    const originName = isCard
      ? cards.find((c) => c.id === txObj.credit_card_id)?.name || connectorName
      : accounts.find((a) => a.id === txObj.account_id)?.name || connectorName;

    newAlerts.push({
      id: txId,
      type: txType,
      amount: txObj.amount,
      description: txObj.description,
      originName,
    });
  }

  transactions.sort((a, b) => (b.competence_date || '').localeCompare(a.competence_date || ''));

  const nextItems = pluggyItems.some((i) => i.itemId === itemId)
    ? pluggyItems.map((i) =>
        i.itemId === itemId
          ? {
              ...i,
              connectorName,
              lastSyncAt: nowIso,
              accountsCount: (result.accounts || []).length,
              isMock: false,
            }
          : i
      )
    : [
        ...pluggyItems,
        {
          itemId,
          connectorName,
          lastSyncAt: nowIso,
          accountsCount: (result.accounts || []).length,
          isMock: false,
        },
      ];

  const nextState = {
    ...state,
    accounts,
    cards,
    invoices,
    transactions,
    pluggyItems: nextItems,
  };

  await Promise.all([
    supabase.from('user_finance_state').upsert(
      {
        user_id: userId,
        state: nextState,
        updated_at: nowIso,
      },
      { onConflict: 'user_id' }
    ),
    supabase.from('pluggy_connections').upsert(
      {
        user_id: userId,
        item_id: itemId,
        connector_id: 0,
        connector_name: connectorName,
        status: 'ACTIVE',
        last_synced_at: nowIso,
      },
      { onConflict: 'user_id,item_id' }
    ),
  ]);

  let pushed = 0;
  const pushEnabled = prefs ? prefs.push_enabled !== false : true;
  const notifyNewTx = prefs ? prefs.notify_new_transactions !== false : true;

  if (isSubsequentSync && newAlerts.length > 0 && pushEnabled && notifyNewTx && subs && subs.length > 0) {
    for (const alert of newAlerts.slice(0, 5)) {
      const reminderKey = `tx-alert-${alert.id}`;
      const { data: existingLog } = await supabase
        .from('notification_logs')
        .select('id')
        .eq('user_id', userId)
        .eq('reminder_key', reminderKey)
        .eq('trigger_type', 'new_transaction')
        .maybeSingle();

      if (existingLog) continue;

      const payload = buildTransactionPushPayload(alert);
      const sendRes = await sendPushToSubscriptions(
        subs as PushSubscriptionRecord[],
        payload,
        async (expiredId) => {
          await supabase
            .from('push_subscriptions')
            .update({ is_active: false })
            .eq('id', expiredId);
        }
      );

      if (sendRes.sent > 0) {
        pushed += sendRes.sent;
        await supabase.from('notification_logs').insert({
          user_id: userId,
          reminder_key: reminderKey,
          trigger_type: 'new_transaction',
          sent_for_date: todayISO,
          title: payload.title,
          body: payload.body,
        });
      }
    }
  }

  return { newCount: newAlerts.length, pushed };
}
