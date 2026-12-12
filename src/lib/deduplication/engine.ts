/**
 * 3-Level Deduplication & Reconciliation Engine
 * 
 * Level 1: Natural External Key Matching (FITID / Pluggy external_id)
 * Level 2: Deterministic SHA-256 Content Hash (normalized account + date + amount + description)
 * Level 3: Fuzzy Tolerance Window Reconciliation (+-3 days, identical amount, Jaccard text similarity >= 75 points)
 */

import { createHash } from 'node:crypto';

export interface DeduplicationCandidate {
  id?: string;
  account_id: string;
  external_id?: string;
  date: string; // YYYY-MM-DD
  amount: number;
  description: string;
  type?: string;
  status?: string;
  category_id?: string;
  category?: string;
}

export type DeduplicationResolution =
  | { action: 'DUPLICATE_FITID'; reason: string; matchedId?: string }
  | { action: 'DUPLICATE_HASH'; reason: string; hash: string; matchedId?: string }
  | { action: 'RECONCILE_SUGGESTED'; reason: string; score: number; matchedTransaction: DeduplicationCandidate }
  | { action: 'NEW'; hash: string };

export class DeduplicationEngine {
  /**
   * Normalizes a description string: lowercase, accents removed, punctuation removed, excess whitespace collapsed
   */
  static normalizeDescription(desc: string): string {
    return desc
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // remove diacritics / accents
      .replace(/[^a-z0-9\s]/g, ' ')    // remove punctuation
      .replace(/\s+/g, ' ')           // collapse multiple spaces
      .trim();
  }

  /**
   * Generates Level 2 deterministic SHA-256 hash
   * Format: SHA256(accountId + "_" + date + "_" + amountCents + "_" + normalizedDescription)
   */
  static computeContentHash(candidate: {
    account_id: string;
    date: string;
    amount: number;
    description: string;
  }): string {
    const amountCents = Math.round(Math.abs(candidate.amount) * 100);
    const normDesc = this.normalizeDescription(candidate.description);
    const payload = `${candidate.account_id}_${candidate.date}_${amountCents}_${normDesc}`;

    return createHash('sha256').update(payload, 'utf-8').digest('hex');
  }

  /**
   * Calculates days difference between two YYYY-MM-DD dates
   */
  static dateDiffInDays(dateA: string, dateB: string): number {
    const d1 = new Date(dateA);
    const d2 = new Date(dateB);
    const diffMs = Math.abs(d1.getTime() - d2.getTime());
    return Math.round(diffMs / (1000 * 60 * 60 * 24));
  }

  /**
   * Calculates Jaccard token similarity between two text descriptions (0.0 to 1.0)
   */
  static calculateTokenSimilarity(textA: string, textB: string): number {
    const tokensA = new Set(this.normalizeDescription(textA).split(' ').filter(Boolean));
    const tokensB = new Set(this.normalizeDescription(textB).split(' ').filter(Boolean));

    if (tokensA.size === 0 || tokensB.size === 0) return 0;

    let intersectionCount = 0;
    for (const t of tokensA) {
      if (tokensB.has(t)) {
        intersectionCount++;
      }
    }

    const unionCount = new Set([...tokensA, ...tokensB]).size;
    return unionCount === 0 ? 0 : intersectionCount / unionCount;
  }

  /**
   * Evaluates an incoming transaction candidate against an existing set of database transactions
   * Executes the 3-level waterfall:
   * Level 1 -> Level 2 -> Level 3 -> NEW
   */
  static evaluateTransaction(
    candidate: DeduplicationCandidate,
    existingTransactions: DeduplicationCandidate[]
  ): DeduplicationResolution {
    const sameAccountTxs = existingTransactions.filter(
      (t) => t.account_id === candidate.account_id
    );

    // -------------------------------------------------------------
    // Level 1: Natural Key Matching (FITID / External ID)
    // -------------------------------------------------------------
    if (candidate.external_id) {
      const fitIdMatch = sameAccountTxs.find(
        (t) => t.external_id && t.external_id === candidate.external_id
      );
      if (fitIdMatch) {
        return {
          action: 'DUPLICATE_FITID',
          reason: `Transaction already exists with FITID/External ID: ${candidate.external_id}`,
          matchedId: fitIdMatch.id,
        };
      }
    }

    // -------------------------------------------------------------
    // Level 2: Deterministic SHA-256 Content Hash
    // -------------------------------------------------------------
    const candidateHash = this.computeContentHash(candidate);

    for (const existing of sameAccountTxs) {
      const existingHash = this.computeContentHash(existing);
      if (candidateHash === existingHash) {
        return {
          action: 'DUPLICATE_HASH',
          reason: 'Identical transaction content hash matched within account',
          hash: candidateHash,
          matchedId: existing.id,
        };
      }
    }

    // -------------------------------------------------------------
    // Level 3: Fuzzy Reconciliation Window (+-3 days, identical amount)
    // -------------------------------------------------------------
    const candidateAbsAmount = Math.abs(candidate.amount);

    let bestMatch: DeduplicationCandidate | null = null;
    let highestScore = 0;

    for (const existing of sameAccountTxs) {
      // Must not already be reconciled to another external_id
      if (existing.external_id) continue;

      const existingAbsAmount = Math.abs(existing.amount);
      const amountDiff = Math.abs(candidateAbsAmount - existingAbsAmount);

      // Rule: Amount must be identical (within 1 cent)
      if (amountDiff >= 0.01) continue;

      // Rule: Date difference must be <= 3 days
      const daysDiff = this.dateDiffInDays(candidate.date, existing.date);
      if (daysDiff > 3) continue;

      // Scoring:
      // Base amount match = 50 points
      const amountScore = 50;
      // Date closeness = 30 points max (-10 pts per day difference)
      const dateScore = 30 - 10 * daysDiff;
      // Text token similarity = up to 20 points
      const textSim = this.calculateTokenSimilarity(candidate.description, existing.description);
      const textScore = Math.round(textSim * 20);

      const totalScore = amountScore + dateScore + textScore;

      if (totalScore >= 75 && totalScore > highestScore) {
        highestScore = totalScore;
        bestMatch = existing;
      }
    }

    if (bestMatch && highestScore >= 75) {
      return {
        action: 'RECONCILE_SUGGESTED',
        reason: `Probable match with existing manual transaction (${highestScore} pts)`,
        score: highestScore,
        matchedTransaction: bestMatch,
      };
    }

    // -------------------------------------------------------------
    // Default: Completely New Transaction
    // -------------------------------------------------------------
    return {
      action: 'NEW',
      hash: candidateHash,
    };
  }
}
