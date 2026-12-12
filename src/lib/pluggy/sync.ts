/**
 * Pluggy Account & Transaction Synchronization Engine
 * Handles mapping, deduplication evaluation, idempotent ingestion, and connection state transitions.
 */

import { PluggyClient } from './client.ts';
import type { PluggyAccount, PluggyTransaction } from './mock.ts';
import type {
  DeduplicationCandidate,
  DeduplicationResolution,
} from '../deduplication/engine.ts';
import {
  DeduplicationEngine,
} from '../deduplication/engine.ts';

export interface SyncOptions {
  itemId: string;
  localAccountIdMap?: Record<string, string>; // Maps pluggyAccountId -> local DB accountId
  fromDate?: string;
  toDate?: string;
  existingTransactions?: DeduplicationCandidate[];
}

export interface SyncResult {
  itemId: string;
  status: 'ACTIVE' | 'ERROR' | 'PARTIAL';
  isMock?: boolean;
  connectorName?: string;
  accounts: PluggyAccount[];
  accountsProcessed: number;
  totalTransactionsFound: number;
  newTransactions: Array<
    DeduplicationCandidate & {
      external_id: string;
      external_source: string;
      pluggyAccountType?: 'BANK' | 'CREDIT';
      operationType?: string;
    }
  >;
  duplicatesSkipped: number;
  reconciliationsSuggested: Array<{
    candidate: DeduplicationCandidate;
    matchedTransaction: DeduplicationCandidate;
    score: number;
  }>;
  errors: string[];
}

export class PluggySyncEngine {
  private client: PluggyClient;

  constructor(client?: PluggyClient) {
    this.client = client || new PluggyClient();
  }

  /**
   * Synchronizes accounts and transactions for a given Pluggy item
   */
  async syncItem(options: SyncOptions): Promise<SyncResult> {
    const { itemId, localAccountIdMap = {}, fromDate, toDate, existingTransactions = [] } = options;
    const errors: string[] = [];

    let accounts: PluggyAccount[] = [];
    let connectorName: string | undefined;
    try {
      const [itemMeta, fetchedAccounts] = await Promise.all([
        this.client.fetchItem(itemId).catch(() => null),
        this.client.fetchAccounts(itemId),
      ]);
      connectorName = itemMeta?.connector?.name;
      accounts = fetchedAccounts;
    } catch (err: any) {
      return {
        itemId,
        status: 'ERROR',
        isMock: this.client.isMock,
        accounts: [],
        accountsProcessed: 0,
        totalTransactionsFound: 0,
        newTransactions: [],
        duplicatesSkipped: 0,
        reconciliationsSuggested: [],
        errors: [`Failed to fetch accounts: ${err.message}`],
      };
    }

    const newTransactions: Array<
      DeduplicationCandidate & {
        external_id: string;
        external_source: string;
        pluggyAccountType?: 'BANK' | 'CREDIT';
        operationType?: string;
      }
    > = [];
    const reconciliationsSuggested: Array<{
      candidate: DeduplicationCandidate;
      matchedTransaction: DeduplicationCandidate;
      score: number;
    }> = [];
    let duplicatesSkipped = 0;
    let totalTransactionsFound = 0;

    // Track newly added transactions in-memory to prevent duplicates within the same batch
    const currentBatchExisting = [...existingTransactions];

    for (const acc of accounts) {
      const localAccountId = localAccountIdMap[acc.id] || acc.id;

      try {
        const txResponse = await this.client.fetchTransactions(acc.id, {
          from: fromDate,
          to: toDate,
          pageSize: 100,
        });

        totalTransactionsFound += txResponse.results.length;

        for (const rawTx of txResponse.results) {
          const candidate: DeduplicationCandidate = {
            account_id: localAccountId,
            external_id: rawTx.id,
            date: this.formatDate(rawTx.date),
            amount: rawTx.amount,
            description: rawTx.description,
            type: rawTx.type === 'CREDIT' ? 'income' : 'expense',
            category: rawTx.category,
            status: rawTx.status === 'POSTED' ? 'completed' : 'pending',
          };

          const resolution: DeduplicationResolution = DeduplicationEngine.evaluateTransaction(
            candidate,
            currentBatchExisting
          );

          if (resolution.action === 'DUPLICATE_FITID' || resolution.action === 'DUPLICATE_HASH') {
            duplicatesSkipped++;
          } else if (resolution.action === 'RECONCILE_SUGGESTED') {
            reconciliationsSuggested.push({
              candidate,
              matchedTransaction: resolution.matchedTransaction,
              score: resolution.score,
            });
            // Also append to current batch so subsequent records don't match the same manual transaction
            currentBatchExisting.push({
              ...candidate,
              id: `matched-${resolution.matchedTransaction.id}`,
            });
          } else {
            // Action === 'NEW'
            const itemToInsert = {
              ...candidate,
              external_id: rawTx.id,
              external_source: this.client.isMock ? 'pluggy_mock' : 'pluggy',
              pluggyAccountType: acc.type,
              operationType: rawTx.operationType,
              creditCardMetadata: (rawTx as any).creditCardMetadata,
            };
            newTransactions.push(itemToInsert);
            currentBatchExisting.push(itemToInsert);
          }
        }
      } catch (err: any) {
        errors.push(`Account ${acc.id} error: ${err.message}`);
      }
    }

    return {
      itemId,
      status: errors.length > 0 && newTransactions.length === 0 ? 'ERROR' : 'ACTIVE',
      isMock: this.client.isMock,
      connectorName,
      accounts,
      accountsProcessed: accounts.length,
      totalTransactionsFound,
      newTransactions,
      duplicatesSkipped,
      reconciliationsSuggested,
      errors,
    };
  }

  private formatDate(rawDate: string): string {
    if (!rawDate) return new Date().toISOString().split('T')[0];
    if (rawDate.includes('T')) {
      return rawDate.split('T')[0];
    }
    return rawDate;
  }
}
