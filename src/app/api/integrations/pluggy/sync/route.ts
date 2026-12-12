import { NextRequest, NextResponse } from 'next/server.js';
import { PluggySyncEngine } from '../../../../../lib/pluggy/sync.ts';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { itemId, localAccountIdMap, fromDate, toDate, existingTransactions } = body;

    if (!itemId) {
      return NextResponse.json(
        { success: false, error: 'itemId is required' },
        { status: 400 }
      );
    }

    const syncEngine = new PluggySyncEngine();
    const result = await syncEngine.syncItem({
      itemId,
      localAccountIdMap,
      fromDate,
      toDate,
      existingTransactions,
    });

    return NextResponse.json({
      success: result.status !== 'ERROR',
      ...result,
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Internal error during Pluggy synchronization',
      },
      { status: 500 }
    );
  }
}
