import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { OFXParser } from '../harness/ofx_parser.ts';
import { CSVSniffer } from '../harness/csv_sniffer.ts';

const FIXTURES_DIR = join(process.cwd(), 'tests', 'fixtures');

describe('Statement Parsers: OFX & Brazilian CSV (Tiers 1 & 2)', () => {
  // -------------------------------------------------------------
  // TIER 1: FEATURE COVERAGE — OFX PARSER
  // -------------------------------------------------------------

  it('Tier 1: parses Nubank OFX SGML 1.x statement correctly', () => {
    const rawBuffer = readFileSync(join(FIXTURES_DIR, 'nubank_checking.ofx'));
    const statement = OFXParser.parse(rawBuffer);

    assert.strictEqual(statement.bankId, '260');
    assert.strictEqual(statement.accountId, '0001-9876543-2');
    assert.strictEqual(statement.accountType, 'CHECKING');
    assert.strictEqual(statement.currency, 'BRL');
    assert.strictEqual(statement.transactions.length, 4, 'Should parse 4 transactions');

    // Test transaction 1: Salary credit
    const tx1 = statement.transactions[0];
    assert.strictEqual(tx1.fitId, 'NU-20261105-001');
    assert.strictEqual(tx1.type, 'CREDIT');
    assert.strictEqual(tx1.amount, 5500.0);
    assert.strictEqual(tx1.date, '2026-11-05');
    assert.ok(tx1.memo.includes('SALARIO'));

    // Test transaction 4: Invoice payment debit
    const tx4 = statement.transactions[3];
    assert.strictEqual(tx4.fitId, 'NU-20261108-004');
    assert.strictEqual(tx4.type, 'DEBIT');
    assert.strictEqual(tx4.amount, -1200.0);
    assert.strictEqual(tx4.date, '2026-11-08');
  });

  it('Tier 1: parses Itaú OFX SGML 1.x with CP1252 charset tags', () => {
    const rawBuffer = readFileSync(join(FIXTURES_DIR, 'itau_checking.ofx'));
    const statement = OFXParser.parse(rawBuffer);

    assert.strictEqual(statement.bankId, '341');
    assert.strictEqual(statement.accountId, '56789-0');
    assert.strictEqual(statement.transactions.length, 3);

    const tx2 = statement.transactions[1];
    assert.strictEqual(tx2.fitId, '20261103341002');
    assert.strictEqual(tx2.type, 'CREDIT');
    assert.strictEqual(tx2.amount, 800.0);
    assert.strictEqual(tx2.name, 'TRANSF PIX RECEBIDA');
  });

  it('Tier 1: parses Bradesco Credit Card XML 2.x closed-tag OFX statement', () => {
    const rawBuffer = readFileSync(join(FIXTURES_DIR, 'bradesco_cc.ofx'));
    const statement = OFXParser.parse(rawBuffer);

    assert.strictEqual(statement.transactions.length, 3);
    assert.strictEqual(statement.currency, 'BRL');

    const tx1 = statement.transactions[0];
    assert.strictEqual(tx1.fitId, 'BRAD-CC-20261018-01');
    assert.strictEqual(tx1.type, 'DEBIT');
    assert.strictEqual(tx1.amount, -320.0);
    assert.strictEqual(tx1.name, 'RESTAURANTE MOCOTO');

    const tx3 = statement.transactions[2]; // Refund credit
    assert.strictEqual(tx3.type, 'CREDIT');
    assert.strictEqual(tx3.amount, 50.0);
  });

  // -------------------------------------------------------------
  // TIER 1: FEATURE COVERAGE — CSV SNIFFER
  // -------------------------------------------------------------

  it('Tier 1: sniffs comma delimiter and parses Nubank Account CSV', () => {
    const rawContent = readFileSync(join(FIXTURES_DIR, 'nubank_account.csv'), 'utf-8');
    const statement = CSVSniffer.parse(rawContent);

    assert.strictEqual(statement.delimiter, ',');
    assert.strictEqual(statement.hasHeaders, true);
    assert.strictEqual(statement.transactions.length, 5);

    const tx1 = statement.transactions[0];
    assert.strictEqual(tx1.date, '2026-11-01');
    assert.strictEqual(tx1.amount, 3500.0);
    assert.ok(tx1.description.includes('Salário'));

    const tx2 = statement.transactions[1];
    assert.strictEqual(tx2.date, '2026-11-02');
    assert.strictEqual(tx2.amount, -120.5);
  });

  it('Tier 1: sniffs semicolon delimiter and parses Brazilian number format (1.234,56) from Itaú CSV', () => {
    const rawContent = readFileSync(join(FIXTURES_DIR, 'itau_statement.csv'), 'utf-8');
    const statement = CSVSniffer.parse(rawContent);

    assert.strictEqual(statement.delimiter, ';');
    assert.strictEqual(statement.transactions.length, 5);

    // First line: '1.500,00' -> 1500.00
    const tx1 = statement.transactions[0];
    assert.strictEqual(tx1.amount, 1500.0);
    assert.strictEqual(tx1.date, '2026-11-01');

    // Second line: '-245,80' -> -245.80
    const tx2 = statement.transactions[1];
    assert.strictEqual(tx2.amount, -245.8);
  });

  // -------------------------------------------------------------
  // TIER 2: BOUNDARY & CORNER CASES
  // -------------------------------------------------------------

  it('Tier 2: handles empty OFX statement without crashing', () => {
    const rawBuffer = readFileSync(join(FIXTURES_DIR, 'empty.ofx'));
    const statement = OFXParser.parse(rawBuffer);

    assert.strictEqual(statement.bankId, '260');
    assert.strictEqual(statement.transactions.length, 0, 'Empty statement must yield 0 transactions');
  });

  it('Tier 2: handles corrupted OFX statement gracefully discarding invalid blocks', () => {
    const rawBuffer = readFileSync(join(FIXTURES_DIR, 'corrupted.ofx'));
    const statement = OFXParser.parse(rawBuffer);

    // Both corrupted blocks have invalid dates / missing FITID, so valid transactions = 0
    assert.strictEqual(statement.transactions.length, 0);
  });

  it('Tier 2: Bradesco CSV with metadata top rows and separate Credito/Debito columns', () => {
    const rawContent = readFileSync(join(FIXTURES_DIR, 'bradesco_statement.csv'), 'utf-8');
    const statement = CSVSniffer.parse(rawContent);

    assert.strictEqual(statement.delimiter, ';');
    assert.strictEqual(statement.transactions.length, 5);

    // TED Tech Corp: Credito 4.200,00 -> +4200.00
    const tx1 = statement.transactions[0];
    assert.strictEqual(tx1.amount, 4200.0);
    assert.ok(tx1.description.includes('TECH CORP'));

    // Pagto Eletron: Debito 850,00 -> -850.00
    const tx2 = statement.transactions[1];
    assert.strictEqual(tx2.amount, -850.0);
  });

  it('Tier 2: Banco do Brasil CSV with bank header lines and mixed signed amounts', () => {
    const rawContent = readFileSync(join(FIXTURES_DIR, 'bb_statement.csv'), 'utf-8');
    const statement = CSVSniffer.parse(rawContent);

    assert.strictEqual(statement.transactions.length, 4);

    const tx1 = statement.transactions[0];
    assert.strictEqual(tx1.amount, 1200.0);

    const tx2 = statement.transactions[1];
    assert.strictEqual(tx2.amount, -320.0);
  });

  it('Tier 2: Banco Inter CSV with Brazilian date and amount formatting', () => {
    const rawContent = readFileSync(join(FIXTURES_DIR, 'inter_statement.csv'), 'utf-8');
    const statement = CSVSniffer.parse(rawContent);

    assert.strictEqual(statement.transactions.length, 4);
    assert.strictEqual(statement.transactions[0].amount, 2500.0);
    assert.strictEqual(statement.transactions[1].amount, -42.5);
  });

  it('Tier 2: CSV with quotes, commas inside text, and blank lines', () => {
    const rawContent = readFileSync(join(FIXTURES_DIR, 'edge_cases.csv'), 'utf-8');
    const statement = CSVSniffer.parse(rawContent);

    assert.strictEqual(statement.transactions.length, 3);

    // Row 1: "Restaurante, Café & Bar ""O Pescador"""
    const tx1 = statement.transactions[0];
    assert.strictEqual(tx1.date, '2026-11-01');
    assert.strictEqual(tx1.amount, -125.5);
    assert.ok(tx1.description.includes('O Pescador'));
    assert.ok(tx1.description.includes('Café & Bar'));
  });

  it('Tier 2: parses Nubank Credit Card CSV with date, category, title, amount columns', () => {
    const rawContent = readFileSync(join(FIXTURES_DIR, 'nubank_card.csv'), 'utf-8');
    const statement = CSVSniffer.parse(rawContent);

    assert.strictEqual(statement.delimiter, ',');
    assert.strictEqual(statement.hasHeaders, true);
    assert.strictEqual(statement.transactions.length, 5);

    const tx1 = statement.transactions[0];
    assert.strictEqual(tx1.date, '2026-10-16');
    assert.strictEqual(tx1.amount, 148.5);
    assert.strictEqual(tx1.description, 'Mocotó Restaurante');
    assert.strictEqual(tx1.category, 'restaurante');

    const tx3 = statement.transactions[2];
    assert.strictEqual(tx3.date, '2026-10-25');
    assert.strictEqual(tx3.amount, 289.9);
    assert.strictEqual(tx3.description, 'Amazon Marketplace');
  });
});
