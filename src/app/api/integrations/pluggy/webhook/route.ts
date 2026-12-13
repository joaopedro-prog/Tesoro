import { NextRequest, NextResponse } from 'next/server.js';
import { PluggyClient } from '../../../../../lib/pluggy/client.ts';
import { PluggySyncEngine } from '../../../../../lib/pluggy/sync.ts';

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-pluggy-signature');

    // Webhook cryptographic authentication
    const isValid = PluggyClient.validateWebhookSignature(rawBody, signature);
    if (!isValid) {
      return NextResponse.json(
        { error: 'Invalid webhook signature' },
        { status: 401 }
      );
    }

    let payload: { event: string; itemId?: string; data?: any } = { event: 'unknown' };
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: 'Malformed JSON payload' },
        { status: 400 }
      );
    }

    const { event, itemId } = payload;

    // Process event inline & push alerts to cloud state if service role is configured
    if (
      itemId &&
      (event === 'transactions/new' ||
        event === 'transactions/created' ||
        event === 'item/updated')
    ) {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

      if (supabaseUrl && serviceRoleKey) {
        try {
          const { createClient: createSupabaseAdmin } = await import('@supabase/supabase-js');
          const { syncPluggyItemInCloudForUser } = await import(
            '../../../../../lib/notifications/background-sync.ts'
          );
          const supabase = createSupabaseAdmin(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false },
          });
          const { data: conn } = await supabase
            .from('pluggy_connections')
            .select('user_id, connector_name')
            .eq('item_id', itemId)
            .maybeSingle();

          if (conn?.user_id) {
            await syncPluggyItemInCloudForUser(
              supabase,
              conn.user_id,
              itemId,
              conn.connector_name
            );
          }
        } catch (err) {
          console.error(`[Pluggy Webhook] Cloud sync error for item ${itemId}:`, err);
        }
      } else {
        const syncEngine = new PluggySyncEngine();
        await syncEngine.syncItem({ itemId }).catch((err) => {
          console.error(`[Pluggy Webhook] Background sync error for item ${itemId}:`, err);
        });
      }
    }

    return NextResponse.json({
      received: true,
      event,
      itemId,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Webhook processing failed' },
      { status: 500 }
    );
  }
}
