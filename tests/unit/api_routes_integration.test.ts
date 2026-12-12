import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { POST as connectTokenHandler } from '../../src/app/api/integrations/pluggy/connect-token/route.ts';
import { POST as syncHandler } from '../../src/app/api/integrations/pluggy/sync/route.ts';
import { POST as webhookHandler } from '../../src/app/api/integrations/pluggy/webhook/route.ts';
import { POST as ofxImportHandler } from '../../src/app/api/import/ofx/route.ts';
import { POST as csvImportHandler } from '../../src/app/api/import/csv/route.ts';

const FIXTURES_DIR = join(process.cwd(), 'tests', 'fixtures');

describe('API Route Handlers: Pluggy & Statement Importers', () => {
  it('POST /api/integrations/pluggy/connect-token returns mock connect token', async () => {
    const req = new NextRequest('http://localhost:3000/api/integrations/pluggy/connect-token', {
      method: 'POST',
      body: JSON.stringify({ itemId: 'mock-item-nubank' }),
      headers: { 'Content-Type': 'application/json' },
    });

    const res = await connectTokenHandler(req);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.isMock, true);
    assert.ok(data.accessToken.startsWith('mock_connect_token_'));
  });

  it('POST /api/integrations/pluggy/sync runs sync and returns parsed count', async () => {
    const req = new NextRequest('http://localhost:3000/api/integrations/pluggy/sync', {
      method: 'POST',
      body: JSON.stringify({
        itemId: 'mock-item-nubank',
        localAccountIdMap: { 'mock-acc-nu-checking': 'acc-1' },
      }),
      headers: { 'Content-Type': 'application/json' },
    });

    const res = await syncHandler(req);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.accountsProcessed, 1);
    assert.strictEqual(data.totalTransactionsFound, 15);
  });

  it('POST /api/integrations/pluggy/webhook rejects unauthenticated payloads (HTTP 401)', async () => {
    const req = new NextRequest('http://localhost:3000/api/integrations/pluggy/webhook', {
      method: 'POST',
      body: JSON.stringify({ event: 'transactions/new', itemId: 'mock-item-nubank' }),
      headers: {
        'Content-Type': 'application/json',
        'x-pluggy-signature': 'invalid_signature_hex_0000',
      },
    });

    const res = await webhookHandler(req);
    assert.strictEqual(res.status, 401);
  });

  it('POST /api/import/ofx processes OFX file and reports deduplication', async () => {
    const rawOfx = readFileSync(join(FIXTURES_DIR, 'nubank_checking.ofx'), 'utf-8');
    const req = new NextRequest('http://localhost:3000/api/import/ofx', {
      method: 'POST',
      body: JSON.stringify({
        content: rawOfx,
        accountId: 'acc-nu',
        existingTransactions: [
          {
            id: 'tx-001',
            account_id: 'acc-nu',
            external_id: 'NU-20261105-001', // Already exists in DB
            date: '2026-11-05',
            amount: 5500.0,
            description: 'TED RECEBIDA - SALARIO EMPRESA TECH',
          },
        ],
      }),
      headers: { 'Content-Type': 'application/json' },
    });

    const res = await ofxImportHandler(req);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.statement.totalParsed, 4);
    assert.strictEqual(data.evaluation.duplicateCount, 1, 'Should detect 1 duplicate');
    assert.strictEqual(data.evaluation.newCount, 3, 'Should report 3 new transactions');
  });

  it('POST /api/import/csv processes CSV content and returns detected delimiter', async () => {
    const rawCsv = readFileSync(join(FIXTURES_DIR, 'itau_statement.csv'), 'utf-8');
    const req = new NextRequest('http://localhost:3000/api/import/csv', {
      method: 'POST',
      body: JSON.stringify({
        content: rawCsv,
        accountId: 'acc-itau',
      }),
      headers: { 'Content-Type': 'application/json' },
    });

    const res = await csvImportHandler(req);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.statement.delimiter, ';');
    assert.strictEqual(data.statement.totalParsed, 5);
    assert.strictEqual(data.evaluation.newCount, 5);
  });
});
