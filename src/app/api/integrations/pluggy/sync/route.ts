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

    // Persist Pluggy connection server-side in Supabase when running in an authenticated request
    if (result.status !== 'ERROR') {
      try {
        const { createClient } = await import('../../../../../lib/supabase/server.ts');
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          await supabase.from('pluggy_connections').upsert(
            {
              user_id: user.id,
              item_id: itemId,
              connector_id: 0,
              connector_name: result.connectorName || 'Banco Conectado',
              status: 'ACTIVE',
              last_synced_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,item_id' }
          );
        }
      } catch {
        // Non-blocking in standalone test execution
      }
    }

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
