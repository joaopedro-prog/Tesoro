import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyProjection,
  DEFAULT_JOAO_PEDRO_PLANNING_ITEMS,
  resolveEffectiveDay,
} from '../../src/lib/finance/planning.ts';

describe('Daily Income & Expense Projection Engine', () => {
  it('moves day 5 and day 20 to preceding Friday when falling on a weekend', () => {
    // December 2026: Dec 5 is Saturday -> Friday Dec 4; Dec 20 is Sunday -> Friday Dec 18
    assert.equal(resolveEffectiveDay(2026, 12, 5, 'business_before'), 4);
    assert.equal(resolveEffectiveDay(2026, 12, 20, 'business_before'), 18);

    // January 2027: Jan 5 is Tuesday -> 5; Jan 20 is Wednesday -> 20
    assert.equal(resolveEffectiveDay(2027, 1, 5, 'business_before'), 5);
    assert.equal(resolveEffectiveDay(2027, 1, 20, 'business_before'), 20);
  });

  it('places SESI salary on the last day of each month (31, 28, 30)', () => {
    assert.equal(resolveEffectiveDay(2026, 12, 31, 'last_day'), 31);
    assert.equal(resolveEffectiveDay(2027, 2, 31, 'last_day'), 28);
    assert.equal(resolveEffectiveDay(2027, 4, 31, 'last_day'), 30);
  });

  it('computes exact daily projection totals for Joao Pedro rules in Dec 2026', () => {
    const result = buildDailyProjection('2026-12', DEFAULT_JOAO_PEDRO_PLANNING_ITEMS, {
      initialBalance: 0,
      includeVA: true,
    });

    // Total income = 1329.78 + 1000 + 1454.63 + 1620 = 5404.41
    assert.equal(result.totalIncome, 5404.41);
    // Total expense = 1800 + 1331.89 + 200 + 375 + 85 + 300 + 54.90 + 450.43 + 115 + 64 + 300 = 5076.22
    assert.equal(result.totalExpense, 5076.22);
    assert.equal(result.endingBalance, 328.19);

    // Dec 5 2026 is Saturday, so VW 1329.78 falls on Dec 4 alongside Casamento (-1800)
    const dec4 = result.days.find((d) => d.day === 4)!;
    assert.equal(dec4.dayIncome, 1329.78);
    assert.equal(dec4.dayExpense, 1800);
    assert.equal(dec4.projectedBalance, -470.22);

    // Dec 20 2026 is Sunday, so VW 1454.63 falls on Dec 18
    const dec18 = result.days.find((d) => d.day === 18)!;
    assert.equal(dec18.dayIncome, 1454.63);

    // Dec 31 has SESI 1620
    const dec31 = result.days.find((d) => d.day === 31)!;
    assert.equal(dec31.dayIncome, 1620);
  });

  it('automatically drops Canal installment after 2027-01', () => {
    const feb2027 = buildDailyProjection('2027-02', DEFAULT_JOAO_PEDRO_PLANNING_ITEMS);
    const hasCanal = feb2027.days.some((d) =>
      d.expenses.some((e) => e.id === 'plan-exp-canal')
    );
    assert.equal(hasCanal, false);
  });
});
