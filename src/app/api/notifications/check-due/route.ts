import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  evaluateDueReminders,
  getTodayISOInTimezone,
  sendPushToSubscriptions,
  type DueReminderRecord,
  type PushSubscriptionRecord,
} from '@/lib/notifications/push';

export async function POST() {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [{ data: prefs }, { data: subs }, { data: reminders }] = await Promise.all([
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
      supabase
        .from('due_reminders')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_paid', false),
    ]);

    const activePrefs = prefs || {
      push_enabled: true,
      notify_3_days_before: true,
      notify_on_due_day: true,
      timezone: 'America/Sao_Paulo',
    };

    if (!activePrefs.push_enabled || !subs || subs.length === 0) {
      return NextResponse.json({ checked: reminders?.length || 0, sent: 0 });
    }

    const todayISO = getTodayISOInTimezone(activePrefs.timezone || 'America/Sao_Paulo');
    const pending = evaluateDueReminders(
      (reminders || []) as DueReminderRecord[],
      todayISO,
      activePrefs
    );

    let totalSent = 0;
    for (const item of pending) {
      const { data: existingLog } = await supabase
        .from('notification_logs')
        .select('id')
        .eq('user_id', user.id)
        .eq('reminder_key', item.reminder.source_key)
        .eq('trigger_type', item.triggerType)
        .eq('sent_for_date', todayISO)
        .maybeSingle();

      if (existingLog) continue;

      const res = await sendPushToSubscriptions(
        subs as PushSubscriptionRecord[],
        item.payload,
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
          reminder_key: item.reminder.source_key,
          trigger_type: item.triggerType,
          sent_for_date: todayISO,
          title: item.payload.title,
          body: item.payload.body,
        });
      }
    }

    return NextResponse.json({
      checked: reminders?.length || 0,
      matched: pending.length,
      sent: totalSent,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
