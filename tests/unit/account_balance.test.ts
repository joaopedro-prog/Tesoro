import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Account, Transaction } from '../harness/finance_engine.ts';
import {
  calculateAccountBalance,
  calculateNetWorth,
  executeNeutralTransfer,
  computeMonthlyPnL,
} from '../harness/finance_engine.ts';

describe('Account Balance & Neutral Transfer Engine (Tiers 1 & 2)', () => {
  // -------------------------------------------------------------
  // TIER 1: FEATURE COVERAGE
  // -------------------------------------------------------------

  it('Tier 1: should correctly calculate account balance from initial balance and completed income', () => {
    const account: Account = {
      id: 'acc-001',
      name: 'Nubank Conta',
      type: 'checking',
      initial_balance: 1000.0,
      current_balance: 1000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const transactions: Transaction[] = [
      {
        id: 'tx-1',
        account_id: 'acc-001',
        type: 'income',
        amount: 2500.5,
        competence_date: '2026-11-05',
        status: 'completed',
        description: 'Salário',
      },
    ];

    const balance = calculateAccountBalance(account, transactions);
    assert.strictEqual(balance, 3500.5, 'Balance must equal initial (1000) + income (2500.50)');
  });

  it('Tier 1: should correctly deduct completed expenses from account balance', () => {
    const account: Account = {
      id: 'acc-001',
      name: 'Nubank Conta',
      type: 'checking',
      initial_balance: 2000.0,
      current_balance: 2000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const transactions: Transaction[] = [
      {
        id: 'tx-1',
        account_id: 'acc-001',
        type: 'expense',
        amount: 450.75,
        competence_date: '2026-11-06',
        status: 'completed',
        description: 'Supermercado',
      },
      {
        id: 'tx-2',
        account_id: 'acc-001',
        type: 'expense',
        amount: 80.25,
        competence_date: '2026-11-07',
        status: 'completed',
        description: 'Farmácia',
      },
    ];

    const balance = calculateAccountBalance(account, transactions);
    assert.strictEqual(balance, 1469.0, 'Balance must equal 2000 - 450.75 - 80.25 = 1469.00');
  });

  it('Tier 1: should execute neutral transfer updating both accounts atomically', () => {
    const sourceAcc: Account = {
      id: 'acc-checking',
      name: 'Conta Corrente',
      type: 'checking',
      initial_balance: 3000.0,
      current_balance: 3000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const destAcc: Account = {
      id: 'acc-savings',
      name: 'Conta Poupança',
      type: 'savings',
      initial_balance: 500.0,
      current_balance: 500.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const result = executeNeutralTransfer(sourceAcc, destAcc, 1200.0, '2026-11-10', 'Aporte mensal');

    assert.strictEqual(result.updatedSource.current_balance, 1800.0, 'Source must be debited by 1200');
    assert.strictEqual(result.updatedDest.current_balance, 1700.0, 'Destination must be credited by 1200');
    assert.strictEqual(result.sourceTx.type, 'transfer_out');
    assert.strictEqual(result.destTx.type, 'transfer_in');
    assert.strictEqual(result.sourceTx.amount, 1200.0);
    assert.strictEqual(result.destTx.amount, 1200.0);
  });

  it('Tier 1: neutral transfer must preserve total Net Worth invariance (Delta Net Worth = 0)', () => {
    const acc1: Account = {
      id: 'acc-1',
      name: 'Conta A',
      type: 'checking',
      initial_balance: 4000.0,
      current_balance: 4000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const acc2: Account = {
      id: 'acc-2',
      name: 'Conta B',
      type: 'investment',
      initial_balance: 10000.0,
      current_balance: 10000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const initialNetWorth = calculateNetWorth([acc1, acc2]);
    assert.strictEqual(initialNetWorth, 14000.0);

    const { updatedSource, updatedDest } = executeNeutralTransfer(acc1, acc2, 2500.0, '2026-11-10');
    const finalNetWorth = calculateNetWorth([updatedSource, updatedDest]);

    assert.strictEqual(finalNetWorth, initialNetWorth, 'Net worth must remain exactly 14000.00');
  });

  it('Tier 1: neutral transfer must NOT be included in monthly income or expense P&L', () => {
    const transactions: Transaction[] = [
      {
        id: 'tx-income',
        account_id: 'acc-1',
        type: 'income',
        amount: 5000.0,
        competence_date: '2026-11-01',
        status: 'completed',
        description: 'Salário',
      },
      {
        id: 'tx-exp',
        account_id: 'acc-1',
        type: 'expense',
        amount: 1500.0,
        competence_date: '2026-11-02',
        status: 'completed',
        description: 'Aluguel',
      },
      {
        id: 'tx-tr-out',
        account_id: 'acc-1',
        type: 'transfer_out',
        amount: 2000.0,
        competence_date: '2026-11-05',
        status: 'completed',
        description: 'Transferência para investimentos',
      },
      {
        id: 'tx-tr-in',
        account_id: 'acc-2',
        type: 'transfer_in',
        amount: 2000.0,
        competence_date: '2026-11-05',
        status: 'completed',
        description: 'Transferência recebida da CC',
      },
    ];

    const pnl = computeMonthlyPnL(transactions, '2026-11');

    assert.strictEqual(pnl.totalIncome, 5000.0, 'Total income must ONLY include salary');
    assert.strictEqual(pnl.totalExpense, 1500.0, 'Total expense must ONLY include rent');
    assert.strictEqual(pnl.netResult, 3500.0, 'Net result must be 5000 - 1500 = 3500 (transfers excluded)');
  });

  // -------------------------------------------------------------
  // TIER 2: BOUNDARY & CORNER CASES
  // -------------------------------------------------------------

  it('Tier 2: pending transactions must NOT affect current available balance', () => {
    const account: Account = {
      id: 'acc-001',
      name: 'Conta Corrente',
      type: 'checking',
      initial_balance: 1000.0,
      current_balance: 1000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const transactions: Transaction[] = [
      {
        id: 'tx-pending-income',
        account_id: 'acc-001',
        type: 'income',
        amount: 3000.0,
        competence_date: '2026-11-20',
        status: 'pending', // NOT COMPLETED
        description: 'Cheque a compensar',
      },
      {
        id: 'tx-pending-exp',
        account_id: 'acc-001',
        type: 'expense',
        amount: 800.0,
        competence_date: '2026-11-25',
        status: 'pending', // NOT COMPLETED
        description: 'Boleto agendado',
      },
    ];

    const balance = calculateAccountBalance(account, transactions);
    assert.strictEqual(balance, 1000.0, 'Pending transactions must have 0 effect on current balance');
  });

  it('Tier 2: negative balance handling (overdraft / cheque especial)', () => {
    const account: Account = {
      id: 'acc-001',
      name: 'Conta Corrente',
      type: 'checking',
      initial_balance: 100.0,
      current_balance: 100.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const transactions: Transaction[] = [
      {
        id: 'tx-1',
        account_id: 'acc-001',
        type: 'expense',
        amount: 350.0,
        competence_date: '2026-11-05',
        status: 'completed',
        description: 'Emergência Médica',
      },
    ];

    const balance = calculateAccountBalance(account, transactions);
    assert.strictEqual(balance, -250.0, 'Overdraft must be correctly computed as -250.00');
  });

  it('Tier 2: accounts excluded from net worth must not inflate net worth sum', () => {
    const activeAcc: Account = {
      id: 'acc-1',
      name: 'Conta Corrente',
      type: 'checking',
      initial_balance: 5000.0,
      current_balance: 5000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const externalAcc: Account = {
      id: 'acc-2',
      name: 'Conta Terceiros / Excluída',
      type: 'other',
      initial_balance: 50000.0,
      current_balance: 50000.0,
      is_active: true,
      include_in_net_worth: false, // EXCLUDED
    };

    const netWorth = calculateNetWorth([activeAcc, externalAcc]);
    assert.strictEqual(netWorth, 5000.0, 'Excluded account must not count towards net worth');
  });

  it('Tier 2: floating-point arithmetic precision (penny conservation)', () => {
    const account: Account = {
      id: 'acc-float',
      name: 'Conta Teste Float',
      type: 'checking',
      initial_balance: 0.0,
      current_balance: 0.0,
      is_active: true,
      include_in_net_worth: true,
    };

    // 0.1 + 0.2 classically equals 0.30000000000000004 in IEEE 754
    const transactions: Transaction[] = [
      {
        id: 'tx-f1',
        account_id: 'acc-float',
        type: 'income',
        amount: 0.1,
        competence_date: '2026-11-01',
        status: 'completed',
        description: 'Centavo 1',
      },
      {
        id: 'tx-f2',
        account_id: 'acc-float',
        type: 'income',
        amount: 0.2,
        competence_date: '2026-11-01',
        status: 'completed',
        description: 'Centavo 2',
      },
    ];

    const balance = calculateAccountBalance(account, transactions);
    assert.strictEqual(balance, 0.3, 'Balance must equal exact decimal 0.30 without float distortion');
  });

  it('Tier 2: transfer error handling on invalid amount or identical account', () => {
    const acc: Account = {
      id: 'acc-same',
      name: 'Mesma Conta',
      type: 'checking',
      initial_balance: 1000.0,
      current_balance: 1000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    assert.throws(
      () => executeNeutralTransfer(acc, acc, 100.0, '2026-11-01'),
      /identical account/,
      'Must reject transfer to identical account'
    );

    const otherAcc: Account = {
      ...acc,
      id: 'acc-other',
    };

    assert.throws(
      () => executeNeutralTransfer(acc, otherAcc, -50.0, '2026-11-01'),
      /must be positive/,
      'Must reject negative transfer amount'
    );
  });
});
