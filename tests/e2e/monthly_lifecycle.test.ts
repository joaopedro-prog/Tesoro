import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type {
  Account,
  CreditCard,
  CreditCardInvoice,
  Transaction,
} from '../harness/finance_engine.ts';
import {
  calculateAccountBalance,
  calculateNetWorth,
  executeNeutralTransfer,
  determineInvoiceCycle,
  generateInstallments,
  calculateAvailableCreditLimit,
  payCreditCardInvoice,
  computeMonthlyPnL,
} from '../harness/finance_engine.ts';
import type { DeduplicationCandidate } from '../harness/deduplication_engine.ts';
import { DeduplicationEngine } from '../harness/deduplication_engine.ts';
import { OFXParser } from '../harness/ofx_parser.ts';

describe('Real-World Scenarios & Cross-Feature Integration (Tiers 3 & 4)', () => {
  // -------------------------------------------------------------
  // TIER 3: CROSS-FEATURE COMBINATIONS
  // -------------------------------------------------------------

  it('Tier 3: transfer between accounts followed by credit card invoice payment from destination account', () => {
    // Scenario: Checking has R$ 500, Savings has R$ 3000. Invoice of R$ 1200 is due.
    // User transfers R$ 1000 from Savings to Checking, then pays invoice from Checking.
    const checking: Account = {
      id: 'acc-chk',
      name: 'Conta Corrente',
      type: 'checking',
      initial_balance: 500.0,
      current_balance: 500.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const savings: Account = {
      id: 'acc-sav',
      name: 'Reserva Poupança',
      type: 'savings',
      initial_balance: 3000.0,
      current_balance: 3000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const card: CreditCard = {
      id: 'card-1',
      name: 'Nubank Platinum',
      brand: 'Mastercard',
      credit_limit: 5000.0,
      closing_day: 15,
      due_day: 22,
    };

    const invoice: CreditCardInvoice = {
      id: 'inv-1',
      card_id: card.id,
      reference_month: '2026-11',
      closing_date: '2026-11-15',
      due_date: '2026-11-22',
      total_amount: 1200.0,
      paid_amount: 0.0,
      status: 'open',
    };

    // Step 1: Transfer R$ 1000 from Savings to Checking
    const { updatedSource: savAfterTr, updatedDest: chkAfterTr } = executeNeutralTransfer(
      savings,
      checking,
      1000.0,
      '2026-11-20',
      'Cobrir fatura'
    );

    assert.strictEqual(savAfterTr.current_balance, 2000.0);
    assert.strictEqual(chkAfterTr.current_balance, 1500.0);
    assert.strictEqual(calculateNetWorth([savAfterTr, chkAfterTr]), 3500.0);

    // Step 2: Pay R$ 1200 invoice from Checking
    const { updatedAccount: chkFinal, updatedInvoice, newAvailableLimit } = payCreditCardInvoice(
      chkAfterTr,
      invoice,
      card,
      '2026-11-21'
    );

    assert.strictEqual(chkFinal.current_balance, 300.0, 'Checking: 1500 - 1200 = 300.00');
    assert.strictEqual(updatedInvoice.status, 'paid');
    assert.strictEqual(newAvailableLimit, 5000.0);
    assert.strictEqual(calculateNetWorth([savAfterTr, chkFinal]), 2300.0, '3500 - 1200 = 2300.00');
  });

  it('Tier 3: statement import with existing manual transfers and purchases reconciles without duplicate entries', () => {
    const accountId = 'acc-reconcile-test';

    // Existing manual database records
    const dbTransactions: DeduplicationCandidate[] = [
      {
        id: 'db-tx-salary',
        account_id: accountId,
        date: '2026-11-05',
        amount: 5500.0,
        description: 'Salário Tech',
      },
      {
        id: 'db-tx-market',
        account_id: accountId,
        date: '2026-11-06',
        amount: 150.0,
        description: 'Supermercado Extra',
      },
    ];

    // Bank statement content arriving via OFX
    const mockOfx = `
      <OFX>
        <BANKMSGSRSV1><STMTRS><BANKTRANLIST>
          <STMTTRN>
            <TRNTYPE>CREDIT
            <DTPOSTED>20261105120000
            <TRNAMT>5500.00
            <FITID>OFX-FITID-SALARY-01
            <MEMO>TED SALARIO TECH EMPRESA
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20261106150000
            <TRNAMT>-150.00
            <FITID>OFX-FITID-MARKET-02
            <MEMO>PIX EXTRA SUPERMERCADOS
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20261107100000
            <TRNAMT>-85.00
            <FITID>OFX-FITID-NEW-03
            <MEMO>PADARIA NOVA
          </STMTTRN>
        </BANKTRANLIST></STMTRS></BANKMSGSRSV1>
      </OFX>
    `;

    const statement = OFXParser.parse(mockOfx);
    assert.strictEqual(statement.transactions.length, 3);

    const outcomes: string[] = [];

    for (const tx of statement.transactions) {
      const candidate: DeduplicationCandidate = {
        account_id: accountId,
        external_id: tx.fitId,
        date: tx.date,
        amount: Math.abs(tx.amount),
        description: tx.memo,
      };

      const resolution = DeduplicationEngine.evaluateTransaction(candidate, dbTransactions);
      outcomes.push(resolution.action);
    }

    // First two match manual transactions via Level 3 Fuzzy Reconciliation; third is brand NEW
    assert.strictEqual(outcomes[0], 'RECONCILE_SUGGESTED', 'Salary should suggest reconciliation');
    assert.strictEqual(outcomes[1], 'RECONCILE_SUGGESTED', 'Market should suggest reconciliation');
    assert.strictEqual(outcomes[2], 'NEW', 'Bakery should be new transaction');
  });

  // -------------------------------------------------------------
  // TIER 4: REAL-WORLD APPLICATION SCENARIO (FULL MONTHLY LIFECYCLE)
  // -------------------------------------------------------------

  it('Tier 4: executes complete monthly financial lifecycle with strict balance, card, and DRE integrity', () => {
    // -------------------------------------------------------------
    // Step 1: Initial Setup
    // -------------------------------------------------------------
    let checking: Account = {
      id: 'acc-chk-main',
      name: 'Nubank Conta Corrente',
      type: 'checking',
      initial_balance: 1000.0,
      current_balance: 1000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    let savings: Account = {
      id: 'acc-sav-reserve',
      name: 'Nubank Reserva Emergência',
      type: 'savings',
      initial_balance: 5000.0,
      current_balance: 5000.0,
      is_active: true,
      include_in_net_worth: true,
    };

    const card: CreditCard = {
      id: 'card-nu-gold',
      name: 'Nubank Gold',
      brand: 'Mastercard',
      credit_limit: 8000.0,
      closing_day: 15,
      due_day: 22,
      default_account_id: checking.id,
    };

    const allTransactions: Transaction[] = [];

    const initialNetWorth = calculateNetWorth([checking, savings]);
    assert.strictEqual(initialNetWorth, 6000.0, 'Initial net worth must be 6000.00');

    // -------------------------------------------------------------
    // Step 2: Salary received on the 5th (+R$ 6.000,00)
    // -------------------------------------------------------------
    const salaryTx: Transaction = {
      id: 'tx-salary-nov',
      account_id: checking.id,
      type: 'income',
      amount: 6000.0,
      competence_date: '2026-11-05',
      settlement_date: '2026-11-05',
      status: 'completed',
      description: 'Salário Mensal Tech Corp',
    };
    allTransactions.push(salaryTx);
    checking.current_balance = calculateAccountBalance(checking, allTransactions);
    assert.strictEqual(checking.current_balance, 7000.0, 'Checking balance after salary: 7000.00');

    // -------------------------------------------------------------
    // Step 3: Fixed expenses paid on the 6th (Rent R$ 2.000,00, Light R$ 250,00)
    // -------------------------------------------------------------
    const rentTx: Transaction = {
      id: 'tx-rent-nov',
      account_id: checking.id,
      type: 'expense',
      amount: 2000.0,
      competence_date: '2026-11-06',
      settlement_date: '2026-11-06',
      status: 'completed',
      description: 'Aluguel Apartamento',
    };
    const lightTx: Transaction = {
      id: 'tx-light-nov',
      account_id: checking.id,
      type: 'expense',
      amount: 250.0,
      competence_date: '2026-11-06',
      settlement_date: '2026-11-06',
      status: 'completed',
      description: 'Conta de Energia Elétrica',
    };
    allTransactions.push(rentTx, lightTx);
    checking.current_balance = calculateAccountBalance(checking, allTransactions);
    assert.strictEqual(checking.current_balance, 4750.0, 'Checking balance after bills: 4750.00');

    // -------------------------------------------------------------
    // Step 4: Transfer R$ 1.500,00 to Savings (Neutral Transfer)
    // -------------------------------------------------------------
    const transferResult = executeNeutralTransfer(
      checking,
      savings,
      1500.0,
      '2026-11-07',
      'Aporte Reserva de Emergência'
    );
    checking = transferResult.updatedSource;
    savings = transferResult.updatedDest;
    allTransactions.push(transferResult.sourceTx, transferResult.destTx);

    assert.strictEqual(checking.current_balance, 3250.0);
    assert.strictEqual(savings.current_balance, 6500.0);
    assert.strictEqual(calculateNetWorth([checking, savings]), 9750.0, 'Net worth must be conserved at 9750.00');

    // -------------------------------------------------------------
    // Step 5: Credit card purchases (Supermarket R$ 400,00, Pharmacy R$ 120,00) before closing day
    // -------------------------------------------------------------
    const ccMarketTx: Transaction = {
      id: 'tx-cc-market',
      account_id: checking.id,
      type: 'credit_card_expense',
      amount: 400.0,
      competence_date: '2026-11-08',
      status: 'completed',
      description: 'Supermercado Pão de Açúcar',
      invoice_id: `inv-${card.id}-2026-11`,
    };
    const ccPharmacyTx: Transaction = {
      id: 'tx-cc-pharmacy',
      account_id: checking.id,
      type: 'credit_card_expense',
      amount: 120.0,
      competence_date: '2026-11-09',
      status: 'completed',
      description: 'Drogaria São Paulo',
      invoice_id: `inv-${card.id}-2026-11`,
    };
    allTransactions.push(ccMarketTx, ccPharmacyTx);

    // -------------------------------------------------------------
    // Step 6: Installment purchase on CC on the 10th (Laptop R$ 3.000 in 6x R$ 500)
    // -------------------------------------------------------------
    const installmentData = generateInstallments(
      card,
      3000.0,
      6,
      '2026-11-10',
      'Notebook Dell XPS'
    );
    allTransactions.push(...installmentData.installments);

    // Installment 1 enters Nov 2026 invoice (R$ 500.00). Remaining 5 enter Dec, Jan, Feb, Mar, Apr.
    assert.strictEqual(installmentData.installments[0].invoice_id, `inv-${card.id}-2026-11`);
    assert.strictEqual(installmentData.installments[0].amount, 500.0);

    // -------------------------------------------------------------
    // Step 7: November Invoice Closes on the 15th
    // Total Nov Invoice = 400 (Market) + 120 (Pharmacy) + 500 (Laptop 1/6) = 1.020,00
    // -------------------------------------------------------------
    const novInvoice: CreditCardInvoice = {
      id: `inv-${card.id}-2026-11`,
      card_id: card.id,
      reference_month: '2026-11',
      closing_date: '2026-11-15',
      due_date: '2026-11-22',
      total_amount: 1020.0,
      paid_amount: 0.0,
      status: 'closed',
    };

    // Calculate available limit before payment:
    // Unbilled installments (5 x 500 = 2500) + Nov Invoice (1020) = 3520 committed
    // Card limit = 8000 - 3520 = 4480.00
    const decInvoice: CreditCardInvoice = {
      id: `inv-${card.id}-2026-12`,
      card_id: card.id,
      reference_month: '2026-12',
      closing_date: '2026-12-15',
      due_date: '2026-12-22',
      total_amount: 2500.0, // remaining installments
      paid_amount: 0.0,
      status: 'open',
    };

    const limitBeforePayment = calculateAvailableCreditLimit(card, [novInvoice, decInvoice]);
    assert.strictEqual(limitBeforePayment, 4480.0, 'Available limit before payment: 8000 - 3520 = 4480.00');

    // -------------------------------------------------------------
    // Step 8: Purchase on the 16th (after closing day) rolls into December invoice
    // -------------------------------------------------------------
    const bestDayCycle = determineInvoiceCycle(card, '2026-11-16');
    assert.strictEqual(bestDayCycle.referenceMonth, '2026-12', 'Purchase after day 15 rolls to Dec invoice');

    // -------------------------------------------------------------
    // Step 9: Invoice payment on due date (the 22nd) for R$ 1.020,00 from Checking
    // -------------------------------------------------------------
    const paymentResult = payCreditCardInvoice(
      checking,
      novInvoice,
      card,
      '2026-11-22'
    );
    checking = paymentResult.updatedAccount;
    allTransactions.push(paymentResult.paymentTx);

    assert.strictEqual(checking.current_balance, 2230.0, 'Checking balance after payment: 3250 - 1020 = 2230.00');
    assert.strictEqual(paymentResult.updatedInvoice.status, 'paid');

    // -------------------------------------------------------------
    // Step 10: Import Bank OFX Statement & Verify Zero Duplication
    // -------------------------------------------------------------
    const incomingBankStatement: DeduplicationCandidate[] = [
      {
        account_id: checking.id,
        external_id: 'FITID-BANK-SALARY-NOV',
        date: '2026-11-05',
        amount: 6000.0,
        description: 'TED SALARIO TECH CORP',
      },
      {
        account_id: checking.id,
        external_id: 'FITID-BANK-RENT-NOV',
        date: '2026-11-06',
        amount: 2000.0,
        description: 'PAGTO ALUGUEL APARTAMENTO',
      },
      {
        account_id: checking.id,
        external_id: 'FITID-BANK-INVOICE-NOV',
        date: '2026-11-22',
        amount: 1020.0,
        description: 'DEB AUT FATURA NUBANK',
      },
    ];

    const existingCandidates: DeduplicationCandidate[] = allTransactions.map((t) => ({
      id: t.id,
      account_id: t.account_id,
      external_id: t.external_id,
      date: t.competence_date,
      amount: t.amount,
      description: t.description,
    }));

    for (const bankTx of incomingBankStatement) {
      const resolution = DeduplicationEngine.evaluateTransaction(bankTx, existingCandidates);
      // All 3 bank statement entries match the existing records via Level 3 Fuzzy Reconciliation!
      assert.strictEqual(
        resolution.action,
        'RECONCILE_SUGGESTED',
        `Bank entry "${bankTx.description}" must reconcile with existing manual record`
      );
    }

    // -------------------------------------------------------------
    // Step 11: Final Integrity & Accounting Invariant Audit
    // -------------------------------------------------------------
    // 1. Account Balances
    assert.strictEqual(checking.current_balance, 2230.0);
    assert.strictEqual(savings.current_balance, 6500.0);

    // 2. Total Net Worth
    const finalNetWorth = calculateNetWorth([checking, savings]);
    assert.strictEqual(finalNetWorth, 8730.0, 'Net worth must equal 2230 + 6500 = 8730.00');

    // 3. Monthly P&L (Resultado Mensal do Exercício)
    const pnlNov = computeMonthlyPnL(allTransactions, '2026-11');
    assert.strictEqual(pnlNov.totalIncome, 6000.0, 'Income must strictly equal salary 6000.00');
    // Total expense: Rent (2000) + Light (250) + CC Market (400) + CC Pharmacy (120) + CC Laptop 1/6 (500) = 3270.00
    // Notice: Invoice payment (1020) and Transfers (1500) are strictly EXCLUDED!
    assert.strictEqual(
      pnlNov.totalExpense,
      3270.0,
      'Total expense must strictly equal 3270.00 without invoice payment or transfer duplication'
    );
    assert.strictEqual(
      pnlNov.netResult,
      2730.0,
      'Net result must equal 6000 - 3270 = 2730.00'
    );

    // Accounting sanity check:
    // Final Net Worth (8730) - Initial Net Worth (6000) = Delta Net Worth (+2730.00)
    // Exactly matches Monthly Net Result (+2730.00)!
    assert.strictEqual(
      finalNetWorth - initialNetWorth,
      pnlNov.netResult,
      'Delta Net Worth must strictly equal Monthly P&L Net Result'
    );
  });
});
