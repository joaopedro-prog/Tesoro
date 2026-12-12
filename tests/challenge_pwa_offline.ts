/**
 * Empirical Challenge 3: PWA Offline Mode & Subsequent Reconciliation Edge Cases
 * 
 * Simulates:
 * 1. Network-Only API failure in offline mode (contradiction with "resilient display of last state").
 * 2. Deferred sync of credit card transaction into an already-paid/closed invoice.
 * 3. Duplicate insertion caused by network retry without client-side idempotency keys.
 * 4. Transfer atomicity breach during patchy reconnection (leading to Delta PL != 0).
 * 5. Poison pill in offline queue when referenced entity (category/account) was deleted on server.
 */

interface Invoice {
  id: string;
  card_id: string;
  month: number;
  year: number;
  status: 'open' | 'closed' | 'paid';
  total_amount: number;
  paid_amount: number;
}

interface Account {
  id: string;
  name: string;
  balance: number;
}

interface OfflineMutation {
  id: string; // client generated
  type: 'transaction' | 'transfer';
  payload: any;
  retryCount: number;
}

class SimulatedPWARuntime {
  isOnline: boolean = true;
  apiCacheStrategy: 'network-only' | 'stale-while-revalidate' = 'network-only';
  
  // Server State
  serverAccounts: Map<string, Account> = new Map();
  serverInvoices: Map<string, Invoice> = new Map();
  serverCategories: Set<string> = new Set();
  serverTransactions: any[] = [];
  serverTransfers: any[] = [];

  // Client Offline State
  clientOutbox: OfflineMutation[] = [];
  clientCache: Map<string, any> = new Map();

  constructor() {
    this.serverAccounts.set('acc_cc', { id: 'acc_cc', name: 'Conta Corrente', balance: 2000 });
    this.serverAccounts.set('acc_poup', { id: 'acc_poup', name: 'Poupanca', balance: 5000 });
    this.serverCategories.add('cat_mercado');
    this.serverCategories.add('cat_lazer');

    // Past invoice for October 2026, already closed and paid
    this.serverInvoices.set('inv_oct', {
      id: 'inv_oct',
      card_id: 'card_1',
      month: 10,
      year: 2026,
      status: 'paid',
      total_amount: 1500.0,
      paid_amount: 1500.0,
    });
  }

  // Simulates client requesting data through Service Worker
  async fetchAccountData(accountId: string): Promise<{ data?: any; error?: string }> {
    if (this.apiCacheStrategy === 'network-only') {
      if (!this.isOnline) {
        return { error: 'TypeError: Failed to fetch (Network-Only strategy blocked in offline mode)' };
      }
      return { data: this.serverAccounts.get(accountId) };
    } else {
      // Stale-While-Revalidate or Cache-First fallback
      if (this.isOnline) {
        const fresh = this.serverAccounts.get(accountId);
        this.clientCache.set(`acc_${accountId}`, fresh);
        return { data: fresh };
      } else {
        const cached = this.clientCache.get(`acc_${accountId}`);
        return cached ? { data: cached } : { error: 'No cached data available' };
      }
    }
  }

  // Simulates syncing offline mutations back to server
  async syncOutbox(): Promise<{ processed: number; failed: number; errors: string[] }> {
    let processed = 0;
    let failed = 0;
    const errors: string[] = [];

    const queue = [...this.clientOutbox];
    for (const item of queue) {
      try {
        if (item.type === 'transaction') {
          const { account_id, invoice_id, amount, category_id, client_tx_id } = item.payload;

          // Check category foreign key
          if (category_id && !this.serverCategories.has(category_id)) {
            throw new Error(`Foreign key violation: category "${category_id}" does not exist on server`);
          }

          // Check invoice status conflict
          if (invoice_id) {
            const inv = this.serverInvoices.get(invoice_id);
            if (inv && inv.status === 'paid') {
              // Simulating trigger updating total_amount on a paid invoice!
              inv.total_amount += amount;
              inv.status = 'closed'; // Becomes unbalanced!
              throw new Error(`Invoice conflict: Invoice ${invoice_id} is already paid. Ingesting transaction creates R$ ${amount} zombie unpaid balance!`);
            }
          }

          // Simulating insertion without idempotency key vs with idempotency key
          const isDuplicate = this.serverTransactions.some(t => t.id === client_tx_id);
          if (isDuplicate) {
            throw new Error(`Duplicate transaction detected with client_tx_id: ${client_tx_id}`);
          }

          this.serverTransactions.push({
            id: client_tx_id || `srv_tx_${Math.random()}`,
            amount,
            account_id,
            category_id,
          });

          processed++;
          this.clientOutbox = this.clientOutbox.filter(m => m.id !== item.id);
        } else if (item.type === 'transfer') {
          // If transfer is sent as unbundled operations and interrupted:
          const { from_acc, to_acc, amount, simulatePartialNetworkDrop } = item.payload;
          
          const srcAcc = this.serverAccounts.get(from_acc)!;
          srcAcc.balance -= amount; // First leg succeeds

          if (simulatePartialNetworkDrop) {
            throw new Error('Connection dropped before destination transfer leg could be processed');
          }

          const dstAcc = this.serverAccounts.get(to_acc)!;
          dstAcc.balance += amount; // Second leg

          processed++;
          this.clientOutbox = this.clientOutbox.filter(m => m.id !== item.id);
        }
      } catch (err: any) {
        failed++;
        errors.push(err.message);
      }
    }

    return { processed, failed, errors };
  }
}

async function runEmpiricalOfflineChallenge() {
  console.log('================================================================');
  console.log('EMPIRICAL CHALLENGE 3: PWA OFFLINE MODE & RECONCILIATION HAZARDS');
  console.log('================================================================\n');

  const runtime = new SimulatedPWARuntime();

  // --------------------------------------------------------------------------
  // TEST 1: Network-Only API Strategy Failure on Offline Navigation
  // --------------------------------------------------------------------------
  console.log('--- TEST 1: Testing Proposal API Strategy "Network-Only" Offline ---');
  runtime.isOnline = false; // User enters offline mode (airplane / metro)
  runtime.apiCacheStrategy = 'network-only'; // As mandated by proposal section 2.3

  const fetchResult = await runtime.fetchAccountData('acc_cc');
  console.log(`Fetch result when offline: ${JSON.stringify(fetchResult)}`);
  if (fetchResult.error) {
    console.error('[CONFIRMED ARCHITECTURAL CONTRADICTION]: Section 1.2 claims "suporte resiliente para exibicao do ultimo estado", but Section 2.3 mandates "Network-Only (Estritamente sem Cache)" on financial routes. Result: User gets total screen crash / 0 data when offline!\n');
  }

  // --------------------------------------------------------------------------
  // TEST 2: Deferred Sync into Paid/Closed Credit Card Invoice
  // --------------------------------------------------------------------------
  console.log('--- TEST 2: Deferred Sync into Already-Paid Invoice ---');
  runtime.isOnline = true;
  // Offline client recorded a late purchase allocated to October invoice
  runtime.clientOutbox.push({
    id: 'outbox_1',
    type: 'transaction',
    payload: {
      account_id: 'acc_cc',
      invoice_id: 'inv_oct',
      amount: 150.0,
      category_id: 'cat_mercado',
      client_tx_id: 'tx_offline_101',
    },
    retryCount: 0,
  });

  const syncResult1 = await runtime.syncOutbox();
  console.log(`Sync Processed: ${syncResult1.processed}, Failed: ${syncResult1.failed}`);
  console.log(`Errors: ${syncResult1.errors.join(' | ')}`);
  const octInv = runtime.serverInvoices.get('inv_oct')!;
  console.log(`October Invoice State: Total=R$ ${octInv.total_amount}, Paid=R$ ${octInv.paid_amount}, Status=${octInv.status}`);
  if (octInv.total_amount > octInv.paid_amount) {
    console.error('[CRITICAL FLAW REPRODUCED]: Replaying offline transaction into past invoice created an unrecoverable imbalance between total_amount and paid_amount!\n');
  }

  // --------------------------------------------------------------------------
  // TEST 3: Poison Pill via Deleted Category / Account
  // --------------------------------------------------------------------------
  console.log('--- TEST 3: Poison Pill in Offline Queue from Deleted Reference ---');
  // Category 'cat_lazer' is deleted on server while client was offline
  runtime.serverCategories.delete('cat_lazer');

  runtime.clientOutbox.push({
    id: 'outbox_2',
    type: 'transaction',
    payload: {
      account_id: 'acc_cc',
      amount: 80.0,
      category_id: 'cat_lazer', // deleted on server!
      client_tx_id: 'tx_offline_102',
    },
    retryCount: 0,
  });

  const syncResult2 = await runtime.syncOutbox();
  console.log(`Sync Processed: ${syncResult2.processed}, Failed: ${syncResult2.failed}`);
  console.log(`Errors: ${syncResult2.errors.join(' | ')}`);
  if (syncResult2.failed > 0 && runtime.clientOutbox.length > 0) {
    console.error('[CRITICAL FLAW REPRODUCED]: Without soft fallback / dead-letter queue, orphaned foreign key blocks offline queue indefinitely!\n');
  }

  // --------------------------------------------------------------------------
  // TEST 4: Partial Transfer Sync Violates Delta PL = 0
  // --------------------------------------------------------------------------
  console.log('--- TEST 4: Partial Transfer Network Interruption Violates Invariant ---');
  const initialNetWorth = runtime.serverAccounts.get('acc_cc')!.balance + runtime.serverAccounts.get('acc_poup')!.balance;
  console.log(`Initial Combined Net Worth: R$ ${initialNetWorth.toFixed(2)}`);

  runtime.clientOutbox.push({
    id: 'outbox_3',
    type: 'transfer',
    payload: {
      from_acc: 'acc_cc',
      to_acc: 'acc_poup',
      amount: 500.0,
      simulatePartialNetworkDrop: true, // Network drops after debit leg
    },
    retryCount: 0,
  });

  const syncResult3 = await runtime.syncOutbox();
  const postDropNetWorth = runtime.serverAccounts.get('acc_cc')!.balance + runtime.serverAccounts.get('acc_poup')!.balance;
  console.log(`Post-Interruption Combined Net Worth: R$ ${postDropNetWorth.toFixed(2)}`);
  const deltaPL = postDropNetWorth - initialNetWorth;
  console.log(`Delta Net Worth: R$ ${deltaPL.toFixed(2)}`);
  if (Math.abs(deltaPL) > 0.01) {
    console.error(`[CRITICAL INVARIANT VIOLATION]: Non-atomic offline transfer reconciliation caused Delta PL = R$ ${deltaPL.toFixed(2)} (Expected strictly 0.00)!`);
  }

  console.log('\n================================================================');
  console.log('PWA OFFLINE STRESS TEST VERDICT: HIGH RISK / REQUEST_CHANGES');
  console.log('================================================================');
}

runEmpiricalOfflineChallenge();
