import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateAccountBalance,
  calculateNetWorth,
  computeMonthlyPnL,
  recalculateAccountBalance,
  executeNeutralTransfer,
  removeTransferLegWithCascade,
  determineInvoiceCycle,
  calculateAvailableCreditLimit,
  calculateCreditUtilization,
  getDaysInMonth,
  generateInstallments,
  payCreditCardInvoice,
  recalculateInvoiceTotal,
  createInvoiceForCycle,
  type Account,
  type Transaction,
  type CreditCard,
  type CreditCardInvoice,
  type Transfer,
} from '../../src/lib/finance/index.ts';

describe('Finance Domain Library (src/lib/finance)', () => {
  // =========================================================================
  // 1. BALANCE & NET WORTH RECALCULATION ENGINE
  // =========================================================================
  describe('Balance & Net Worth Recalculation Engine', () => {
    const baseAccount: Account = {
      id: 'acc-lib-1',
      name: 'Nubank Conta Principal',
      type: 'checking',
      initial_balance: 1000.0,
      current_balance: 1000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    it('should correctly sum income and transfer_in, and deduct expenses, transfers_out and invoice_payments', () => {
      const transactions: Transaction[] = [
        {
          id: 'tx-1',
          account_id: baseAccount.id,
          type: 'income',
          amount: 2500.0,
          competence_date: '2026-11-05',
          status: 'completed',
          description: 'Salário',
        },
        {
          id: 'tx-2',
          account_id: baseAccount.id,
          type: 'expense',
          amount: 450.5,
          competence_date: '2026-11-06',
          status: 'completed',
          description: 'Supermercado',
        },
        {
          id: 'tx-3',
          account_id: baseAccount.id,
          type: 'transfer_in',
          amount: 300.0,
          competence_date: '2026-11-07',
          status: 'completed',
          description: 'Transferência Recebida',
        },
        {
          id: 'tx-4',
          account_id: baseAccount.id,
          type: 'transfer_out',
          amount: 200.0,
          competence_date: '2026-11-08',
          status: 'completed',
          description: 'Transferência Enviada',
        },
        {
          id: 'tx-5',
          account_id: baseAccount.id,
          type: 'invoice_payment',
          amount: 600.0,
          competence_date: '2026-11-09',
          status: 'completed',
          description: 'Pagamento Fatura',
        },
        {
          id: 'tx-pending',
          account_id: baseAccount.id,
          type: 'income',
          amount: 10000.0,
          competence_date: '2026-11-10',
          status: 'pending', // Pending must be ignored
          description: 'Depósito Pendente',
        },
        {
          id: 'tx-card-exp',
          account_id: baseAccount.id,
          type: 'credit_card_expense',
          amount: 500.0,
          competence_date: '2026-11-10',
          status: 'completed', // Card expense does not hit bank account
          description: 'Compra no Cartão',
        },
      ];

      // 1000 + 2500 - 450.50 + 300 - 200 - 600 = 2549.50
      const balance = calculateAccountBalance(baseAccount, transactions);
      assert.strictEqual(balance, 2549.5);

      const audit = recalculateAccountBalance(
        { ...baseAccount, current_balance: 2000.0 }, // Simulated drift of -549.50
        transactions
      );
      assert.strictEqual(audit.newBalance, 2549.5);
      assert.strictEqual(audit.hasDrift, true);
      assert.strictEqual(audit.delta, 549.5);
    });

    it('should compute net worth excluding non-net-worth or inactive accounts', () => {
      const acc1: Account = { ...baseAccount, current_balance: 3000.0 };
      const acc2: Account = {
        id: 'acc-inv',
        name: 'Investimentos',
        type: 'investment',
        initial_balance: 10000.0,
        current_balance: 12000.0,
        is_active: true,
        include_in_net_worth: true,
      };
      const accExcluded: Account = {
        id: 'acc-excl',
        name: 'Conta de Terceiro',
        type: 'other',
        initial_balance: 5000.0,
        current_balance: 5000.0,
        is_active: true,
        include_in_net_worth: false,
      };
      const accInactive: Account = {
        id: 'acc-inact',
        name: 'Conta Fechada',
        type: 'checking',
        initial_balance: 0.0,
        current_balance: 100.0,
        is_active: false,
        include_in_net_worth: true,
      };

      const netWorth = calculateNetWorth([acc1, acc2, accExcluded, accInactive]);
      assert.strictEqual(netWorth, 15000.0);
    });
  });

  // =========================================================================
  // 2. NEUTRAL TRANSFERS WITH BANK FEE ACCOUNTING
  // =========================================================================
  describe('Neutral Transfers & Bank Fee Engine', () => {
    const source: Account = {
      id: 'acc-src',
      name: 'Conta Corrente',
      type: 'checking',
      initial_balance: 2000.0,
      current_balance: 2000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const dest: Account = {
      id: 'acc-dst',
      name: 'Reserva Poupança',
      type: 'savings',
      initial_balance: 1000.0,
      current_balance: 1000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    it('fee-free transfer preserves Net Worth (Delta PL = 0)', () => {
      const result = executeNeutralTransfer(source, dest, 500.0, '2026-11-10', 'Aporte simples');

      assert.strictEqual(result.updatedSource.current_balance, 1500.0);
      assert.strictEqual(result.updatedDest.current_balance, 1500.0);
      assert.strictEqual(result.feeTx, undefined);

      const netWorthBefore = calculateNetWorth([source, dest]);
      const netWorthAfter = calculateNetWorth([result.updatedSource, result.updatedDest]);
      assert.strictEqual(netWorthAfter, netWorthBefore);

      // PnL check: transfer legs excluded
      const pnl = computeMonthlyPnL([result.sourceTx, result.destTx], '2026-11');
      assert.strictEqual(pnl.netResult, 0.0);
    });

    it('transfer with fee creates Tarifas Bancárias expense and satisfies Delta PL = -fee = Net Result', () => {
      const feeAmount = 12.5;
      const transferAmount = 400.0;

      const result = executeNeutralTransfer(
        source,
        dest,
        transferAmount,
        '2026-11-10',
        'TED com taxa',
        feeAmount,
        'cat-tarifas'
      );

      // Source pays 400 + 12.50 = 412.50 -> 2000 - 412.50 = 1587.50
      assert.strictEqual(result.updatedSource.current_balance, 1587.5);
      // Destination receives 400 -> 1000 + 400 = 1400.00
      assert.strictEqual(result.updatedDest.current_balance, 1400.0);

      // Fee transaction created
      assert.notStrictEqual(result.feeTx, undefined);
      assert.strictEqual(result.feeTx!.type, 'expense');
      assert.strictEqual(result.feeTx!.amount, 12.5);
      assert.strictEqual(result.feeTx!.category_id, 'cat-tarifas');

      // Delta Net Worth check: 2987.50 - 3000.00 = -12.50
      const netWorthBefore = calculateNetWorth([source, dest]);
      const netWorthAfter = calculateNetWorth([result.updatedSource, result.updatedDest]);
      const deltaNetWorth = Math.round((netWorthAfter - netWorthBefore) * 100) / 100;
      assert.strictEqual(deltaNetWorth, -12.5);

      // Monthly PnL includes fee expense and strictly equals Delta Net Worth!
      const allTx = [result.sourceTx, result.destTx, result.feeTx!];
      const pnl = computeMonthlyPnL(allTx, '2026-11');
      assert.strictEqual(pnl.totalExpense, 12.5);
      assert.strictEqual(pnl.netResult, -12.5);
      assert.strictEqual(deltaNetWorth, pnl.netResult, 'Delta PL must strictly equal Net Result');
    });

    it('removeTransferLegWithCascade deletes both legs and transfer record together', () => {
      const { transfer, sourceTx, destTx, feeTx } = executeNeutralTransfer(
        source,
        dest,
        300.0,
        '2026-11-10',
        'Teste cascata',
        5.0
      );

      const allTransfers: Transfer[] = [transfer];
      const allTxs: Transaction[] = [sourceTx, destTx, feeTx!];

      // Delete destination leg
      const cascadeResult = removeTransferLegWithCascade(destTx.id, allTransfers, allTxs);
      assert.strictEqual(cascadeResult.remainingTransfers.length, 0);
      assert.strictEqual(cascadeResult.remainingTransactions.length, 0);
      assert.strictEqual(cascadeResult.deletedTransactionIds.includes(sourceTx.id), true);
      assert.strictEqual(cascadeResult.deletedTransactionIds.includes(destTx.id), true);
      assert.strictEqual(cascadeResult.deletedTransactionIds.includes(feeTx!.id), true);
    });
  });

  // =========================================================================
  // 3. CREDIT CARD BILLING CYCLE ENGINE
  // =========================================================================
  describe('Credit Card Billing Cycle Engine', () => {
    const card: CreditCard = {
      id: 'card-nu',
      name: 'Nubank Roxinho',
      brand: 'Mastercard',
      credit_limit: 5000.0,
      closing_day: 25,
      due_day: 5, // due_day <= closing_day rolls to M+1!
    };

    it('due_day <= closing_day rolls due date to next month', () => {
      const cycle = determineInvoiceCycle(card, '2026-11-10');
      // Purchase on Nov 10 (before closing day 25): enters Nov 2026 invoice
      assert.strictEqual(cycle.referenceMonth, '2026-11');
      assert.strictEqual(cycle.closingDate, '2026-11-25');
      // Due date rolls over to Dec 5, 2026!
      assert.strictEqual(cycle.dueDate, '2026-12-05');
      assert.strictEqual(cycle.isBestDayPurchase, false);
    });

    it('purchase on closing day (best day) rolls invoice to next month', () => {
      const cycle = determineInvoiceCycle(card, '2026-11-25');
      assert.strictEqual(cycle.referenceMonth, '2026-12');
      assert.strictEqual(cycle.closingDate, '2026-12-25');
      assert.strictEqual(cycle.dueDate, '2027-01-05');
      assert.strictEqual(cycle.isBestDayPurchase, true);
    });

    it('December purchase after closing day wraps reference month and due date to next year', () => {
      const cycle = determineInvoiceCycle(card, '2026-12-28');
      assert.strictEqual(cycle.referenceMonth, '2027-01');
      assert.strictEqual(cycle.closingDate, '2027-01-25');
      assert.strictEqual(cycle.dueDate, '2027-02-05');
    });

    it('short month February handles day 31 card closing day correctly (leap year vs non-leap)', () => {
      const endMonthCard: CreditCard = { ...card, closing_day: 31, due_day: 10 };

      // Non-leap year 2027
      const feb2027 = determineInvoiceCycle(endMonthCard, '2027-02-10');
      assert.strictEqual(feb2027.closingDate, '2027-02-28');

      // Leap year 2028
      const feb2028 = determineInvoiceCycle(endMonthCard, '2028-02-10');
      assert.strictEqual(feb2028.closingDate, '2028-02-29');
    });

    it('calculates available limit and utilization percentage accurately', () => {
      const invoices: CreditCardInvoice[] = [
        {
          id: 'inv-1',
          card_id: card.id,
          reference_month: '2026-11',
          closing_date: '2026-11-25',
          due_date: '2026-12-05',
          total_amount: 1500.0,
          paid_amount: 500.0, // 1000 unpaid
          status: 'partially_paid',
        },
        {
          id: 'inv-2',
          card_id: card.id,
          reference_month: '2026-12',
          closing_date: '2026-12-25',
          due_date: '2027-01-05',
          total_amount: 1250.0,
          paid_amount: 0.0, // 1250 unpaid
          status: 'open',
        },
      ];

      // Limit 5000 - 1000 - 1250 = 2750 available
      const available = calculateAvailableCreditLimit(card, invoices);
      assert.strictEqual(available, 2750.0);

      const util = calculateCreditUtilization(card, invoices);
      assert.strictEqual(util.usedAmount, 2250.0);
      assert.strictEqual(util.utilizationPercentage, 45.0); // 2250 / 5000 = 45%
    });
  });

  // =========================================================================
  // 4. INSTALLMENT SPLIT & PENNY CONSERVATION ENGINE
  // =========================================================================
  describe('Installment Split & Penny Conservation Engine', () => {
    const card: CreditCard = {
      id: 'card-1',
      name: 'Itaú Black',
      brand: 'Mastercard',
      credit_limit: 15000.0,
      closing_day: 15,
      due_day: 22,
    };

    it('default: Installment 1 absorbs the cent remainder (Technical Proposal §4.3 & DISPATCH)', () => {
      // R$ 100.00 in 3 installments: Base = 33.33, Remainder = 0.01
      // Installment 1 = 33.34, Installment 2 = 33.33, Installment 3 = 33.33
      const { group, installments } = generateInstallments(
        card,
        100.0,
        3,
        '2026-11-05',
        'Casaco de Inverno'
      );

      assert.strictEqual(group.total_amount, 100.0);
      assert.strictEqual(group.total_installments, 3);
      assert.strictEqual(group.base_installment_amount, 33.33);

      assert.strictEqual(installments.length, 3);
      assert.strictEqual(installments[0].amount, 33.34, 'First installment absorbs the 1 cent remainder');
      assert.strictEqual(installments[1].amount, 33.33);
      assert.strictEqual(installments[2].amount, 33.33);

      const sum = installments.reduce((acc, t) => acc + t.amount, 0);
      assert.strictEqual(Math.round(sum * 100) / 100, 100.0);
    });

    it('optional remainderPosition: last puts remainder on the final installment', () => {
      const { installments } = generateInstallments(
        card,
        100.0,
        3,
        '2026-11-05',
        'Casaco de Inverno',
        undefined,
        { remainderPosition: 'last' }
      );

      assert.strictEqual(installments[0].amount, 33.33);
      assert.strictEqual(installments[1].amount, 33.33);
      assert.strictEqual(installments[2].amount, 33.34, 'Last installment absorbs remainder when configured');
    });

    it('distributes installments into consecutive monthly invoices', () => {
      const { installments } = generateInstallments(
        card,
        1200.0,
        4,
        '2026-11-20', // Nov 20 is after closing day 15 -> starts in 2026-12!
        'Monitor UltraWide'
      );

      const expectedMonths = ['2026-12', '2027-01', '2027-02', '2027-03'];
      installments.forEach((tx, idx) => {
        assert.strictEqual(tx.installment_number, idx + 1);
        assert.strictEqual(tx.invoice_id, `inv-${card.id}-${expectedMonths[idx]}`);
        assert.strictEqual(tx.amount, 300.0);
      });
    });
  });

  // =========================================================================
  // 5. INVOICE LIFECYCLE & PAYMENT ENGINE
  // =========================================================================
  describe('Invoice Lifecycle & Payment Engine', () => {
    const account: Account = {
      id: 'acc-chk',
      user_id: 'user-123',
      name: 'Conta Corrente',
      type: 'checking',
      initial_balance: 4000.0,
      current_balance: 4000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const card: CreditCard = {
      id: 'card-1',
      user_id: 'user-123',
      name: 'Nubank',
      brand: 'Mastercard',
      credit_limit: 6000.0,
      closing_day: 15,
      due_day: 22,
    };

    const invoice: CreditCardInvoice = {
      id: 'inv-1',
      user_id: 'user-123',
      card_id: card.id,
      reference_month: '2026-11',
      closing_date: '2026-11-15',
      due_date: '2026-11-22',
      total_amount: 1500.0,
      paid_amount: 0.0,
      status: 'open',
    };

    it('pays invoice fully, debits account, marks PAID, and preserves zero duplicate expense', () => {
      const result = payCreditCardInvoice(account, invoice, card, '2026-11-20');

      assert.strictEqual(result.paymentTx.type, 'invoice_payment');
      assert.strictEqual(result.paymentTx.amount, 1500.0);
      assert.strictEqual(result.paymentTx.credit_card_id, card.id);
      assert.strictEqual(result.paymentTx.invoice_id, invoice.id);

      assert.strictEqual(result.updatedAccount.current_balance, 2500.0); // 4000 - 1500
      assert.strictEqual(result.updatedInvoice.status, 'paid');
      assert.strictEqual(result.updatedInvoice.paid_amount, 1500.0);
      assert.strictEqual(result.newAvailableLimit, 6000.0);

      // Verify DRE: invoice_payment is excluded
      const pnl = computeMonthlyPnL([result.paymentTx], '2026-11');
      assert.strictEqual(pnl.totalExpense, 0.0, 'invoice_payment must NOT be counted in P&L');
    });

    it('enforces IDOR prevention when user ID mismatch occurs', () => {
      const strangerAccount: Account = {
        ...account,
        user_id: 'user-stranger-999',
      };

      assert.throws(
        () =>
          payCreditCardInvoice(strangerAccount, invoice, card, '2026-11-20', 500, {
            authenticatedUserId: 'user-123',
          }),
        /não autorizada/,
        'Must block payment from unowned account'
      );
    });
  });
});
