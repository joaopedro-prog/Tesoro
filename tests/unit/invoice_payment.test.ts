import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Account, CreditCard, CreditCardInvoice, Transaction } from '../harness/finance_engine.ts';
import {
  payCreditCardInvoice,
  calculateAccountBalance,
  calculateAvailableCreditLimit,
  computeMonthlyPnL,
} from '../harness/finance_engine.ts';

describe('Invoice Payment & Liability Clearance (Tiers 1 & 2)', () => {
  const bankAccount: Account = {
    id: 'acc-bank-1',
    name: 'Nubank Conta Corrente',
    type: 'checking',
    initial_balance: 5000.0,
    current_balance: 5000.0,
    is_active: true,
    include_in_net_worth: true,
  };

  const creditCard: CreditCard = {
    id: 'card-1',
    name: 'Nubank Roxinho',
    brand: 'Mastercard',
    credit_limit: 8000.0,
    closing_day: 15,
    due_day: 22,
  };

  const invoiceNov: CreditCardInvoice = {
    id: 'inv-nov-2026',
    card_id: creditCard.id,
    reference_month: '2026-11',
    closing_date: '2026-11-15',
    due_date: '2026-11-22',
    total_amount: 1450.75,
    paid_amount: 0.0,
    status: 'open',
  };

  // -------------------------------------------------------------
  // TIER 1: FEATURE COVERAGE
  // -------------------------------------------------------------

  it('Tier 1: invoice payment debits paying bank account correctly', () => {
    const { paymentTx, updatedAccount } = payCreditCardInvoice(
      bankAccount,
      invoiceNov,
      creditCard,
      '2026-11-20'
    );

    assert.strictEqual(paymentTx.type, 'invoice_payment');
    assert.strictEqual(paymentTx.amount, 1450.75);
    assert.strictEqual(updatedAccount.current_balance, 3549.25, 'Balance must be 5000 - 1450.75 = 3549.25');

    // Verify recalculation from transaction list
    const balanceFromTx = calculateAccountBalance(bankAccount, [paymentTx]);
    assert.strictEqual(balanceFromTx, 3549.25);
  });

  it('Tier 1: full payment transitions invoice status to PAID and updates paid_amount', () => {
    const { updatedInvoice } = payCreditCardInvoice(
      bankAccount,
      invoiceNov,
      creditCard,
      '2026-11-20'
    );

    assert.strictEqual(updatedInvoice.status, 'paid');
    assert.strictEqual(updatedInvoice.paid_amount, 1450.75);
  });

  it('Tier 1: invoice payment restores available credit card limit', () => {
    // Before payment, limit is 8000 - 1450.75 = 6549.25
    const limitBefore = calculateAvailableCreditLimit(creditCard, [invoiceNov]);
    assert.strictEqual(limitBefore, 6549.25);

    const { newAvailableLimit, updatedInvoice } = payCreditCardInvoice(
      bankAccount,
      invoiceNov,
      creditCard,
      '2026-11-20'
    );

    assert.strictEqual(newAvailableLimit, 8000.0, 'Limit must be fully restored to 8000.00');
    assert.strictEqual(calculateAvailableCreditLimit(creditCard, [updatedInvoice]), 8000.0);
  });

  it('Tier 1: invoice payment must NOT duplicate expenses in monthly P&L report', () => {
    // User had purchases in the month: Market R$ 300, Restaurant R$ 150 = Total R$ 450
    // When invoice is paid (R$ 450), total monthly expense must remain R$ 450, NOT R$ 900!
    const transactions: Transaction[] = [
      {
        id: 'tx-cc-1',
        account_id: bankAccount.id,
        type: 'credit_card_expense',
        amount: 300.0,
        competence_date: '2026-11-05',
        status: 'completed',
        description: 'Supermercado',
      },
      {
        id: 'tx-cc-2',
        account_id: bankAccount.id,
        type: 'credit_card_expense',
        amount: 150.0,
        competence_date: '2026-11-08',
        status: 'completed',
        description: 'Restaurante',
      },
      {
        id: 'tx-pay-inv',
        account_id: bankAccount.id,
        type: 'invoice_payment',
        amount: 450.0,
        competence_date: '2026-11-22',
        status: 'completed',
        description: 'Pagamento Fatura Nubank',
      },
    ];

    const pnl = computeMonthlyPnL(transactions, '2026-11');
    assert.strictEqual(
      pnl.totalExpense,
      450.0,
      'Monthly expense must be 450.00; invoice_payment must be excluded from P&L'
    );
  });

  it('Tier 1: partial payment keeps invoice open and increases available limit proportionally', () => {
    // Pay R$ 500 of the R$ 1450.75 invoice
    const { updatedInvoice, newAvailableLimit } = payCreditCardInvoice(
      bankAccount,
      invoiceNov,
      creditCard,
      '2026-11-18',
      500.0
    );

    assert.strictEqual(updatedInvoice.status, 'open', 'Invoice must remain open');
    assert.strictEqual(updatedInvoice.paid_amount, 500.0);
    // Unpaid remaining: 1450.75 - 500 = 950.75. Limit: 8000 - 950.75 = 7049.25
    assert.strictEqual(newAvailableLimit, 7049.25);
  });

  // -------------------------------------------------------------
  // TIER 2: BOUNDARY & CORNER CASES
  // -------------------------------------------------------------

  it('Tier 2: reject zero or negative payment amounts', () => {
    assert.throws(
      () => payCreditCardInvoice(bankAccount, invoiceNov, creditCard, '2026-11-20', 0),
      /must be positive/
    );

    assert.throws(
      () => payCreditCardInvoice(bankAccount, invoiceNov, creditCard, '2026-11-20', -150),
      /must be positive/
    );
  });

  it('Tier 2: exact balance match payment reduces account balance to 0.00 without drift', () => {
    const tightAccount: Account = {
      ...bankAccount,
      current_balance: 1450.75,
    };

    const { updatedAccount } = payCreditCardInvoice(
      tightAccount,
      invoiceNov,
      creditCard,
      '2026-11-20'
    );

    assert.strictEqual(updatedAccount.current_balance, 0.0, 'Balance must be exactly 0.00');
  });

  it('Tier 2: paying invoice from account with low balance results in negative balance (overdraft)', () => {
    const lowAccount: Account = {
      ...bankAccount,
      current_balance: 300.0,
    };

    const { updatedAccount } = payCreditCardInvoice(
      lowAccount,
      invoiceNov,
      creditCard,
      '2026-11-20'
    );

    // 300.00 - 1450.75 = -1150.75
    assert.strictEqual(updatedAccount.current_balance, -1150.75);
  });

  it('Tier 2: multiple credit cards paid from single bank account sequentially', () => {
    const card2: CreditCard = {
      id: 'card-2',
      name: 'Itaú Visa Infinite',
      brand: 'Visa',
      credit_limit: 20000.0,
      closing_day: 10,
      due_day: 17,
    };

    const invoiceCard2: CreditCardInvoice = {
      id: 'inv-itau-nov',
      card_id: card2.id,
      reference_month: '2026-11',
      closing_date: '2026-11-10',
      due_date: '2026-11-17',
      total_amount: 2000.0,
      paid_amount: 0.0,
      status: 'open',
    };

    // First pay Card 1 (Nubank 1450.75)
    const step1 = payCreditCardInvoice(bankAccount, invoiceNov, creditCard, '2026-11-15');
    assert.strictEqual(step1.updatedAccount.current_balance, 3549.25);

    // Then pay Card 2 (Itaú 2000.00)
    const step2 = payCreditCardInvoice(step1.updatedAccount, invoiceCard2, card2, '2026-11-17');
    assert.strictEqual(step2.updatedAccount.current_balance, 1549.25);

    assert.strictEqual(step1.updatedInvoice.status, 'paid');
    assert.strictEqual(step2.updatedInvoice.status, 'paid');
  });
});
