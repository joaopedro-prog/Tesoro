import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { DeduplicationCandidate } from '../harness/deduplication_engine.ts';
import { DeduplicationEngine } from '../harness/deduplication_engine.ts';

describe('3-Level Deduplication & Reconciliation Engine (Tiers 1 & 2)', () => {
  const accountId = 'acc-nubank-main';

  // -------------------------------------------------------------
  // TIER 1: FEATURE COVERAGE
  // -------------------------------------------------------------

  it('Tier 1: Level 1 — exact FITID match is flagged as DUPLICATE_FITID', () => {
    const existing: DeduplicationCandidate[] = [
      {
        id: 'tx-001',
        account_id: accountId,
        external_id: 'FITID-NU-20261105-01',
        date: '2026-11-05',
        amount: 250.0,
        description: 'Supermercado Pão de Açúcar',
      },
    ];

    const incoming: DeduplicationCandidate = {
      account_id: accountId,
      external_id: 'FITID-NU-20261105-01', // Identical FITID
      date: '2026-11-05',
      amount: 250.0,
      description: 'Supermercado Pão de Açúcar (Reimportado)',
    };

    const result = DeduplicationEngine.evaluateTransaction(incoming, existing);
    assert.strictEqual(result.action, 'DUPLICATE_FITID');
    if (result.action === 'DUPLICATE_FITID') {
      assert.strictEqual(result.matchedId, 'tx-001');
    }
  });

  it('Tier 1: Level 1 — novel FITID does NOT trigger Level 1 match', () => {
    const existing: DeduplicationCandidate[] = [
      {
        id: 'tx-001',
        account_id: accountId,
        external_id: 'FITID-NU-20261105-01',
        date: '2026-11-05',
        amount: 250.0,
        description: 'Supermercado Pão de Açúcar',
      },
    ];

    const incoming: DeduplicationCandidate = {
      account_id: accountId,
      external_id: 'FITID-NU-20261105-99', // Novel FITID
      date: '2026-11-06',
      amount: 90.0,
      description: 'Farmácia Drogasil',
    };

    const result = DeduplicationEngine.evaluateTransaction(incoming, existing);
    assert.strictEqual(result.action, 'NEW');
  });

  it('Tier 1: Level 2 — deterministic SHA-256 content hash catches identical CSV re-imports', () => {
    const existing: DeduplicationCandidate[] = [
      {
        id: 'tx-csv-1',
        account_id: accountId,
        date: '2026-11-08',
        amount: 45.8,
        description: 'Padaria Santo Bento',
      },
    ];

    // Same transaction without FITID (from CSV)
    const incoming: DeduplicationCandidate = {
      account_id: accountId,
      date: '2026-11-08',
      amount: 45.8,
      description: 'Padaria Santo Bento',
    };

    const result = DeduplicationEngine.evaluateTransaction(incoming, existing);
    assert.strictEqual(result.action, 'DUPLICATE_HASH');
    if (result.action === 'DUPLICATE_HASH') {
      assert.strictEqual(result.matchedId, 'tx-csv-1');
    }
  });

  it('Tier 1: Level 3 — fuzzy reconciliation links bank transaction with manual entry (Score >= 75)', () => {
    // User registered manual transaction on Friday night
    const existing: DeduplicationCandidate[] = [
      {
        id: 'tx-manual-weekend',
        account_id: accountId,
        date: '2026-11-06',
        amount: 85.0,
        description: 'Restaurante Mocotó',
      },
    ];

    // Bank statement arrives with clearing date 1 day later
    const incoming: DeduplicationCandidate = {
      account_id: accountId,
      external_id: 'FITID-BANK-20261107-88',
      date: '2026-11-07', // 1 day difference (date score = 30 - 10 = 20)
      amount: 85.0,       // Same amount (amount score = 50)
      description: 'MOCOTO RESTAURANTE SP CARTOES', // Shared tokens (text score = 10, total = 80 >= 75)
    };

    const result = DeduplicationEngine.evaluateTransaction(incoming, existing);
    assert.strictEqual(result.action, 'RECONCILE_SUGGESTED');
    if (result.action === 'RECONCILE_SUGGESTED') {
      assert.ok(result.score >= 75, `Score ${result.score} must be >= 75`);
      assert.strictEqual(result.matchedTransaction.id, 'tx-manual-weekend');
    }
  });

  it('Tier 1: completely distinct transaction is marked NEW', () => {
    const existing: DeduplicationCandidate[] = [
      {
        id: 'tx-001',
        account_id: accountId,
        external_id: 'FITID-001',
        date: '2026-11-01',
        amount: 1500.0,
        description: 'Salário',
      },
    ];

    const incoming: DeduplicationCandidate = {
      account_id: accountId,
      external_id: 'FITID-NEW-999',
      date: '2026-11-10',
      amount: 42.0,
      description: 'Livraria Martins Fontes',
    };

    const result = DeduplicationEngine.evaluateTransaction(incoming, existing);
    assert.strictEqual(result.action, 'NEW');
  });

  // -------------------------------------------------------------
  // TIER 2: BOUNDARY & CORNER CASES
  // -------------------------------------------------------------

  it('Tier 2: fuzzy matching tolerance window boundary: 1 day vs 4 days', () => {
    const manualTx: DeduplicationCandidate = {
      id: 'tx-manual-base',
      account_id: accountId,
      date: '2026-11-01',
      amount: 120.0,
      description: 'Supermercado Extra',
    };

    // Candidate A: 1 day difference -> Date score: 20, Amount: 50, Text: 10 -> Total 80 >= 75
    const candidate1Day: DeduplicationCandidate = {
      account_id: accountId,
      date: '2026-11-02',
      amount: 120.0,
      description: 'EXTRA SUPERMERCADO FILIAL 10',
    };

    const result1Day = DeduplicationEngine.evaluateTransaction(candidate1Day, [manualTx]);
    assert.strictEqual(result1Day.action, 'RECONCILE_SUGGESTED');

    // Candidate B: 4 days difference -> Beyond 3-day window -> Disqualified from Level 3
    const candidate4Days: DeduplicationCandidate = {
      account_id: accountId,
      date: '2026-11-05',
      amount: 120.0,
      description: 'EXTRA SUPERMERCADO FILIAL 10',
    };

    const result4Days = DeduplicationEngine.evaluateTransaction(candidate4Days, [manualTx]);
    assert.strictEqual(result4Days.action, 'NEW', 'Transaction beyond 3 days window must not match');
  });

  it('Tier 2: Level 2 hash normalizes accents, casing, and special punctuation', () => {
    const existing: DeduplicationCandidate[] = [
      {
        id: 'tx-accent-1',
        account_id: accountId,
        date: '2026-11-04',
        amount: 72.5,
        description: 'Padaria São José & Cia. Ltda.',
      },
    ];

    // Re-import with uppercase, no accents, no ampersand
    const incoming: DeduplicationCandidate = {
      account_id: accountId,
      date: '2026-11-04',
      amount: 72.5,
      description: 'PADARIA SAO JOSE CIA LTDA',
    };

    const result = DeduplicationEngine.evaluateTransaction(incoming, existing);
    assert.strictEqual(result.action, 'DUPLICATE_HASH');
  });

  it('Tier 2: identical transaction in a DIFFERENT account is NOT a duplicate', () => {
    const existingInAcc1: DeduplicationCandidate[] = [
      {
        id: 'tx-acc-1',
        account_id: 'acc-1',
        external_id: 'FITID-COMMON-1',
        date: '2026-11-05',
        amount: 100.0,
        description: 'TED Entre Contas',
      },
    ];

    // Same FITID, but for account 2
    const incomingAcc2: DeduplicationCandidate = {
      account_id: 'acc-2', // Different account
      external_id: 'FITID-COMMON-1',
      date: '2026-11-05',
      amount: 100.0,
      description: 'TED Entre Contas',
    };

    const result = DeduplicationEngine.evaluateTransaction(incomingAcc2, existingInAcc1);
    assert.strictEqual(result.action, 'NEW', 'Must NOT collide across distinct accounts');
  });

  it('Tier 2: pre-reconciled transaction (has external_id) is NOT matched again in Level 3', () => {
    const alreadyReconciled: DeduplicationCandidate = {
      id: 'tx-already-done',
      account_id: accountId,
      external_id: 'FITID-PREV-001', // Already matched to a bank record
      date: '2026-11-02',
      amount: 150.0,
      description: 'Restaurante Pobre Juan',
    };

    const incoming: DeduplicationCandidate = {
      account_id: accountId,
      external_id: 'FITID-NEW-999',
      date: '2026-11-03', // Slightly different date so Level 2 hash doesn't hit
      amount: 150.0,
      description: 'Restaurante Pobre Juan',
    };

    const result = DeduplicationEngine.evaluateTransaction(incoming, [alreadyReconciled]);
    // Since alreadyReconciled has external_id, Level 3 skips it
    assert.strictEqual(result.action, 'NEW');
  });

  it('Tier 2: amount delta of even 1 cent disqualifies Level 3 match', () => {
    const manualTx: DeduplicationCandidate = {
      id: 'tx-manual',
      account_id: accountId,
      date: '2026-11-02',
      amount: 100.0,
      description: 'Almoço Executivo',
    };

    const incoming: DeduplicationCandidate = {
      account_id: accountId,
      date: '2026-11-02',
      amount: 100.05, // 5 cents difference
      description: 'Almoço Executivo',
    };

    const result = DeduplicationEngine.evaluateTransaction(incoming, [manualTx]);
    assert.strictEqual(result.action, 'NEW', 'Amount differences must not fuzzy match');
  });
});
