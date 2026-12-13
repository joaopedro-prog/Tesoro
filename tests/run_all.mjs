/**
 * Test Runner Entrypoint
 * Executes all unit and e2e test suites using Node.js built-in test runner.
 */
import { run } from 'node:test';
import { spec } from 'node:test/reporters';
import { resolve } from 'node:path';

const testFiles = [
  resolve('tests/unit/account_balance.test.ts'),
  resolve('tests/unit/credit_card_cycle.test.ts'),
  resolve('tests/unit/invoice_payment.test.ts'),
  resolve('tests/unit/parsers.test.ts'),
  resolve('tests/unit/deduplication.test.ts'),
  resolve('tests/unit/pluggy_integration.test.ts'),
  resolve('tests/unit/api_routes_integration.test.ts'),
  resolve('tests/unit/notifications_due.test.ts'),
  resolve('tests/unit/planning_projection.test.ts'),
  resolve('tests/unit/balance_adjustments.test.ts'),
  resolve('tests/e2e/monthly_lifecycle.test.ts'),
];

console.log('🚀 Running Meu Financeiro Synthetic Test Suites (Tiers 1-4)...\n');

run({
  files: testFiles,
})
  .on('test:fail', () => {
    process.exitCode = 1;
  })
  .compose(new spec())
  .pipe(process.stdout);
