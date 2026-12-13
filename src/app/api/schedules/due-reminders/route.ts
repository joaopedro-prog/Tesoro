import { handleSchedule } from '@vercel/schedules';
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';
import {
  evaluateDueReminders,
  getTodayISOInTimezone,
  sendPushToSubscriptions,
  type DueReminderRecord,
  type NotificationPrefs,
  type PushSubscriptionRecord,
} from '@/lib/notifications/push';

export const POST = handleSchedule(async (metadata) => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn(
      `[Schedule ${metadata.name}] Missing SUPABASE_SERVICE_ROLE_KEY; skipping background push run.`
    );
    return;
  }

  const supabase = createSupabaseAdmin(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  // Load all active push subscriptions grouped by user
  const { data: allSubs } = await supabase
    .from('push_subscriptions')
    .select('*')
    .eq('is_active', true);

  if (!allSubs || allSubs.length === 0) return;

  const subsByUser = new Map<string, PushSubscriptionRecord[]>();
  for (const sub of allSubs as PushSubscriptionRecord[]) {
    const list = subsByUser.get(sub.user_id) || [];
    list.push(sub);
    subsByUser.set(sub.user_id, list);
  }

  for (const [userId, userSubs] of Array.from(subsByUser.entries())) {
    const [{ data: prefs }, { data: reminders }] = await Promise.all([
      supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('due_reminders')
        .select('*')
        .eq('user_id', userId)
        .eq('is_paid', false),
    ]);

    const activePrefs: NotificationPrefs = prefs || {
      push_enabled: true,
      notify_3_days_before: true,
      notify_on_due_day: true,
      timezone: 'America/Sao_Paulo',
    };

    if (!activePrefs.push_enabled || !reminders || reminders.length === 0) {
      continue;
    }

    const todayISO = getTodayISOInTimezone(activePrefs.timezone || 'America/Sao_Paulo');
    const pending = evaluateDueReminders(
      reminders as DueReminderRecord[],
      todayISO,
      activePrefs
    );

    for (const item of pending) {
      const { data: existingLog } = await supabase
        .from('notification_logs')
        .select('id')
        .eq('user_id', userId)
        .eq('reminder_key', item.reminder.source_key)
        .eq('trigger_type', item.triggerType)
        .eq('sent_for_date', todayISO)
        .maybeSingle();

      if (existingLog) continue;

      const res = await sendPushToSubscriptions(
        userSubs,
        item.payload,
        async (expiredId) => {
          await supabase
            .from('push_subscriptions')
            .update({ is_active: false })
            .eq('id', expiredId);
        }
      );

      if (res.sent > 0) {
        await supabase.from('notification_logs').insert({
          user_id: userId,
          reminder_key: item.reminder.source_key,
          trigger_type: item.triggerType,
          sent_for_date: todayISO,
          title: item.payload.title,
          body: item.payload.body,
        });
      }
    }
  }
});
