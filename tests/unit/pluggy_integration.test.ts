import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { PluggyClient } from '../../src/lib/pluggy/client.ts';
import { PluggyMockProvider, MOCK_CONNECTORS } from '../../src/lib/pluggy/mock.ts';
import { PluggySyncEngine } from '../../src/lib/pluggy/sync.ts';
import type { DeduplicationCandidate } from '../../src/lib/deduplication/engine.ts';

describe('Pluggy Open Finance API & Mock Sandbox Engine', () => {
  const client = new PluggyClient();

  it('automatically falls back to Mock Sandbox when PLUGGY_CLIENT_ID is unset', () => {
    assert.strictEqual(client.isMock, true, 'Must activate isMock when credentials are unset');
  });

  it('generates a mock connect token for the frontend widget', async () => {
    const tokenData = await client.createConnectToken();
    assert.strictEqual(tokenData.isMock, true);
    assert.ok(tokenData.accessToken.startsWith('mock_connect_token_'));
  });

  it('retrieves mock accounts for Nubank Simulado with realistic checking balance', async () => {
    const accounts = await client.fetchAccounts('mock-item-nubank');
    assert.strictEqual(accounts.length, 1);
    const nuAcc = accounts[0];
    assert.strictEqual(nuAcc.name, 'Conta do Nubank');
    assert.strictEqual(nuAcc.subtype, 'CHECKING_ACCOUNT');
    assert.strictEqual(nuAcc.currencyCode, 'BRL');
    assert.strictEqual(nuAcc.balance, 3840.2);
    assert.strictEqual(nuAcc.number, '0001-9876543-2');
  });

  it('retrieves mock accounts for Itaú Personalité with both Checking and Credit Card', async () => {
    const accounts = await client.fetchAccounts('mock-item-itau');
    assert.strictEqual(accounts.length, 2);

    const checking = accounts.find((a) => a.type === 'BANK');
    assert.ok(checking);
    assert.strictEqual(checking.balance, 12450.0);

    const card = accounts.find((a) => a.type === 'CREDIT');
    assert.ok(card);
    assert.strictEqual(card.name, 'Itaú Mastercard Black');
    assert.strictEqual(card.balance, -3420.5);
    assert.strictEqual(card.creditData?.creditLimit, 25000.0);
    assert.strictEqual(card.creditData?.availableCreditLimit, 21579.5);
  });

  it('retrieves transactions with realistic descriptions and amounts for Nubank', async () => {
    const res = await client.fetchTransactions('mock-acc-nu-checking');
    assert.strictEqual(res.total, 15);
    assert.strictEqual(res.results.length, 15);

    // Salary transaction
    const salaryTx = res.results.find((t) => t.category === 'Salário');
    assert.ok(salaryTx);
    assert.strictEqual(salaryTx.amount, 5500.0);
    assert.strictEqual(salaryTx.type, 'CREDIT');

    // Expense transaction
    const rentTx = res.results.find((t) => t.description.includes('Aluguel'));
    assert.ok(rentTx);
    assert.strictEqual(rentTx.amount, -1800.0);
    assert.strictEqual(rentTx.type, 'DEBIT');
  });

  it('filters transactions by date window', async () => {
    const res = await client.fetchTransactions('mock-acc-nu-checking', {
      from: '2026-11-05',
      to: '2026-11-07',
    });

    assert.ok(res.results.length > 0);
    for (const tx of res.results) {
      assert.ok(tx.date >= '2026-11-05');
      assert.ok(tx.date <= '2026-11-07');
    }
  });

  it('validates HMAC-SHA256 webhook signatures with secret', () => {
    const secret = 'super-secret-pluggy-key-12345';
    const payload = JSON.stringify({ event: 'transactions/new', itemId: 'mock-item-nubank' });
    const validSignature = createHmac('sha256', secret).update(payload).digest('hex');

    // Valid signature passes
    const isValid = PluggyClient.validateWebhookSignature(payload, validSignature, secret);
    assert.strictEqual(isValid, true);

    // Tampered payload fails
    const tamperedPayload = JSON.stringify({ event: 'transactions/new', itemId: 'hacked-item' });
    const isTamperedValid = PluggyClient.validateWebhookSignature(tamperedPayload, validSignature, secret);
    assert.strictEqual(isTamperedValid, false);

    // Missing signature fails
    const isMissingValid = PluggyClient.validateWebhookSignature(payload, null, secret);
    assert.strictEqual(isMissingValid, false);
  });

  it('PluggySyncEngine executes initial sync and detects all new transactions', async () => {
    const syncEngine = new PluggySyncEngine(client);
    const result = await syncEngine.syncItem({
      itemId: 'mock-item-nubank',
      localAccountIdMap: { 'mock-acc-nu-checking': 'acc-local-nu' },
    });

    assert.strictEqual(result.status, 'ACTIVE');
    assert.strictEqual(result.accountsProcessed, 1);
    assert.strictEqual(result.totalTransactionsFound, 15);
    assert.strictEqual(result.newTransactions.length, 15);
    assert.strictEqual(result.duplicatesSkipped, 0);

    // Check mapping to local schema
    const firstTx = result.newTransactions[0];
    assert.strictEqual(firstTx.account_id, 'acc-local-nu');
    assert.strictEqual(firstTx.external_source, 'pluggy_mock');
    assert.ok(firstTx.external_id);
  });

  it('PluggySyncEngine skips duplicates (Level 1) on subsequent sync', async () => {
    const syncEngine = new PluggySyncEngine(client);

    // First sync
    const firstSync = await syncEngine.syncItem({
      itemId: 'mock-item-nubank',
      localAccountIdMap: { 'mock-acc-nu-checking': 'acc-local-nu' },
    });

    // Second sync providing the already-persisted transactions
    const secondSync = await syncEngine.syncItem({
      itemId: 'mock-item-nubank',
      localAccountIdMap: { 'mock-acc-nu-checking': 'acc-local-nu' },
      existingTransactions: firstSync.newTransactions,
    });

    assert.strictEqual(secondSync.status, 'ACTIVE');
    assert.strictEqual(secondSync.totalTransactionsFound, 15);
    assert.strictEqual(secondSync.newTransactions.length, 0, 'Must not insert any duplicates');
    assert.strictEqual(secondSync.duplicatesSkipped, 15, 'All 15 must be flagged as duplicates');
  });

  it('PluggySyncEngine suggests fuzzy reconciliation (Level 3) for manual transactions', async () => {
    const syncEngine = new PluggySyncEngine(client);

    // User previously registered manual expense for Mocotó on 2026-11-08 (1 day before statement)
    const existingManual: DeduplicationCandidate[] = [
      {
        id: 'tx-manual-mocoto',
        account_id: 'acc-local-nu',
        date: '2026-11-08',
        amount: -145.0,
        description: 'Mocoto Restaurante',
      },
    ];

    const result = await syncEngine.syncItem({
      itemId: 'mock-item-nubank',
      localAccountIdMap: { 'mock-acc-nu-checking': 'acc-local-nu' },
      existingTransactions: existingManual,
    });

    assert.strictEqual(result.reconciliationsSuggested.length, 1);
    const rec = result.reconciliationsSuggested[0];
    assert.strictEqual(rec.matchedTransaction.id, 'tx-manual-mocoto');
    assert.ok(rec.score >= 75);
    // Other 14 are new
    assert.strictEqual(result.newTransactions.length, 14);
  });
});
