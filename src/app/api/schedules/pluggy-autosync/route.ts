import { handleSchedule } from '@vercel/schedules';
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';
import { syncPluggyItemInCloudForUser } from '@/lib/notifications/background-sync';

export const POST = handleSchedule(async (metadata) => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn(
      `[Schedule ${metadata.name}] Missing SUPABASE_SERVICE_ROLE_KEY; skipping background Pluggy auto-sync.`
    );
    return;
  }

  const supabase = createSupabaseAdmin(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const { data: connections } = await supabase
    .from('pluggy_connections')
    .select('user_id, item_id, connector_name');

  if (!connections || connections.length === 0) return;

  for (const conn of connections) {
    try {
      await syncPluggyItemInCloudForUser(
        supabase,
        conn.user_id,
        conn.item_id,
        conn.connector_name
      );
    } catch (err) {
      console.error(`[Schedule ${metadata.name}] Failed syncing item ${conn.item_id}:`, err);
    }
  }
});
