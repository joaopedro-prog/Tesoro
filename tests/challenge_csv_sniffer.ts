import { CSVSniffer } from './harness/csv_sniffer.ts';

interface TestCase {
  name: string;
  csv: string;
  expectedMinTransactions: number;
  expectedDelimiter?: string;
  expectedNoBalanceTransactions?: boolean;
}

const testCases: TestCase[] = [
  {
    name: '1. Itaú Extrato com 4 linhas de metadados institucionais no topo antes do cabeçalho',
    csv: [
      'BANCO ITAU UNIBANCO S.A.',
      'Agência: 1234  Conta: 56789-0',
      'Extrato de Conta Corrente - 01/10/2026 a 31/10/2026',
      'Saldo disponível para saque: R$ 5.420,10',
      'Data;Lançamento;Valor;Saldo',
      '01/10/2026;PIX ENVIADO JOAO;-150,00;5270,10',
      '02/10/2026;TED SALARIO;3500,00;8770,10',
      '05/10/2026;PAGAMENTO BOLETO;-200,00;8570,10'
    ].join('\r\n'),
    expectedMinTransactions: 3,
    expectedDelimiter: ';'
  },
  {
    name: '2. Banco do Brasil com linhas vazias intercaladas e aspas nos campos',
    csv: [
      '"BANCO DO BRASIL - AUTOATENDIMENTO"',
      '""',
      '"Extrato de: 01/11/2026 até 10/11/2026"',
      '""',
      '"Data";"Histórico";"Documento";"Valor";"Saldo"',
      '""',
      '"01/11/2026";"COMPRA CARTAO ELO";"1234";"-45,50";"1200,00"',
      '',
      '"02/11/2026";"TED RECEBIDA";"5678";"1.200,00";"2400,00"',
      '   ',
      '"05/11/2026";"DEB AUTOMATICO LUZ";"9999";"-110,25";"2289,75"',
      ''
    ].join('\r\n'),
    expectedMinTransactions: 3,
    expectedDelimiter: ';'
  },
  {
    name: '3. Cabeçalho com "Valor (R$)" ou "Valor Líquido" em vez de "valor" estrito',
    csv: [
      'Data;Histórico;Valor (R$)',
      '10/10/2026;MERCADO EXTRA;-89,40',
      '11/10/2026;POSTO IPIRANGA;-150,00'
    ].join('\r\n'),
    expectedMinTransactions: 2,
    expectedDelimiter: ';'
  },
  {
    name: '4. Linhas de Saldo do Dia / Saldo Anterior no corpo do extrato (não devem virar despesa/receita)',
    csv: [
      'Data;Histórico;Valor',
      '01/10/2026;SALDO ANTERIOR;5.000,00',
      '02/10/2026;RESTAURANTE MINEIRO;-45,00',
      '02/10/2026;SALDO DO DIA;4.955,00',
      '03/10/2026;FARMACIA RAIA;-60,00',
      '03/10/2026;SALDO FINAL DISPONIVEL;4.895,00'
    ].join('\r\n'),
    expectedMinTransactions: 2, // apenas as 2 despesas reais, sem os saldos!
    expectedDelimiter: ';',
    expectedNoBalanceTransactions: true
  },
  {
    name: '5. Arquivo CSV com UTF-8 BOM no início (\\uFEFF)',
    csv: '\uFEFFData;Descrição;Valor\r\n01/11/2026;PADARIA;-15,00\r\n02/11/2026;ALUGUEL;-1500,00',
    expectedMinTransactions: 2,
    expectedDelimiter: ';'
  },
  {
    name: '6. Linhas com delimitadores vazios residuais (ex: ;;; ou ,,,)',
    csv: [
      'Data;Descrição;Valor',
      ';;;',
      '01/11/2026;CAFE;-5,00',
      ';;',
      '02/11/2026;CINEMA;-35,00',
      ';;;'
    ].join('\r\n'),
    expectedMinTransactions: 2,
    expectedDelimiter: ';'
  }
];

console.log('================================================================');
console.log('EMPIRICAL CHALLENGE 1: CSV SNIFFER RESILIENCE STRESS HARNESS');
console.log('================================================================\n');

let failedTests = 0;
let passedTests = 0;

for (const tc of testCases) {
  console.log(`\n--- Test Case: ${tc.name} ---`);
  try {
    const result = CSVSniffer.parse(tc.csv);
    console.log(`Detected Delimiter: "${result.delimiter}" (Expected: "${tc.expectedDelimiter}")`);
    console.log(`Has Headers: ${result.hasHeaders}`);
    console.log(`Transactions Count: ${result.transactions.length} (Expected >= ${tc.expectedMinTransactions})`);
    
    let pass = true;
    if (tc.expectedDelimiter && result.delimiter !== tc.expectedDelimiter) {
      console.error(`[FAIL] Delimiter mismatch! Detected "${result.delimiter}", expected "${tc.expectedDelimiter}"`);
      pass = false;
    }

    if (result.transactions.length < tc.expectedMinTransactions) {
      console.error(`[FAIL] Under-parsed transactions! Found ${result.transactions.length}, expected >= ${tc.expectedMinTransactions}`);
      pass = false;
    }

    if (tc.expectedNoBalanceTransactions) {
      const balanceTxs = result.transactions.filter(t => 
        /saldo/i.test(t.description)
      );
      if (balanceTxs.length > 0) {
        console.error(`[FAIL] Statement balances were incorrectly parsed as financial transactions! Count: ${balanceTxs.length}`);
        balanceTxs.forEach(b => console.error(`  - Found balance row as transaction: "${b.description}" with amount ${b.amount}`));
        pass = false;
      }
    }

    if (pass) {
      console.log(`[PASS] Test Case Passed!`);
      passedTests++;
    } else {
      failedTests++;
    }
  } catch (err: any) {
    console.error(`[FAIL] Exception thrown: ${err.message}`);
    failedTests++;
  }
}

console.log('\n================================================================');
console.log(`RESULTS: Passed: ${passedTests} | Failed: ${failedTests}`);
console.log('================================================================');
