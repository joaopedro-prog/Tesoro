import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [{ data: subscriptions }, { data: preferences }, { data: logs }] = await Promise.all([
      supabase
        .from('push_subscriptions')
        .select('id, endpoint, device_label, is_active, updated_at')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .order('updated_at', { ascending: false }),
      supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('notification_logs')
        .select('id, trigger_type, title, body, sent_for_date, sent_at')
        .eq('user_id', user.id)
        .order('sent_at', { ascending: false })
        .limit(10),
    ]);

    return NextResponse.json({
      subscriptions: subscriptions || [],
      preferences: preferences || {
        push_enabled: true,
        notify_3_days_before: true,
        notify_on_due_day: true,
        notify_new_transactions: true,
        timezone: 'America/Sao_Paulo',
      },
      logs: logs || [],
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const subscription = body.subscription;
    const deviceLabel = body.deviceLabel || 'Navegador';

    if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
      return NextResponse.json({ error: 'Invalid push subscription payload' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('push_subscriptions')
      .upsert(
        {
          user_id: user.id,
          endpoint: subscription.endpoint,
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
          device_label: String(deviceLabel).slice(0, 100),
          user_agent: request.headers.get('user-agent')?.slice(0, 250) || null,
          is_active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,endpoint' }
      )
      .select('id, endpoint, device_label, is_active')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // Ensure default preferences row exists
    await supabase.from('notification_preferences').upsert(
      {
        user_id: user.id,
        push_enabled: true,
        notify_3_days_before: true,
        notify_on_due_day: true,
        notify_new_transactions: true,
        timezone: 'America/Sao_Paulo',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id', ignoreDuplicates: true }
    );

    return NextResponse.json({ subscription: data }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { data, error } = await supabase
      .from('notification_preferences')
      .upsert(
        {
          user_id: user.id,
          push_enabled: body.push_enabled !== false,
          notify_3_days_before: body.notify_3_days_before !== false,
          notify_on_due_day: body.notify_on_due_day !== false,
          notify_new_transactions: body.notify_new_transactions !== false,
          timezone: body.timezone || 'America/Sao_Paulo',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ preferences: data });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const endpoint = body.endpoint;

    if (!endpoint) {
      return NextResponse.json({ error: 'endpoint is required' }, { status: 400 });
    }

    await supabase
      .from('push_subscriptions')
      .delete()
      .eq('user_id', user.id)
      .eq('endpoint', endpoint);

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
