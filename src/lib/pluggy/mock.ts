/**
 * Pluggy Mock Sandbox Provider
 * Automatically activated when PLUGGY_CLIENT_ID / PLUGGY_CLIENT_SECRET are not set.
 * Provides realistic synthetic data for Nubank, Itaú Personalité, and Banco Inter.
 */

import { randomUUID } from 'node:crypto';

export interface PluggyMockConnector {
  id: number;
  name: string;
  code: string;
  primaryColor: string;
}

export interface PluggyAccount {
  id: string;
  type: 'BANK' | 'CREDIT';
  subtype: 'CHECKING_ACCOUNT' | 'SAVINGS_ACCOUNT' | 'CREDIT_CARD';
  name: string;
  balance: number;
  currencyCode: string;
  itemId: string;
  number: string;
  creditData?: {
    creditLimit: number;
    availableCreditLimit: number;
  };
}

export interface PluggyTransaction {
  id: string;
  accountId: string;
  description: string;
  amount: number;
  date: string; // ISO date string (YYYY-MM-DD)
  type: 'DEBIT' | 'CREDIT';
  operationType?: string;
  category?: string;
  status: 'POSTED' | 'PENDING';
}

export interface PluggyItem {
  id: string;
  connector: PluggyMockConnector;
  status: 'UPDATED' | 'UPDATING' | 'WAITING_USER_INPUT' | 'LOGIN_ERROR';
  createdAt: string;
  updatedAt: string;
}

export const MOCK_CONNECTORS: Record<string, PluggyMockConnector> = {
  nubank: { id: 260, name: 'Nubank Simulado', code: 'nubank', primaryColor: '#820AD1' },
  itau: { id: 341, name: 'Itaú Personalité Simulado', code: 'itau', primaryColor: '#EC7000' },
  inter: { id: 77, name: 'Banco Inter Simulado', code: 'inter', primaryColor: '#FF7A00' },
};

export class PluggyMockProvider {
  private static items: Map<string, PluggyItem> = new Map();
  private static accounts: Map<string, PluggyAccount[]> = new Map(); // key = itemId
  private static transactions: Map<string, PluggyTransaction[]> = new Map(); // key = accountId

  static {
    this.seedDefaults();
  }

  /**
   * Initializes default mock data for the 3 major Brazilian banks
   */
  static seedDefaults(): void {
    this.items.clear();
    this.accounts.clear();
    this.transactions.clear();

    // 1. Nubank Simulado
    const nuItemId = 'mock-item-nubank';
    this.items.set(nuItemId, {
      id: nuItemId,
      connector: MOCK_CONNECTORS.nubank,
      status: 'UPDATED',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const nuAccountId = 'mock-acc-nu-checking';
    this.accounts.set(nuItemId, [
      {
        id: nuAccountId,
        type: 'BANK',
        subtype: 'CHECKING_ACCOUNT',
        name: 'Conta do Nubank',
        balance: 3840.2,
        currencyCode: 'BRL',
        itemId: nuItemId,
        number: '0001-9876543-2',
      },
    ]);

    this.transactions.set(nuAccountId, [
      { id: 'mock-tx-nu-01', accountId: nuAccountId, description: 'Salário Tech Corp', amount: 5500.0, date: '2026-11-01', type: 'CREDIT', category: 'Salário', status: 'POSTED' },
      { id: 'mock-tx-nu-02', accountId: nuAccountId, description: 'Supermercado Pão de Açúcar', amount: -245.6, date: '2026-11-02', type: 'DEBIT', category: 'Alimentação', status: 'POSTED' },
      { id: 'mock-tx-nu-03', accountId: nuAccountId, description: 'Aluguel Apartamento', amount: -1800.0, date: '2026-11-03', type: 'DEBIT', category: 'Moradia', status: 'POSTED' },
      { id: 'mock-tx-nu-04', accountId: nuAccountId, description: 'iFood Delivery', amount: -78.5, date: '2026-11-04', type: 'DEBIT', category: 'Alimentação', status: 'POSTED' },
      { id: 'mock-tx-nu-05', accountId: nuAccountId, description: 'Farmácia Droga Raia', amount: -65.3, date: '2026-11-04', type: 'DEBIT', category: 'Saúde', status: 'POSTED' },
      { id: 'mock-tx-nu-06', accountId: nuAccountId, description: 'Netflix Assinatura', amount: -55.9, date: '2026-11-05', type: 'DEBIT', category: 'Lazer', status: 'POSTED' },
      { id: 'mock-tx-nu-07', accountId: nuAccountId, description: 'Spotify Family', amount: -34.9, date: '2026-11-05', type: 'DEBIT', category: 'Lazer', status: 'POSTED' },
      { id: 'mock-tx-nu-08', accountId: nuAccountId, description: 'Uber Viagens', amount: -42.8, date: '2026-11-06', type: 'DEBIT', category: 'Transporte', status: 'POSTED' },
      { id: 'mock-tx-nu-09', accountId: nuAccountId, description: 'Posto Shell Combustível', amount: -180.0, date: '2026-11-06', type: 'DEBIT', category: 'Transporte', status: 'POSTED' },
      { id: 'mock-tx-nu-10', accountId: nuAccountId, description: 'Padaria Santo Antônio', amount: -28.5, date: '2026-11-07', type: 'DEBIT', category: 'Alimentação', status: 'POSTED' },
      { id: 'mock-tx-nu-11', accountId: nuAccountId, description: 'Reembolso Despesas Trabalho', amount: 120.0, date: '2026-11-07', type: 'CREDIT', category: 'Outros', status: 'POSTED' },
      { id: 'mock-tx-nu-12', accountId: nuAccountId, description: 'Pix Recebido - Amigo', amount: 150.0, date: '2026-11-08', type: 'CREDIT', category: 'Transferência', status: 'POSTED' },
      { id: 'mock-tx-nu-13', accountId: nuAccountId, description: 'Academia SmartFit', amount: -119.9, date: '2026-11-08', type: 'DEBIT', category: 'Saúde', status: 'POSTED' },
      { id: 'mock-tx-nu-14', accountId: nuAccountId, description: 'Restaurante Mocotó', amount: -145.0, date: '2026-11-09', type: 'DEBIT', category: 'Alimentação', status: 'POSTED' },
      { id: 'mock-tx-nu-15', accountId: nuAccountId, description: 'Conta de Luz Enel', amount: -123.4, date: '2026-11-09', type: 'DEBIT', category: 'Moradia', status: 'POSTED' },
    ]);

    // 2. Itaú Personalité Simulado
    const itauItemId = 'mock-item-itau';
    this.items.set(itauItemId, {
      id: itauItemId,
      connector: MOCK_CONNECTORS.itau,
      status: 'UPDATED',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const itauAccountId = 'mock-acc-itau-checking';
    const itauCardId = 'mock-acc-itau-card';
    this.accounts.set(itauItemId, [
      {
        id: itauAccountId,
        type: 'BANK',
        subtype: 'CHECKING_ACCOUNT',
        name: 'Itaú Personalité Corrente',
        balance: 12450.0,
        currencyCode: 'BRL',
        itemId: itauItemId,
        number: '1234-56789-0',
      },
      {
        id: itauCardId,
        type: 'CREDIT',
        subtype: 'CREDIT_CARD',
        name: 'Itaú Mastercard Black',
        balance: -3420.5,
        currencyCode: 'BRL',
        itemId: itauItemId,
        number: 'XXXX-XXXX-XXXX-4321',
        creditData: {
          creditLimit: 25000.0,
          availableCreditLimit: 21579.5,
        },
      },
    ]);

    this.transactions.set(itauAccountId, [
      { id: 'mock-tx-itau-01', accountId: itauAccountId, description: 'TED Salário Diretoria', amount: 18000.0, date: '2026-11-01', type: 'CREDIT', category: 'Salário', status: 'POSTED' },
      { id: 'mock-tx-itau-02', accountId: itauAccountId, description: 'Condomínio Edifício Horizon', amount: -1450.0, date: '2026-11-02', type: 'DEBIT', category: 'Moradia', status: 'POSTED' },
      { id: 'mock-tx-itau-03', accountId: itauAccountId, description: 'Seguro Saúde Bradesco', amount: -980.0, date: '2026-11-03', type: 'DEBIT', category: 'Saúde', status: 'POSTED' },
      { id: 'mock-tx-itau-04', accountId: itauAccountId, description: 'Supermercado St Marche', amount: -620.0, date: '2026-11-04', type: 'DEBIT', category: 'Alimentação', status: 'POSTED' },
      { id: 'mock-tx-itau-05', accountId: itauAccountId, description: 'Jantar Fasano', amount: -850.0, date: '2026-11-05', type: 'DEBIT', category: 'Alimentação', status: 'POSTED' },
      { id: 'mock-tx-itau-06', accountId: itauAccountId, description: 'Colégio Infantil', amount: -2200.0, date: '2026-11-06', type: 'DEBIT', category: 'Educação', status: 'POSTED' },
      { id: 'mock-tx-itau-07', accountId: itauAccountId, description: 'Rendimento CDB Personalité', amount: 345.2, date: '2026-11-07', type: 'CREDIT', category: 'Investimento', status: 'POSTED' },
      { id: 'mock-tx-itau-08', accountId: itauAccountId, description: 'Débito Automático IPTU', amount: -450.0, date: '2026-11-08', type: 'DEBIT', category: 'Moradia', status: 'POSTED' },
    ]);

    this.transactions.set(itauCardId, [
      { id: 'mock-tx-card-01', accountId: itauCardId, description: 'Apple Store Shopping', amount: -1899.0, date: '2026-10-25', type: 'DEBIT', category: 'Eletrônicos', status: 'POSTED' },
      { id: 'mock-tx-card-02', accountId: itauCardId, description: 'Restaurante A Figueira Rubaiyat', amount: -750.0, date: '2026-10-28', type: 'DEBIT', category: 'Alimentação', status: 'POSTED' },
      { id: 'mock-tx-card-03', accountId: itauCardId, description: 'Posto Petrobras', amount: -320.5, date: '2026-11-02', type: 'DEBIT', category: 'Transporte', status: 'POSTED' },
      { id: 'mock-tx-card-04', accountId: itauCardId, description: 'Zara Vestuário', amount: -451.0, date: '2026-11-04', type: 'DEBIT', category: 'Compras', status: 'POSTED' },
    ]);

    // 3. Banco Inter Simulado
    const interItemId = 'mock-item-inter';
    this.items.set(interItemId, {
      id: interItemId,
      connector: MOCK_CONNECTORS.inter,
      status: 'UPDATED',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const interAccountId = 'mock-acc-inter-checking';
    this.accounts.set(interItemId, [
      {
        id: interAccountId,
        type: 'BANK',
        subtype: 'CHECKING_ACCOUNT',
        name: 'Conta Digital Inter',
        balance: 4750.8,
        currencyCode: 'BRL',
        itemId: interItemId,
        number: '0001-1122334-5',
      },
    ]);

    this.transactions.set(interAccountId, [
      { id: 'mock-tx-inter-01', accountId: interAccountId, description: 'Transferência Pix Recebida', amount: 2500.0, date: '2026-11-01', type: 'CREDIT', category: 'Transferência', status: 'POSTED' },
      { id: 'mock-tx-inter-02', accountId: interAccountId, description: 'Investimento Tesouro Selic', amount: -1000.0, date: '2026-11-02', type: 'DEBIT', category: 'Investimento', status: 'POSTED' },
      { id: 'mock-tx-inter-03', accountId: interAccountId, description: 'Compra Débito Amazon', amount: -189.9, date: '2026-11-03', type: 'DEBIT', category: 'Compras', status: 'POSTED' },
      { id: 'mock-tx-inter-04', accountId: interAccountId, description: 'Recarga Celular Vivo', amount: -40.0, date: '2026-11-04', type: 'DEBIT', category: 'Utilidades', status: 'POSTED' },
      { id: 'mock-tx-inter-05', accountId: interAccountId, description: 'Farmácia Panvel', amount: -52.3, date: '2026-11-05', type: 'DEBIT', category: 'Saúde', status: 'POSTED' },
      { id: 'mock-tx-inter-06', accountId: interAccountId, description: 'Rendimento Conta Corrente', amount: 25.1, date: '2026-11-06', type: 'CREDIT', category: 'Investimento', status: 'POSTED' },
    ]);
  }

  /**
   * Generates a mock connect token
   */
  static createConnectToken(options?: { itemId?: string; clientUserId?: string }): { accessToken: string; isMock: boolean } {
    return {
      accessToken: `mock_connect_token_${randomUUID()}`,
      isMock: true,
    };
  }

  /**
   * Retrieves an item by id
   */
  static getItem(itemId: string): PluggyItem | undefined {
    return this.items.get(itemId);
  }

  /**
   * Lists all mock items
   */
  static listItems(): PluggyItem[] {
    return Array.from(this.items.values());
  }

  /**
   * Retrieves accounts for an item
   */
  static getAccounts(itemId: string): PluggyAccount[] {
    return this.accounts.get(itemId) || [];
  }

  /**
   * Retrieves transactions for an account
   */
  static getTransactions(
    accountId: string,
    options?: { from?: string; to?: string; pageSize?: number; page?: number }
  ): { results: PluggyTransaction[]; total: number; page: number; totalPages: number } {
    const list = this.transactions.get(accountId) || [];
    let filtered = list;

    if (options?.from) {
      filtered = filtered.filter((t) => t.date >= options.from!);
    }
    if (options?.to) {
      filtered = filtered.filter((t) => t.date <= options.to!);
    }

    const pageSize = options?.pageSize || 50;
    const page = options?.page || 1;
    const start = (page - 1) * pageSize;
    const paginated = filtered.slice(start, start + pageSize);

    return {
      results: paginated,
      total: filtered.length,
      page,
      totalPages: Math.ceil(filtered.length / pageSize),
    };
  }

  /**
   * Connects a simulated institution by name ('nubank' | 'itau' | 'inter')
   */
  static connectMockInstitution(bankKey: 'nubank' | 'itau' | 'inter'): { item: PluggyItem; accounts: PluggyAccount[] } {
    const connector = MOCK_CONNECTORS[bankKey];
    if (!connector) {
      throw new Error(`Unknown mock connector: ${bankKey}`);
    }

    const itemId = `mock-item-${bankKey}`;
    const item = this.items.get(itemId);
    const accounts = this.accounts.get(itemId) || [];

    if (!item) {
      throw new Error(`Mock item not found for: ${bankKey}`);
    }

    return { item, accounts };
  }
}
