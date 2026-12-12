/**
 * Neutral Internal Transfers Engine
 * Enforces atomic two-legged movement, net worth invariance, and bank fee accounting.
 */

import type { Account, Transaction, Transfer } from './types.ts';

export interface ExecuteTransferResult {
  transfer: Transfer;
  sourceTx: Transaction;
  destTx: Transaction;
  feeTx?: Transaction;
  updatedSource: Account;
  updatedDest: Account;
}

/**
 * Executes a neutral internal transfer between two accounts.
 *
 * Invariant:
 * - Creates 2 atomic transaction legs (transfer_out & transfer_in) of equal amount.
 * - If fee = 0, Delta Net Worth = 0 (strictly conserved).
 * - If fee > 0, source account pays amount + fee, destination receives amount,
 *   and an expense leg for the fee is created under "Tarifas Bancárias",
 *   preserving the accounting identity Delta PL = Net Result = -fee.
 * - Both transfer legs are excluded from DRE / P&L.
 */
export function executeNeutralTransfer(
  source: Account,
  destination: Account,
  amount: number,
  date: string,
  notes?: string,
  fee?: number,
  feeCategoryId?: string
): ExecuteTransferResult {
  if (amount <= 0) {
    throw new Error('Transfer amount must be positive');
  }

  if (source.id === destination.id) {
    throw new Error('Cannot transfer to identical account');
  }

  const effectiveFee = Number(fee || 0);
  if (effectiveFee < 0) {
    throw new Error('Transfer fee cannot be negative');
  }

  const transferId = `tr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const srcTxId = `tx-src-${transferId}`;
  const dstTxId = `tx-dst-${transferId}`;
  const feeTxId = effectiveFee > 0 ? `tx-fee-${transferId}` : undefined;

  const sourceTx: Transaction = {
    id: srcTxId,
    user_id: source.user_id,
    account_id: source.id,
    type: 'transfer_out',
    amount,
    competence_date: date,
    settlement_date: date,
    status: 'completed',
    description: notes ? `Transferência enviada: ${notes}` : `Transferência para ${destination.name}`,
    notes,
  };

  const destTx: Transaction = {
    id: dstTxId,
    user_id: destination.user_id,
    account_id: destination.id,
    type: 'transfer_in',
    amount,
    competence_date: date,
    settlement_date: date,
    status: 'completed',
    description: notes ? `Transferência recebida: ${notes}` : `Transferência de ${source.name}`,
    notes,
  };

  let feeTx: Transaction | undefined;
  if (effectiveFee > 0 && feeTxId) {
    feeTx = {
      id: feeTxId,
      user_id: source.user_id,
      account_id: source.id,
      type: 'expense',
      amount: effectiveFee,
      category_id: feeCategoryId,
      competence_date: date,
      settlement_date: date,
      status: 'completed',
      description: notes
        ? `Tarifa Bancária (Transferência: ${notes})`
        : `Tarifa de Transferência para ${destination.name}`,
    };
  }

  const transfer: Transfer = {
    id: transferId,
    user_id: source.user_id,
    source_account_id: source.id,
    destination_account_id: destination.id,
    source_transaction_id: srcTxId,
    destination_transaction_id: dstTxId,
    amount,
    fee: effectiveFee,
    fee_transaction_id: feeTxId,
    transfer_date: date,
    notes,
  };

  const updatedSource: Account = {
    ...source,
    current_balance:
      Math.round((Number(source.current_balance || 0) - amount - effectiveFee) * 100) / 100,
  };

  const updatedDest: Account = {
    ...destination,
    current_balance:
      Math.round((Number(destination.current_balance || 0) + amount) * 100) / 100,
  };

  return { transfer, sourceTx, destTx, feeTx, updatedSource, updatedDest };
}

/**
 * Simulates counterparty transfer deletion (trg_delete_transfer_counterparty).
 * When one leg of a transfer is deleted, the counterparty leg and the transfer record
 * must be deleted together to prevent orphaned "ghost balances".
 */
export function removeTransferLegWithCascade(
  deletedTxId: string,
  transfers: Transfer[],
  transactions: Transaction[]
): {
  remainingTransfers: Transfer[];
  remainingTransactions: Transaction[];
  deletedTransactionIds: string[];
} {
  const linkedTransfer = transfers.find(
    (t) =>
      t.source_transaction_id === deletedTxId ||
      t.destination_transaction_id === deletedTxId ||
      t.fee_transaction_id === deletedTxId
  );

  if (!linkedTransfer) {
    // Normal transaction without transfer link
    return {
      remainingTransfers: transfers,
      remainingTransactions: transactions.filter((t) => t.id !== deletedTxId),
      deletedTransactionIds: [deletedTxId],
    };
  }

  const idsToDelete = new Set<string>([
    linkedTransfer.source_transaction_id,
    linkedTransfer.destination_transaction_id,
  ]);
  if (linkedTransfer.fee_transaction_id) {
    idsToDelete.add(linkedTransfer.fee_transaction_id);
  }

  return {
    remainingTransfers: transfers.filter((t) => t.id !== linkedTransfer.id),
    remainingTransactions: transactions.filter((t) => !idsToDelete.has(t.id)),
    deletedTransactionIds: Array.from(idsToDelete),
  };
}
