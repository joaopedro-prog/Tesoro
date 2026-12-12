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

    // Process event asynchronously or inline
    if (itemId && (event === 'transactions/new' || event === 'item/updated')) {
      const syncEngine = new PluggySyncEngine();
      // Execute background sync for this item
      await syncEngine.syncItem({ itemId }).catch((err) => {
        console.error(`[Pluggy Webhook] Background sync error for item ${itemId}:`, err);
      });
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
