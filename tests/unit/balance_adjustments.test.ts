import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getAccountAdjustmentDelta,
  getEffectiveAccountBalance,
  reconcileAdjustmentsOnSync,
  type PendingBalanceAdjustment,
} from '../../src/lib/finance/adjustments.ts';

describe('Pending Balance Adjustments & Auto-Reconciliation', () => {
  const interAcc = { id: 'pluggy-acc-inter', current_balance: 7589.38 };

  it('applies active outflow adjustment without mutating raw Pluggy balance', () => {
    const adjustments: PendingBalanceAdjustment[] = [
      {
        id: 'adj-1',
        account_id: interAcc.id,
        account_name: 'Banco Inter',
        type: 'outflow',
        amount: 5000,
        description: 'Pix já enviado (aguardando Inter)',
        base_pluggy_balance: 7589.38,
        created_at: '2026-12-13T14:00:00.000Z',
        status: 'active',
      },
    ];

    assert.equal(getAccountAdjustmentDelta(adjustments, interAcc.id), -5000);
    assert.equal(getEffectiveAccountBalance(interAcc, adjustments), 2589.38);
  });

  it('keeps adjustment active when Pluggy syncs stale balance and no matching tx arrived', () => {
    const adjustments: PendingBalanceAdjustment[] = [
      {
        id: 'adj-1',
        account_id: interAcc.id,
        account_name: 'Banco Inter',
        type: 'outflow',
        amount: 5000,
        description: 'Saída R$ 5.000',
        base_pluggy_balance: 7589.38,
        created_at: '2026-12-13T14:00:00.000Z',
        status: 'active',
      },
    ];

    const res = reconcileAdjustmentsOnSync({
      adjustments,
      updatedAccounts: [{ id: interAcc.id, current_balance: 7589.38 }],
      newlyAddedTxs: [],
    });

    assert.equal(res.reconciledCount, 0);
    assert.equal(res.adjustments[0].status, 'active');
    assert.equal(
      getEffectiveAccountBalance({ id: interAcc.id, current_balance: 7589.38 }, res.adjustments),
      2589.38
    );
  });

  it('auto-reconciles when matching transaction arrives on Open Finance sync (no double counting)', () => {
    const adjustments: PendingBalanceAdjustment[] = [
      {
        id: 'adj-1',
        account_id: interAcc.id,
        account_name: 'Banco Inter',
        type: 'outflow',
        amount: 5000,
        description: 'Saída R$ 5.000',
        base_pluggy_balance: 7589.38,
        created_at: '2026-12-13T14:00:00.000Z',
        status: 'active',
      },
    ];

    const res = reconcileAdjustmentsOnSync({
      adjustments,
      updatedAccounts: [{ id: interAcc.id, current_balance: 2589.38 }],
      newlyAddedTxs: [
        {
          id: 'pluggy-tx-1',
          account_id: interAcc.id,
          type: 'expense',
          amount: 5000,
          competence_date: '2026-12-13',
          description: 'PIX ENVIADO',
        },
      ],
    });

    assert.equal(res.reconciledCount, 1);
    assert.equal(res.adjustments[0].status, 'reconciled');
    assert.equal(
      getEffectiveAccountBalance({ id: interAcc.id, current_balance: 2589.38 }, res.adjustments),
      2589.38
    );
  });

  it('auto-reconciles when Pluggy bank balance drops by >= amount even before tx list updates', () => {
    const adjustments: PendingBalanceAdjustment[] = [
      {
        id: 'adj-1',
        account_id: interAcc.id,
        account_name: 'Banco Inter',
        type: 'outflow',
        amount: 5000,
        description: 'Saída R$ 5.000',
        base_pluggy_balance: 7589.38,
        created_at: '2026-12-13T14:00:00.000Z',
        status: 'active',
      },
      {
        id: 'adj-2',
        account_id: interAcc.id,
        account_name: 'Banco Inter',
        type: 'outflow',
        amount: 200,
        description: 'Outra saída R$ 200',
        base_pluggy_balance: 7589.38,
        created_at: '2026-12-13T14:05:00.000Z',
        status: 'active',
      },
    ];

    // Bank balance dropped by 5000 (not 5200), so only adj-1 should reconcile
    const res = reconcileAdjustmentsOnSync({
      adjustments,
      updatedAccounts: [{ id: interAcc.id, current_balance: 2589.38 }],
      newlyAddedTxs: [],
    });

    assert.equal(res.reconciledCount, 1);
    assert.equal(res.adjustments[0].status, 'reconciled');
    assert.equal(res.adjustments[1].status, 'active');
    assert.equal(
      getEffectiveAccountBalance({ id: interAcc.id, current_balance: 2589.38 }, res.adjustments),
      2389.38
    );
  });
});
