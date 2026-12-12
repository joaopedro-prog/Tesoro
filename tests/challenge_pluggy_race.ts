/**
 * Empirical Challenge 2: Pluggy Webhook vs Client Polling Race Condition & Schema Flaw
 * 
 * Simulates:
 * 1. Concurrent ingestion from Webhook worker and Client Polling worker.
 * 2. Proposal schema behavior: `trans_account_external_id_idx` is NOT UNIQUE (line 427 of TECHNICAL_PROPOSAL.md).
 * 3. Triggers recalculating balance based on double-inserted transactions.
 * 4. Pluggy latency / async lifecycle state machine flaws.
 */

interface DBTransaction {
  id: string;
  user_id: string;
  account_id: string;
  type: 'income' | 'expense';
  amount: number;
  description: string;
  external_id?: string;
  external_source?: string;
  status: 'completed' | 'pending';
}

interface DBAccount {
  id: string;
  initial_balance: number;
  current_balance: number;
}

class SimulatedDatabase {
  accounts: Map<string, DBAccount> = new Map();
  transactions: DBTransaction[] = [];
  isUniqueConstraintActive: boolean = false;

  constructor(isUniqueConstraintActive: boolean = false) {
    this.isUniqueConstraintActive = isUniqueConstraintActive;
    // Initialize test account with R$ 1.000,00
    this.accounts.set('acc_1', {
      id: 'acc_1',
      initial_balance: 1000.0,
      current_balance: 1000.0,
    });
  }

  // Simulates fn_recalculate_account_balance trigger
  recalculateBalance(accountId: string): void {
    const acc = this.accounts.get(accountId);
    if (!acc) return;

    let delta = 0;
    for (const tx of this.transactions) {
      if (tx.account_id === accountId && tx.status === 'completed') {
        if (tx.type === 'income') delta += tx.amount;
        if (tx.type === 'expense') delta -= tx.amount;
      }
    }
    acc.current_balance = acc.initial_balance + delta;
  }

  // Simulates INSERT INTO transactions
  async insertTransaction(tx: DBTransaction): Promise<{ success: boolean; error?: string }> {
    // If unique constraint is enforced (Fix proposed)
    if (this.isUniqueConstraintActive && tx.external_id) {
      const exists = this.transactions.some(
        (t) => t.account_id === tx.account_id && t.external_id === tx.external_id
      );
      if (exists) {
        return { success: false, error: 'duplicate key value violates unique constraint "uq_account_external_id"' };
      }
    }

    // In current proposal: trans_account_external_id_idx is a normal index, NOT unique!
    this.transactions.push(tx);
    this.recalculateBalance(tx.account_id);
    return { success: true };
  }

  async findByExternalId(accountId: string, externalId: string): Promise<DBTransaction | undefined> {
    return this.transactions.find(
      (t) => t.account_id === accountId && t.external_id === externalId
    );
  }
}

// Simulates ingestion worker
async function runIngestionWorker(
  workerName: string,
  db: SimulatedDatabase,
  transactionsToIngest: Array<{ external_id: string; amount: number; description: string; type: 'income' | 'expense' }>,
  artificialDelayMs: number
): Promise<{ inserted: number; duplicatesDetected: number; errors: string[] }> {
  let inserted = 0;
  let duplicatesDetected = 0;
  const errors: string[] = [];

  for (const item of transactionsToIngest) {
    // 1. Worker checks if transaction already exists (read before write)
    const existing = await db.findByExternalId('acc_1', item.external_id);
    
    // Simulate network / processing delay (window of concurrency vulnerability)
    await new Promise((resolve) => setTimeout(resolve, artificialDelayMs));

    if (existing) {
      duplicatesDetected++;
      continue;
    }

    // 2. Worker attempts to insert
    const res = await db.insertTransaction({
      id: `tx_${Math.random().toString(36).substring(7)}`,
      user_id: 'user_1',
      account_id: 'acc_1',
      type: item.type,
      amount: item.amount,
      description: item.description,
      external_id: item.external_id,
      external_source: 'pluggy',
      status: 'completed',
    });

    if (res.success) {
      inserted++;
    } else {
      errors.push(res.error!);
    }
  }

  return { inserted, duplicatesDetected, errors };
}

async function runEmpiricalChallenge() {
  console.log('================================================================');
  console.log('EMPIRICAL CHALLENGE 2: PLUGGY WEBHOOK VS POLLING RACE CONDITIONS');
  console.log('================================================================\n');

  const incomingPluggyTransactions = [
    { external_id: 'pluggy_tx_001', amount: 500.0, description: 'TED Salario Empresa', type: 'income' as const },
    { external_id: 'pluggy_tx_002', amount: 85.5, description: 'Supermercado Pao de Acucar', type: 'expense' as const },
    { external_id: 'pluggy_tx_003', amount: 42.0, description: 'Posto Shell Combustivel', type: 'expense' as const },
  ];

  // --------------------------------------------------------------------------
  // SCENARIO A: Proposal Schema As-Is (Non-Unique trans_account_external_id_idx)
  // --------------------------------------------------------------------------
  console.log('--- SCENARIO A: Proposal Baseline Architecture (Non-Unique Index) ---');
  console.log('Starting Client Polling Worker and Pluggy Webhook Worker concurrently...\n');

  const dbVulnerable = new SimulatedDatabase(false); // isUniqueConstraintActive = false

  const [pollResultA, webhookResultA] = await Promise.all([
    runIngestionWorker('Client Polling Worker', dbVulnerable, incomingPluggyTransactions, 30),
    runIngestionWorker('Pluggy Webhook Worker', dbVulnerable, incomingPluggyTransactions, 20),
  ]);

  console.log(`Polling Worker: Inserted = ${pollResultA.inserted}, Duplicates Detected = ${pollResultA.duplicatesDetected}`);
  console.log(`Webhook Worker: Inserted = ${webhookResultA.inserted}, Duplicates Detected = ${webhookResultA.duplicatesDetected}`);
  console.log(`Total Transactions in DB: ${dbVulnerable.transactions.length} (Expected: 3 unique)`);
  
  const finalAccountA = dbVulnerable.accounts.get('acc_1')!;
  // Initial: 1000 + 500 - 85.5 - 42 = 1372.50
  const expectedBalance = 1000.0 + 500.0 - 85.5 - 42.0;
  console.log(`Calculated Account Balance: R$ ${finalAccountA.current_balance.toFixed(2)} (Expected: R$ ${expectedBalance.toFixed(2)})`);

  let baselineFailed = false;
  if (dbVulnerable.transactions.length > 3) {
    console.error(`\n[CRITICAL FLAW REPRODUCED]: Race condition resulted in ${dbVulnerable.transactions.length - 3} duplicate transactions inserted!`);
    console.error(`Balance corruption: Drift of R$ ${(finalAccountA.current_balance - expectedBalance).toFixed(2)} in account balance!`);
    baselineFailed = true;
  }

  // --------------------------------------------------------------------------
  // SCENARIO B: Robust Architecture (Unique Constraint + UPSERT / Mutual Exclusion)
  // --------------------------------------------------------------------------
  console.log('\n--- SCENARIO B: Proposed Mitigation (Unique Constraint / ON CONFLICT) ---');
  const dbHardened = new SimulatedDatabase(true); // isUniqueConstraintActive = true

  const [pollResultB, webhookResultB] = await Promise.all([
    runIngestionWorker('Client Polling Worker', dbHardened, incomingPluggyTransactions, 30),
    runIngestionWorker('Pluggy Webhook Worker', dbHardened, incomingPluggyTransactions, 20),
  ]);

  console.log(`Polling Worker: Inserted = ${pollResultB.inserted}, Duplicates Detected = ${pollResultB.duplicatesDetected}, Errors Caught = ${pollResultB.errors.length}`);
  console.log(`Webhook Worker: Inserted = ${webhookResultB.inserted}, Duplicates Detected = ${webhookResultB.duplicatesDetected}, Errors Caught = ${webhookResultB.errors.length}`);
  console.log(`Total Transactions in DB: ${dbHardened.transactions.length} (Expected: 3 unique)`);
  
  const finalAccountB = dbHardened.accounts.get('acc_1')!;
  console.log(`Calculated Account Balance: R$ ${finalAccountB.current_balance.toFixed(2)} (Expected: R$ ${expectedBalance.toFixed(2)})`);

  if (dbHardened.transactions.length === 3 && Math.abs(finalAccountB.current_balance - expectedBalance) < 0.01) {
    console.log('\n[PASS]: Hardened schema successfully prevented duplicate ingestion under concurrent race condition!');
  }

  console.log('\n================================================================');
  console.log(`RACE CONDITION STRESS TEST VERDICT: ${baselineFailed ? 'BASELINE VULNERABLE (REQUEST_CHANGES)' : 'PASS'}`);
  console.log('================================================================');
}

runEmpiricalChallenge();
