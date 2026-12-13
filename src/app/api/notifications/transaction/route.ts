import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  buildTransactionPushPayload,
  getTodayISOInTimezone,
  sendPushToSubscriptions,
  type PushSubscriptionRecord,
  type TransactionAlertInput,
} from '@/lib/notifications/push';

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const rawList: TransactionAlertInput[] = Array.isArray(body.transactions)
      ? body.transactions
      : body.transaction
        ? [body.transaction]
        : [];

    const eligible = rawList
      .filter(
        (tx) =>
          tx &&
          tx.id &&
          Number(tx.amount) > 0 &&
          (tx.type === 'income' || tx.type === 'expense' || tx.type === 'credit_card_expense')
      )
      .slice(0, 10);

    if (eligible.length === 0) {
      return NextResponse.json({ sent: 0 });
    }

    const [{ data: prefs }, { data: subs }] = await Promise.all([
      supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('push_subscriptions')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_active', true),
    ]);

    const pushEnabled = prefs ? prefs.push_enabled !== false : true;
    const notifyNewTx = prefs ? prefs.notify_new_transactions !== false : true;

    if (!pushEnabled || !notifyNewTx || !subs || subs.length === 0) {
      return NextResponse.json({ sent: 0 });
    }

    const todayISO = getTodayISOInTimezone(prefs?.timezone || 'America/Sao_Paulo');
    let totalSent = 0;

    for (const tx of eligible) {
      const reminderKey = `tx-alert-${tx.id}`;
      const { data: existingLog } = await supabase
        .from('notification_logs')
        .select('id')
        .eq('user_id', user.id)
        .eq('reminder_key', reminderKey)
        .eq('trigger_type', 'new_transaction')
        .maybeSingle();

      if (existingLog) continue;

      const payload = buildTransactionPushPayload(tx);
      const res = await sendPushToSubscriptions(
        subs as PushSubscriptionRecord[],
        payload,
        async (expiredId) => {
          await supabase
            .from('push_subscriptions')
            .update({ is_active: false })
            .eq('id', expiredId)
            .eq('user_id', user.id);
        }
      );

      if (res.sent > 0) {
        totalSent += res.sent;
        await supabase.from('notification_logs').insert({
          user_id: user.id,
          reminder_key: reminderKey,
          trigger_type: 'new_transaction',
          sent_for_date: todayISO,
          title: payload.title,
          body: payload.body,
        });
      }
    }

    return NextResponse.json({ sent: totalSent });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
