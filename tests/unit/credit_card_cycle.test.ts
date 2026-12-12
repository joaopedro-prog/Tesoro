import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { CreditCard, CreditCardInvoice } from '../harness/finance_engine.ts';
import {
  determineInvoiceCycle,
  generateInstallments,
  calculateAvailableCreditLimit,
} from '../harness/finance_engine.ts';

describe('Credit Card Billing Cycles & Installments (Tiers 1 & 2)', () => {
  const sampleCard: CreditCard = {
    id: 'card-nubank',
    name: 'Nubank Ultravioleta',
    brand: 'Mastercard',
    credit_limit: 10000.0,
    closing_day: 20,
    due_day: 27,
  };

  // -------------------------------------------------------------
  // TIER 1: FEATURE COVERAGE
  // -------------------------------------------------------------

  it('Tier 1: purchase before closing day belongs to current month invoice', () => {
    // Card closes on day 20. Purchase on Nov 15 belongs to Nov invoice.
    const cycle = determineInvoiceCycle(sampleCard, '2026-11-15');

    assert.strictEqual(cycle.referenceMonth, '2026-11', 'Reference month must be 2026-11');
    assert.strictEqual(cycle.closingDate, '2026-11-20', 'Closing date must be 2026-11-20');
    assert.strictEqual(cycle.dueDate, '2026-11-27', 'Due date must be 2026-11-27');
    assert.strictEqual(cycle.isBestDayPurchase, false);
  });

  it('Tier 1: purchase on closing day (best purchase day) rolls over to next month invoice', () => {
    // Card closes on day 20. Purchase on Nov 20 is best purchase day, rolls to Dec invoice!
    const cycle = determineInvoiceCycle(sampleCard, '2026-11-20');

    assert.strictEqual(cycle.referenceMonth, '2026-12', 'Reference month must roll over to 2026-12');
    assert.strictEqual(cycle.closingDate, '2026-12-20', 'Closing date must be Dec 20');
    assert.strictEqual(cycle.dueDate, '2026-12-27', 'Due date must be Dec 27');
    assert.strictEqual(cycle.isBestDayPurchase, true, 'Purchase on closing day is best day');
  });

  it('Tier 1: purchase after closing day belongs to next month invoice', () => {
    // Card closes on day 20. Purchase on Nov 25 belongs to Dec invoice.
    const cycle = determineInvoiceCycle(sampleCard, '2026-11-25');

    assert.strictEqual(cycle.referenceMonth, '2026-12');
    assert.strictEqual(cycle.closingDate, '2026-12-20');
    assert.strictEqual(cycle.dueDate, '2026-12-27');
    assert.strictEqual(cycle.isBestDayPurchase, false);
  });

  it('Tier 1: installment purchase divides into N consecutive invoices with exact sum conservation', () => {
    // Purchase R$ 1.200,00 in 4 installments of R$ 300,00 starting before closing date
    const { group, installments } = generateInstallments(
      sampleCard,
      1200.0,
      4,
      '2026-11-10',
      'Notebook Dell Workstation'
    );

    assert.strictEqual(group.total_amount, 1200.0);
    assert.strictEqual(group.total_installments, 4);
    assert.strictEqual(installments.length, 4, 'Must generate exactly 4 transactions');

    // Expected invoices: Nov, Dec, Jan, Feb
    const expectedMonths = ['2026-11', '2026-12', '2027-01', '2027-02'];
    let runningSum = 0;

    installments.forEach((tx, idx) => {
      assert.strictEqual(tx.installment_number, idx + 1);
      assert.strictEqual(tx.amount, 300.0);
      assert.strictEqual(tx.invoice_id, `inv-${sampleCard.id}-${expectedMonths[idx]}`);
      assert.strictEqual(tx.competence_date, `${expectedMonths[idx]}-01`);
      runningSum += tx.amount;
    });

    assert.strictEqual(runningSum, 1200.0, 'Total sum of all installments must equal 1200.00');
  });

  it('Tier 1: available credit limit decreases by open and future unbilled invoices', () => {
    const openInvoices: CreditCardInvoice[] = [
      {
        id: 'inv-1',
        card_id: sampleCard.id,
        reference_month: '2026-11',
        closing_date: '2026-11-20',
        due_date: '2026-11-27',
        total_amount: 1500.0,
        paid_amount: 0.0,
        status: 'open',
      },
      {
        id: 'inv-2',
        card_id: sampleCard.id,
        reference_month: '2026-12',
        closing_date: '2026-12-20',
        due_date: '2026-12-27',
        total_amount: 800.0,
        paid_amount: 0.0,
        status: 'open',
      },
    ];

    const availableLimit = calculateAvailableCreditLimit(sampleCard, openInvoices);
    // Limit 10000 - 1500 - 800 = 7700
    assert.strictEqual(availableLimit, 7700.0, 'Available limit must be 7700.00');
  });

  // -------------------------------------------------------------
  // TIER 2: BOUNDARY & CORNER CASES
  // -------------------------------------------------------------

  it('Tier 2: odd installment division preserves exact cents (penny rounding invariant)', () => {
    // R$ 100.00 in 3 installments: 33.33, 33.33, 33.34
    const { installments } = generateInstallments(
      sampleCard,
      100.0,
      3,
      '2026-03-05',
      'Camisa Polo'
    );

    assert.strictEqual(installments.length, 3);
    assert.strictEqual(installments[0].amount, 33.33);
    assert.strictEqual(installments[1].amount, 33.33);
    assert.strictEqual(installments[2].amount, 33.34, 'Last installment must absorb the rounding remainder');

    const total = installments.reduce((acc, t) => acc + t.amount, 0);
    assert.strictEqual(Math.round(total * 100) / 100, 100.0, 'Sum must equal exactly 100.00');
  });

  it('Tier 2: February short month closing date adjustment (non-leap year)', () => {
    // Card with closing day 31. In Feb 2027 (28 days), closing date must adjust to Feb 28
    const cardEndMonth: CreditCard = {
      ...sampleCard,
      closing_day: 31,
      due_day: 10,
    };

    const cycle = determineInvoiceCycle(cardEndMonth, '2027-02-15');
    assert.strictEqual(cycle.referenceMonth, '2027-02');
    assert.strictEqual(cycle.closingDate, '2027-02-28', 'Closing date must adjust to Feb 28');
  });

  it('Tier 2: Leap year February 29 handling', () => {
    // 2028 is a leap year (Feb has 29 days)
    const cardEndMonth: CreditCard = {
      ...sampleCard,
      closing_day: 31,
      due_day: 10,
    };

    const cycle = determineInvoiceCycle(cardEndMonth, '2028-02-10');
    assert.strictEqual(cycle.referenceMonth, '2028-02');
    assert.strictEqual(cycle.closingDate, '2028-02-29', 'Closing date in leap year must adjust to Feb 29');
  });

  it('Tier 2: December rollover into next calendar year (M=12 -> M=1, Y+1)', () => {
    // Card closes on day 20. Purchase on Dec 22, 2026 rolls into Jan 2027 invoice.
    const cycle = determineInvoiceCycle(sampleCard, '2026-12-22');

    assert.strictEqual(cycle.referenceMonth, '2027-01');
    assert.strictEqual(cycle.closingDate, '2027-01-20');
    assert.strictEqual(cycle.dueDate, '2027-01-27');
  });

  it('Tier 2: single installment (N=1) edge case behaves like regular purchase', () => {
    const { group, installments } = generateInstallments(
      sampleCard,
      450.0,
      1,
      '2026-11-05',
      'Compra à vista no crédito'
    );

    assert.strictEqual(group.total_installments, 1);
    assert.strictEqual(installments.length, 1);
    assert.strictEqual(installments[0].installment_number, 1);
    assert.strictEqual(installments[0].amount, 450.0);
    assert.strictEqual(installments[0].invoice_id, `inv-${sampleCard.id}-2026-11`);
  });

  it('Tier 2: reject invalid installment params (<=0 installments or <=0 amount)', () => {
    assert.throws(
      () => generateInstallments(sampleCard, -100, 3, '2026-11-05', 'Erro'),
      /must be positive/
    );

    assert.throws(
      () => generateInstallments(sampleCard, 100, 0, '2026-11-05', 'Erro'),
      /at least 1/
    );
  });
});
