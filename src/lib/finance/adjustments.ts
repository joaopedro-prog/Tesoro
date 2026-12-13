export interface PendingBalanceAdjustment {
  id: string;
  account_id: string;
  account_name: string;
  type: 'outflow' | 'inflow';
  amount: number;
  description: string;
  base_pluggy_balance: number;
  created_at: string;
  status: 'active' | 'reconciled';
  reconciled_reason?: string;
  reconciled_at?: string;
}

export interface SyncAccountSnapshot {
  id: string;
  current_balance: number;
}

export interface SyncTxSnapshot {
  id: string;
  account_id?: string;
  type: string;
  amount: number;
  competence_date: string;
  description?: string;
}

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Returns the net signed delta (inflows positive, outflows negative) of all active
 * adjustments for a specific account, or across all accounts if accountId is omitted.
 */
export function getAccountAdjustmentDelta(
  adjustments: PendingBalanceAdjustment[],
  accountId?: string
): number {
  let sum = 0;
  for (const adj of adjustments) {
    if (adj.status !== 'active') continue;
    if (accountId && adj.account_id !== accountId) continue;
    const amt = Math.abs(Number(adj.amount) || 0);
    sum += adj.type === 'inflow' ? amt : -amt;
  }
  return round2(sum);
}

/**
 * Returns the effective balance of an account after applying active transient adjustments.
 */
export function getEffectiveAccountBalance(
  account: SyncAccountSnapshot,
  adjustments: PendingBalanceAdjustment[]
): number {
  return round2(
    Number(account.current_balance || 0) +
      getAccountAdjustmentDelta(adjustments, account.id)
  );
}

/**
 * Automatically reconciles active transient adjustments when an Open Finance sync
 * either imports the matching transaction OR updates the bank account balance
 * by the expected amount. Prevents double counting once the real transaction settles.
 */
export function reconcileAdjustmentsOnSync(params: {
  adjustments: PendingBalanceAdjustment[];
  updatedAccounts: SyncAccountSnapshot[];
  newlyAddedTxs: SyncTxSnapshot[];
  nowIso?: string;
}): {
  adjustments: PendingBalanceAdjustment[];
  reconciledCount: number;
} {
  const { adjustments, updatedAccounts, newlyAddedTxs } = params;
  const nowIso = params.nowIso || new Date().toISOString();

  if (!adjustments.length) {
    return { adjustments, reconciledCount: 0 };
  }

  const accMap = new Map<string, SyncAccountSnapshot>();
  for (const acc of updatedAccounts) {
    accMap.set(acc.id, acc);
  }

  const usedTxIds = new Set<string>();
  const consumedDropByAccount = new Map<string, number>();
  const consumedRiseByAccount = new Map<string, number>();
  let reconciledCount = 0;

  const next = adjustments.map((adj) => {
    if (adj.status !== 'active') return adj;

    const amt = Math.abs(Number(adj.amount) || 0);
    const expectedTxType = adj.type === 'inflow' ? 'income' : 'expense';

    // 1. Check if a newly synced transaction on the same account matches direction & amount
    const matchedTx = newlyAddedTxs.find((tx) => {
      if (usedTxIds.has(tx.id)) return false;
      if (tx.account_id !== adj.account_id) return false;
      if (tx.type !== expectedTxType) return false;
      return Math.abs(Math.abs(Number(tx.amount) || 0) - amt) <= 0.05;
    });

    if (matchedTx) {
      usedTxIds.add(matchedTx.id);
      if (adj.type === 'outflow') {
        consumedDropByAccount.set(
          adj.account_id,
          round2((consumedDropByAccount.get(adj.account_id) || 0) + amt)
        );
      } else {
        consumedRiseByAccount.set(
          adj.account_id,
          round2((consumedRiseByAccount.get(adj.account_id) || 0) + amt)
        );
      }
      reconciledCount++;
      return {
        ...adj,
        status: 'reconciled' as const,
        reconciled_at: nowIso,
        reconciled_reason: `Transação de R$ ${amt.toFixed(2).replace('.', ',')} confirmada pelo Open Finance`,
      };
    }

    // 2. Check if the synced bank balance moved from base_pluggy_balance by at least the adjustment amount
    const updatedAcc = accMap.get(adj.account_id);
    if (updatedAcc) {
      if (adj.type === 'outflow') {
        const totalDrop = round2(adj.base_pluggy_balance - updatedAcc.current_balance);
        const alreadyConsumed = consumedDropByAccount.get(adj.account_id) || 0;
        if (totalDrop - alreadyConsumed >= amt - 0.05) {
          consumedDropByAccount.set(adj.account_id, round2(alreadyConsumed + amt));
          reconciledCount++;
          return {
            ...adj,
            status: 'reconciled' as const,
            reconciled_at: nowIso,
            reconciled_reason: `Saldo bancário atualizado no Open Finance (-R$ ${amt.toFixed(2).replace('.', ',')})`,
          };
        }
      } else {
        const totalRise = round2(updatedAcc.current_balance - adj.base_pluggy_balance);
        const alreadyConsumed = consumedRiseByAccount.get(adj.account_id) || 0;
        if (totalRise - alreadyConsumed >= amt - 0.05) {
          consumedRiseByAccount.set(adj.account_id, round2(alreadyConsumed + amt));
          reconciledCount++;
          return {
            ...adj,
            status: 'reconciled' as const,
            reconciled_at: nowIso,
            reconciled_reason: `Saldo bancário atualizado no Open Finance (+R$ ${amt.toFixed(2).replace('.', ',')})`,
          };
        }
      }
    }

    return adj;
  });

  return { adjustments: next, reconciledCount };
}
