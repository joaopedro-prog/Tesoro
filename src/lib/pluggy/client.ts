/**
 * Pluggy API Client
 * Secure backend proxy for Pluggy Open Finance API (https://api.pluggy.ai).
 * Handles authentication token caching (POST /auth), connect token generation (POST /connect_token),
 * accounts & transactions ingestion, and HMAC-SHA256 webhook signature verification.
 * Automatically switches to PluggyMockProvider when credentials are not configured.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';
import type {
  PluggyAccount,
  PluggyItem,
  PluggyTransaction,
} from './mock.ts';
import {
  PluggyMockProvider,
} from './mock.ts';

export interface PluggyClientConfig {
  clientId?: string;
  clientSecret?: string;
  baseUrl?: string;
}

export class PluggyClient {
  private clientId: string;
  private clientSecret: string;
  private baseUrl: string;
  private cachedApiKey: string | null = null;
  private tokenExpiresAt: number = 0;
  public readonly isMock: boolean;

  constructor(config?: PluggyClientConfig) {
    this.clientId = config?.clientId || process.env.PLUGGY_CLIENT_ID || '';
    this.clientSecret = config?.clientSecret || process.env.PLUGGY_CLIENT_SECRET || '';
    this.baseUrl = config?.baseUrl || process.env.PLUGGY_BASE_URL || 'https://api.pluggy.ai';
    this.isMock = !this.clientId || !this.clientSecret;
  }

  /**
   * Authenticates with Pluggy API using clientId and clientSecret and caches the session token.
   */
  async authenticate(): Promise<string> {
    if (this.isMock) {
      return 'mock_api_key_valid';
    }

    const now = Date.now();
    // Re-use cached token if valid for at least 5 more minutes
    if (this.cachedApiKey && this.tokenExpiresAt > now + 5 * 60 * 1000) {
      return this.cachedApiKey;
    }

    const res = await fetch(`${this.baseUrl}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: this.clientId,
        clientSecret: this.clientSecret,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Pluggy Auth failed (HTTP ${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { apiKey: string };
    this.cachedApiKey = data.apiKey;
    // Pluggy tokens are valid for ~2 hours; cache for 1 hour 50 minutes
    this.tokenExpiresAt = now + 110 * 60 * 1000;
    return this.cachedApiKey;
  }

  /**
   * Generates an ephemeral connect token for the client-side Pluggy Connect Widget
   */
  async createConnectToken(options?: {
    itemId?: string;
    clientUserId?: string;
  }): Promise<{ accessToken: string; isMock: boolean }> {
    if (this.isMock) {
      return PluggyMockProvider.createConnectToken(options);
    }

    const apiKey = await this.authenticate();
    const res = await fetch(`${this.baseUrl}/connect_token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-KEY': apiKey,
      },
      body: JSON.stringify({
        itemId: options?.itemId,
        clientUserId: options?.clientUserId,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Failed to create connect token (HTTP ${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { accessToken: string };
    return { accessToken: data.accessToken, isMock: false };
  }

  /**
   * Fetches Item metadata and connection status
   */
  async fetchItem(itemId: string): Promise<PluggyItem | null> {
    if (this.isMock) {
      return PluggyMockProvider.getItem(itemId) || null;
    }

    const apiKey = await this.authenticate();
    const res = await fetch(`${this.baseUrl}/items/${itemId}`, {
      headers: { 'X-API-KEY': apiKey },
    });

    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`Failed to fetch item ${itemId} (HTTP ${res.status})`);
    }

    return (await res.json()) as PluggyItem;
  }

  /**
   * Fetches all accounts associated with an Item
   */
  async fetchAccounts(itemId: string): Promise<PluggyAccount[]> {
    if (this.isMock) {
      return PluggyMockProvider.getAccounts(itemId);
    }

    const apiKey = await this.authenticate();
    const res = await fetch(`${this.baseUrl}/accounts?itemId=${encodeURIComponent(itemId)}`, {
      headers: { 'X-API-KEY': apiKey },
    });

    if (!res.ok) {
      throw new Error(`Failed to fetch accounts for item ${itemId} (HTTP ${res.status})`);
    }

    const data = (await res.json()) as { results: PluggyAccount[] };
    return data.results || [];
  }

  /**
   * Fetches transactions for an account with optional date filtering and pagination
   */
  async fetchTransactions(
    accountId: string,
    options?: { from?: string; to?: string; pageSize?: number; page?: number }
  ): Promise<{ results: PluggyTransaction[]; total: number; page: number; totalPages: number }> {
    if (this.isMock) {
      return PluggyMockProvider.getTransactions(accountId, options);
    }

    const apiKey = await this.authenticate();
    const allResults: PluggyTransaction[] = [];
    let nextCursor: string | null = null;
    let pagesFetched = 0;
    const maxPages = 10;

    do {
      const params = new URLSearchParams({ accountId });
      if (options?.from) params.set('from', options.from);
      if (options?.to) params.set('to', options.to);
      let url: string;
      if (nextCursor) {
        if (nextCursor.startsWith('http')) {
          url = nextCursor;
        } else if (nextCursor.startsWith('?')) {
          url = `${this.baseUrl}/v2/transactions${nextCursor}`;
        } else {
          params.set('after', nextCursor);
          url = `${this.baseUrl}/v2/transactions?${params.toString()}`;
        }
      } else {
        url = `${this.baseUrl}/v2/transactions?${params.toString()}`;
      }

      const res = await fetch(url, {
        headers: { 'X-API-KEY': apiKey },
      });

      if (!res.ok) {
        throw new Error(`Failed to fetch transactions for account ${accountId} (HTTP ${res.status})`);
      }

      const data = (await res.json()) as {
        results?: PluggyTransaction[];
        next?: string | null;
      };

      if (Array.isArray(data.results)) {
        allResults.push(...data.results);
      }
      nextCursor = data.next || null;
      pagesFetched++;
    } while (nextCursor && pagesFetched < maxPages);

    return {
      results: allResults,
      total: allResults.length,
      page: 1,
      totalPages: pagesFetched,
    };
  }

  /**
   * Validates Pluggy webhook cryptographic signature (HMAC-SHA256)
   */
  static validateWebhookSignature(
    rawPayload: string,
    signatureHeader: string | null | undefined,
    secret?: string
  ): boolean {
    if (!signatureHeader) return false;

    const webhookSecret = secret || process.env.PLUGGY_CLIENT_SECRET;
    if (!webhookSecret) {
      // In mock mode without secret, accept signatures matching mock format or reject
      return signatureHeader.startsWith('mock-sig-') || signatureHeader === 'mock_signature';
    }

    try {
      const computed = createHmac('sha256', webhookSecret).update(rawPayload).digest('hex');
      const sigBuffer = Buffer.from(signatureHeader.trim(), 'hex');
      const compBuffer = Buffer.from(computed, 'hex');

      if (sigBuffer.length !== compBuffer.length) {
        return false;
      }
      return timingSafeEqual(sigBuffer, compBuffer);
    } catch {
      return false;
    }
  }
}
