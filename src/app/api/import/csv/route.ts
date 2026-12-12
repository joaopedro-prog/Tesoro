import { NextRequest, NextResponse } from 'next/server.js';
import { CSVSniffer } from '../../../../lib/parsers/csv.ts';
import type { DeduplicationCandidate } from '../../../../lib/deduplication/engine.ts';
import { DeduplicationEngine } from '../../../../lib/deduplication/engine.ts';

export async function POST(req: NextRequest) {
  try {
    let rawContent: string | null = null;
    let targetAccountId = 'default';
    let existingTransactions: DeduplicationCandidate[] = [];

    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      if (!file) {
        return NextResponse.json(
          { success: false, error: 'No file provided in form data' },
          { status: 400 }
        );
      }
      rawContent = await file.text();
      targetAccountId = (formData.get('accountId') as string) || targetAccountId;
    } else {
      const json = await req.json();
      if (!json.content) {
        return NextResponse.json(
          { success: false, error: 'Missing content field in JSON body' },
          { status: 400 }
        );
      }
      rawContent = json.content;
      targetAccountId = json.accountId || targetAccountId;
      existingTransactions = json.existingTransactions || [];
    }

    if (!rawContent) {
      return NextResponse.json(
        { success: false, error: 'No CSV content provided' },
        { status: 400 }
      );
    }

    const statement = CSVSniffer.parse(rawContent);

    // Evaluate deduplication against provided existing records
    const newItems: any[] = [];
    const duplicateItems: any[] = [];
    const reconciliationItems: any[] = [];

    for (const tx of statement.transactions) {
      const candidate: DeduplicationCandidate = {
        account_id: targetAccountId,
        external_id: tx.identifier,
        date: tx.date,
        amount: tx.amount,
        description: tx.description,
        category: tx.category,
        type: tx.amount >= 0 ? 'income' : 'expense',
      };

      const resolution = DeduplicationEngine.evaluateTransaction(
        candidate,
        existingTransactions
      );

      if (resolution.action === 'DUPLICATE_FITID' || resolution.action === 'DUPLICATE_HASH') {
        duplicateItems.push({ transaction: tx, resolution });
      } else if (resolution.action === 'RECONCILE_SUGGESTED') {
        reconciliationItems.push({ transaction: tx, resolution });
      } else {
        newItems.push({ transaction: tx, resolution });
      }
    }

    return NextResponse.json({
      success: true,
      statement: {
        delimiter: statement.delimiter,
        hasHeaders: statement.hasHeaders,
        totalParsed: statement.transactions.length,
      },
      evaluation: {
        newCount: newItems.length,
        duplicateCount: duplicateItems.length,
        reconcileCount: reconciliationItems.length,
        newItems,
        duplicateItems,
        reconciliationItems,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to parse CSV statement' },
      { status: 500 }
    );
  }
}
