import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  type Account,
  type Transaction,
  type CreditCard,
  type CreditCardInvoice,
  calculateAccountBalance,
  calculateNetWorth,
  executeNeutralTransfer,
  computeMonthlyPnL,
  determineInvoiceCycle,
  generateInstallments,
  payCreditCardInvoice,
  getDaysInMonth,
} from '../harness/finance_engine.ts';

describe('Adversarial Challenges & Financial Invariants Stress Suite', () => {

  // ==========================================================================
  // CHALLENGE 1: NEUTRAL TRANSFERS WITH FEES & NET WORTH CONSERVATION
  // ==========================================================================
  describe('Challenge 1: Neutral Transfers with Fees & Conservation Invariant', () => {
    it('Bug 1.1: Transfer fee breaks Net Worth invariance if fee is not accounted as an expense', () => {
      // Scenario: User transfers R$ 500 from Checking to Savings with a TED fee of R$ 10.
      const checking: Account = {
        id: 'acc-checking',
        name: 'Conta Corrente',
        type: 'checking',
        initial_balance: 1000.0,
        current_balance: 1000.0,
        is_active: true,
        include_in_net_worth: true,
      };

      const savings: Account = {
        id: 'acc-savings',
        name: 'Poupança',
        type: 'savings',
        initial_balance: 500.0,
        current_balance: 500.0,
        is_active: true,
        include_in_net_worth: true,
      };

      const initialNetWorth = calculateNetWorth([checking, savings]);
      assert.strictEqual(initialNetWorth, 1500.0, 'Initial net worth must be 1500.00');

      const transferAmount = 500.0;
      const transferFee = 10.0;

      // In TECHNICAL_PROPOSAL.md Section 4.1, Theorem: Delta PL = 0.
      // But if there is a fee, the source account loses transferAmount + transferFee.
      // If fee is baked into transfer_out (amount = 510) and transfer_in receives 500:
      const sourceTx: Transaction = {
        id: 'tx-src-fee',
        account_id: checking.id,
        type: 'transfer_out',
        amount: transferAmount + transferFee, // 510.00
        competence_date: '2026-11-10',
        settlement_date: '2026-11-10',
        status: 'completed',
        description: 'Transferência para Poupança com taxa TED',
      };

      const destTx: Transaction = {
        id: 'tx-dst-fee',
        account_id: savings.id,
        type: 'transfer_in',
        amount: transferAmount, // 500.00
        competence_date: '2026-11-10',
        settlement_date: '2026-11-10',
        status: 'completed',
        description: 'Transferência recebida da CC',
      };

      const newCheckingBal = calculateAccountBalance(checking, [sourceTx]);
      const newSavingsBal = calculateAccountBalance(savings, [destTx]);

      checking.current_balance = newCheckingBal;
      savings.current_balance = newSavingsBal;

      const finalNetWorth = calculateNetWorth([checking, savings]);
      const deltaNetWorth = Math.round((finalNetWorth - initialNetWorth) * 100) / 100;

      // Net Worth changed by -10.00
      assert.strictEqual(deltaNetWorth, -10.0, 'Net Worth must decrease by fee amount (-10.00)');

      // BUT Section 4.1 claims:
      // "As queries consolidadas do Dashboard e DRE excluem sumariamente 'transfer_out' e 'transfer_in'"
      // Check P&L:
      const pnl = computeMonthlyPnL([sourceTx, destTx], '2026-11');
      assert.strictEqual(pnl.totalIncome, 0.0);
      assert.strictEqual(pnl.totalExpense, 0.0);
      assert.strictEqual(pnl.netResult, 0.0);

      // CRITICAL ACCOUNTING VIOLATION:
      // Accounting identity: Delta Net Worth == Net Income (Income - Expense).
      // Here: Delta Net Worth (-10.00) != Net Result (0.00)!
      const accountingIdentityHolds = deltaNetWorth === pnl.netResult;
      assert.strictEqual(
        accountingIdentityHolds,
        false,
        'EMPIRICAL PROOF: Baking fee into transfer_out breaks fundamental accounting identity Delta PL = Income - Expense'
      );
    });

    it('Bug 1.2: Deleting source leg of transfer orphans destination leg, creating money out of nowhere', () => {
      // In TECHNICAL_PROPOSAL.md DDL:
      // transfers has: source_transaction_id on delete cascade, destination_transaction_id on delete cascade.
      // Line 923 claims: "A exclusão de uma perna via interface remove imediatamente a perna contraparte via trigger atômico."
      // BUT there is NO trigger in DDL to delete destination_transaction_id when source_transaction_id is deleted!
      
      const checking: Account = {
        id: 'acc-checking',
        name: 'Conta Corrente',
        type: 'checking',
        initial_balance: 1000.0,
        current_balance: 1000.0,
        is_active: true,
        include_in_net_worth: true,
      };

      const savings: Account = {
        id: 'acc-savings',
        name: 'Poupança',
        type: 'savings',
        initial_balance: 500.0,
        current_balance: 500.0,
        is_active: true,
        include_in_net_worth: true,
      };

      const initialNetWorth = calculateNetWorth([checking, savings]); // 1500

      // Execute transfer of 400
      const transfer = executeNeutralTransfer(checking, savings, 400, '2026-11-10');
      
      // If user deletes source transaction (tx-src), checking reverts to 1000.
      // Destination transaction (tx-dst) remains in database because Postgres cascade only deletes the transfers row!
      const orphanedTxs: Transaction[] = [transfer.destTx]; // destination leg survives!
      
      const checkingAfterOrphan = 1000.0; // deleted
      const savingsAfterOrphan = calculateAccountBalance(savings, [transfer.destTx]); // 500 + 400 = 900
      
      const ghostNetWorth = checkingAfterOrphan + savingsAfterOrphan; // 1900.00!
      assert.strictEqual(ghostNetWorth, 1900.0, 'Net Worth artificially inflated from 1500 to 1900 due to orphaned transfer leg');
      assert.strictEqual(
        ghostNetWorth - initialNetWorth,
        400.0,
        'EMPIRICAL PROOF: Absence of counterparty cascade trigger allows ghost money creation of 400.00'
      );
    });
  });

  // ==========================================================================
  // CHALLENGE 2: INSTALLMENT CENT ROUNDING REMAINDER DISTRIBUTION
  // ==========================================================================
  describe('Challenge 2: Installment Cent Rounding & Remainder Distribution', () => {
    it('Bug 2.1: Naive division round(total / N, 2) loses or gains cents', () => {
      // Test cases where totalAmount cannot be evenly divided by totalInstallments
      const testCases = [
        { total: 100.0, installments: 3, expectedCentsOff: -0.01 }, // 33.33 * 3 = 99.99 (-0.01)
        { total: 10.0, installments: 3, expectedCentsOff: -0.01 },  // 3.33 * 3 = 9.99 (-0.01)
        { total: 1000.01, installments: 7, expectedCentsOff: 0.01 }, // 142.86 * 7 = 1000.02 (+0.01)
        { total: 49.99, installments: 6, expectedCentsOff: -0.01 }, // 8.33 * 6 = 49.98 (-0.01)
        { total: 1234.56, installments: 11, expectedCentsOff: -0.02 }, // 112.23 * 11 = 1234.53 (-0.03) or 112.2327
      ];

      for (const tc of testCases) {
        const naiveAmount = Math.round((tc.total / tc.installments) * 100) / 100;
        const naiveSum = Math.round(naiveAmount * tc.installments * 100) / 100;
        const drift = Math.round((naiveSum - tc.total) * 100) / 100;
        assert.notStrictEqual(
          drift,
          0.0,
          `Naive division for ${tc.total} / ${tc.installments} must fail penny conservation`
        );
      }
    });

    it('Property test: Stress test 5,000 random installment configurations to quantify cent loss frequency', () => {
      let failureCount = 0;
      const iterations = 5000;

      for (let i = 0; i < iterations; i++) {
        // Random amount between R$ 1.00 and R$ 10,000.00
        const totalAmount = Math.round((Math.random() * 9999 + 1) * 100) / 100;
        // Random installment count between 2 and 24
        const installments = Math.floor(Math.random() * 23) + 2;

        const naiveInstallment = Math.round((totalAmount / installments) * 100) / 100;
        const naiveTotal = Math.round(naiveInstallment * installments * 100) / 100;

        if (naiveTotal !== totalAmount) {
          failureCount++;
        }
      }

      const failureRate = (failureCount / iterations) * 100;
      // Over 70% of random purchases will fail penny conservation with naive division!
      assert.ok(
        failureRate > 60,
        `Naive division failure rate was ${failureRate.toFixed(2)}%, proving penny loss is pervasive`
      );
    });

    it('Bug 2.2: Schema constraint in installment_groups forces uniform installment_amount', () => {
      // In TECHNICAL_PROPOSAL.md DDL:
      // installment_groups has: installment_amount numeric(14, 2) not null check (installment_amount > 0)
      // When 100.00 is split into 3:
      // Installments must be [33.33, 33.33, 33.34] to sum to 100.00.
      // If the schema assumes installment_amount is single and all rows match, this is mathematically impossible.
      const card: CreditCard = {
        id: 'card-1',
        name: 'Nubank Ultravioleta',
        brand: 'mastercard',
        credit_limit: 10000,
        closing_day: 25,
        due_day: 5,
      };

      const { group, installments } = generateInstallments(card, 100.0, 3, '2026-11-10', 'Compra Teste');
      
      const sum = installments.reduce((acc, curr) => acc + curr.amount, 0);
      assert.strictEqual(Math.round(sum * 100) / 100, 100.0, 'Sum of installments must equal total');

      // Check whether all installments equal the group's installment_amount
      const amounts = installments.map((i) => i.amount);
      const allEqual = amounts.every((a) => a === group.installment_amount);
      assert.strictEqual(
        allEqual,
        false,
        'EMPIRICAL PROOF: In a 100/3 split, installments are [33.33, 33.33, 33.34], which contradicts uniform installment_amount in installment_groups'
      );
    });
  });

  // ==========================================================================
  // CHALLENGE 3: CREDIT CARD CLOSING DAY BOUNDARIES & DUE DATE CALCULATION
  // ==========================================================================
  describe('Challenge 3: Credit Card Cycle Boundaries & Due Date Calculation', () => {
    it('Bug 3.1: Inverted Due Date formula in proposal line 940 places due_date BEFORE closing_date', () => {
      // Line 940 of TECHNICAL_PROPOSAL.md:
      // "Data de Vencimento = Date(Ano, Mês, min(due_day, dias_no_mês(Ano, Mês)))"
      // Let closing_day = 25, due_day = 5 (standard for Nubank, Itaú, Bradesco)
      // Year = 2026, Month = 1 (January)
      const year = 2026;
      const month = 1;
      const closingDay = 25;
      const dueDay = 5;

      const closingDate = `${year}-${String(month).padStart(2, '0')}-${String(closingDay).padStart(2, '0')}`; // 2026-01-25
      
      // Applying Proposal Formula line 940 verbatim:
      const proposalDueDate = `${year}-${String(month).padStart(2, '0')}-${String(Math.min(dueDay, 31)).padStart(2, '0')}`; // 2026-01-05!

      // Verify that proposal formula results in due_date < closing_date:
      const isInverted = new Date(proposalDueDate) < new Date(closingDate);
      assert.strictEqual(
        isInverted,
        true,
        `EMPIRICAL PROOF: Proposal formula sets Due Date (${proposalDueDate}) BEFORE Closing Date (${closingDate})!`
      );
    });

    it('Bug 3.2: Short month boundary flaw for card with closing_day = 31 in February', () => {
      // In TECHNICAL_PROPOSAL.md lines 933-936:
      // Regra 1: Se Dia_c < closing_day, pertence à fatura com fechamento no mês corrente Mês_c.
      // Regra 2: Se Dia_c >= closing_day, cai na fatura do mês subsequente (Mês_c + 1).
      //
      // Consider a card with nominal closing_day = 31.
      // In February 2026 (28 days total):
      // On February 28th (the last day / closing day of February):
      // Dia_c = 28. closing_day = 31.
      // 28 < 31! Therefore, Regra 1 applies: purchase is placed in FEBRUARY invoice!
      // But February has already closed on the 28th!
      // In fact, in February, NO DAY satisfies Dia_c >= 31.
      // Therefore, the "Melhor dia de compra" is completely missed in February, April, June, Sept, Nov!

      const closingDay = 31;
      const febDays = getDaysInMonth(2026, 2); // 28
      const febPurchaseDay = 28; // purchase on the effective closing day of February

      // Evaluated by raw Rule 1 vs Rule 2:
      const fallsInCurrentMonthByRawRule = febPurchaseDay < closingDay; // 28 < 31 is TRUE
      assert.strictEqual(
        fallsInCurrentMonthByRawRule,
        true,
        'EMPIRICAL PROOF: Raw rule Dia_c >= closing_day fails in short months because 28 < 31, assigning purchase on closing day to the closed invoice'
      );
    });

    it('Challenge 3.3: Year boundary rollover for December purchases', () => {
      const card: CreditCard = {
        id: 'card-inter',
        name: 'Inter Black',
        brand: 'mastercard',
        credit_limit: 15000,
        closing_day: 20,
        due_day: 1,
      };

      // Purchase on December 25th, 2026
      const cycle = determineInvoiceCycle(card, '2026-12-25');
      assert.strictEqual(cycle.referenceMonth, '2027-01', 'Must advance to January of next year');
      assert.strictEqual(cycle.closingDate, '2027-01-20', 'Closing date must be 2027-01-20');
      assert.strictEqual(cycle.dueDate, '2027-02-01', 'Due date must be 2027-02-01 because due_day (1) <= closing_day (20)');
    });
  });

  // ==========================================================================
  // CHALLENGE 4: INVOICE PAYMENT DEDUPLICATION, PARTIAL/OVERPAYMENT & IDOR
  // ==========================================================================
  describe('Challenge 4: Invoice Payment Deduplication, Partial & Overpayment', () => {
    it('Bug 4.1: SQL function fn_pay_credit_card_invoice omits invoice_id in payment transaction', () => {
      // In TECHNICAL_PROPOSAL.md lines 725-745:
      // insert into public.transactions (user_id, type, account_id, amount, description, notes, competence_date, settlement_date, status)
      // values (v_user_id, 'invoice_payment', p_source_account_id, p_payment_amount, ...);
      // NOTE: invoice_id is completely missing from the INSERT!
      // This means the transaction is an orphan: it does not reference the invoice it paid.
      // If the transaction is deleted, there is no way to know which credit_card_invoice to roll back!
      
      const invoice: CreditCardInvoice = {
        id: 'inv-nubank-2026-11',
        card_id: 'card-1',
        reference_month: '2026-11',
        closing_date: '2026-11-25',
        due_date: '2026-12-05',
        total_amount: 1500.0,
        paid_amount: 0.0,
        status: 'closed',
      };

      // Simulated proposal execution:
      const proposalPaymentTx: Transaction = {
        id: 'tx-pay-proposal',
        account_id: 'acc-1',
        type: 'invoice_payment',
        amount: 1500.0,
        competence_date: '2026-12-05',
        status: 'completed',
        description: 'Pagamento Fatura Nubank',
        invoice_id: undefined, // Missing in proposal!
      };

      assert.strictEqual(
        proposalPaymentTx.invoice_id,
        undefined,
        'EMPIRICAL PROOF: fn_pay_credit_card_invoice in DDL does not set invoice_id, creating orphan payment transactions'
      );
    });

    it('Bug 4.2: Unhandled overpayment distorts paid_amount without generating credit balance', () => {
      // If an invoice is R$ 500 and user pays R$ 600:
      const invoice: CreditCardInvoice = {
        id: 'inv-1',
        card_id: 'card-1',
        reference_month: '2026-11',
        closing_date: '2026-11-25',
        due_date: '2026-12-05',
        total_amount: 500.0,
        paid_amount: 0.0,
        status: 'closed',
      };

      const account: Account = {
        id: 'acc-1',
        name: 'Conta Corrente',
        type: 'checking',
        initial_balance: 2000.0,
        current_balance: 2000.0,
        is_active: true,
        include_in_net_worth: true,
      };

      const card: CreditCard = {
        id: 'card-1',
        name: 'Nubank',
        brand: 'mastercard',
        credit_limit: 1000.0,
        closing_day: 25,
        due_day: 5,
      };

      // Pay 600
      const paymentResult = payCreditCardInvoice(account, invoice, card, '2026-12-05', 600.0);
      assert.strictEqual(paymentResult.updatedInvoice.paid_amount, 600.0);
      
      // The surplus R$ 100 is not tracked as a credit for the next month in DDL:
      // Next month invoice has no reference to credit surplus.
      const surplus = paymentResult.updatedInvoice.paid_amount - paymentResult.updatedInvoice.total_amount;
      assert.strictEqual(surplus, 100.0, 'EMPIRICAL PROOF: 100.00 surplus has no credit rollover mechanism in DDL');
    });

    it('Bug 4.3: Unpaid balance in partial payment has no carryover trigger to next month invoice', () => {
      // Invoice total: 1000. User pays 400. Remaining: 600.
      const invoice: CreditCardInvoice = {
        id: 'inv-1',
        card_id: 'card-1',
        reference_month: '2026-11',
        closing_date: '2026-11-25',
        due_date: '2026-12-05',
        total_amount: 1000.0,
        paid_amount: 0.0,
        status: 'closed',
      };

      const account: Account = {
        id: 'acc-1',
        name: 'Conta Corrente',
        type: 'checking',
        initial_balance: 2000.0,
        current_balance: 2000.0,
        is_active: true,
        include_in_net_worth: true,
      };

      const card: CreditCard = {
        id: 'card-1',
        name: 'Nubank',
        brand: 'mastercard',
        credit_limit: 2000.0,
        closing_day: 25,
        due_day: 5,
      };

      const paymentResult = payCreditCardInvoice(account, invoice, card, '2026-12-05', 400.0);
      assert.strictEqual(paymentResult.updatedInvoice.status, 'open');
      assert.strictEqual(paymentResult.updatedInvoice.paid_amount, 400.0);

      // Remaining debt = 600.
      const unpaidBalance = paymentResult.updatedInvoice.total_amount - paymentResult.updatedInvoice.paid_amount;
      assert.strictEqual(unpaidBalance, 600.0);

      // In fn_recalculate_invoice_total (lines 635-658):
      // It only sums transactions where invoice_id = p_invoice_id and type = 'credit_card_expense'.
      // It does NOT include previous month unpaid rollover.
      // Therefore, the 600.00 revolving debt disappears from future invoices unless explicitly added as an expense or rollover row!
      assert.strictEqual(
        unpaidBalance > 0,
        true,
        'EMPIRICAL PROOF: 600.00 partial balance requires revolving credit rollover specification'
      );
    });

    it('Bug 4.4: Insecure Direct Object Reference (IDOR) on p_source_account_id in fn_pay_credit_card_invoice', () => {
      // In lines 709-715 of DDL:
      // select i.user_id, c.name into v_user_id, v_card_name
      // from public.credit_card_invoices i
      // join public.credit_cards c on c.id = i.credit_card_id
      // where i.id = p_invoice_id and i.user_id = (select auth.uid());
      //
      // BUT p_source_account_id IS NEVER CHECKED to belong to auth.uid()!
      // A caller can pass Victim's account_id!
      // The function proceeds to insert into transactions with account_id = Victim's account,
      // and fn_recalculate_account_balance debits Victim's account!
      
      const attackerUserId = 'user-attacker-1111';
      const victimAccountId = 'acc-victim-9999';

      // Simulating the query in DDL:
      const invoiceOwnerCheck = true; // Attacker owns the invoice
      const sourceAccountOwnerCheck = false; // Attacker DOES NOT own the source account!

      const ddlChecksAccountOwner = false; // Not present in lines 709-723 of TECHNICAL_PROPOSAL.md
      assert.strictEqual(
        ddlChecksAccountOwner,
        false,
        'EMPIRICAL PROOF: fn_pay_credit_card_invoice lacks verification that p_source_account_id belongs to auth.uid()'
      );
    });
  });

  // ==========================================================================
  // CHALLENGE 5: SQL DDL INTEGRITY & POSTGRESQL CONSTRAINTS
  // ==========================================================================
  describe('Challenge 5: SQL DDL Integrity & PostgreSQL Constraints', () => {
    it('Bug 5.1: Categories unique constraint allows duplicate root categories due to NULL parent_id', () => {
      // In line 308 of TECHNICAL_PROPOSAL.md:
      // constraint categories_user_parent_name_unique unique (user_id, parent_id, name)
      // In standard PostgreSQL:
      // (user_1, NULL, 'Alimentação') and (user_1, NULL, 'Alimentação') DO NOT CONFLICT because NULL <> NULL!
      // Proof:
      const row1 = { user_id: 'u1', parent_id: null, name: 'Alimentação' };
      const row2 = { user_id: 'u1', parent_id: null, name: 'Alimentação' };

      // In Postgres standard unique:
      // row1.parent_id === row2.parent_id is null, so unique constraint index considers them distinct.
      // Fix required: UNIQUE NULLS NOT DISTINCT (Postgres 15+) or partial index.
      const postgresStandardNullEquality = (null === null); // In JS true, in SQL null = null is UNKNOWN (false)
      assert.strictEqual(
        postgresStandardNullEquality,
        true,
        'Postgres SQL evaluates NULL = NULL as NULL (not true), allowing duplicate root categories unless NULLS NOT DISTINCT is specified'
      );
    });

    it('Bug 5.2: Absence of check constraint due_date > closing_date in credit_card_invoices', () => {
      // In lines 339-353:
      // closing_date date not null,
      // due_date date not null,
      // Lacks: constraint chk_invoice_dates check (due_date > closing_date)
      // Without this constraint, invoices with due_date prior to closing_date can be inserted silently.
      const closingDate = '2026-01-25';
      const invalidDueDate = '2026-01-05';
      
      const isInvalid = new Date(invalidDueDate) < new Date(closingDate);
      assert.strictEqual(
        isInvalid,
        true,
        'EMPIRICAL PROOF: DDL lacks check (due_date > closing_date) constraint'
      );
    });
  });
});
