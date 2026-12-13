import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  sendPushToSubscriptions,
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

    const { data: subs, error } = await supabase
      .from('push_subscriptions')
      .select('*')
      .eq('user_id', user.id)
      .eq('is_active', true);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (!subs || subs.length === 0) {
      return NextResponse.json(
        { error: 'Nenhum dispositivo inscrito para receber notificações ainda.' },
        { status: 400 }
      );
    }

    const result = await sendPushToSubscriptions(
      subs as PushSubscriptionRecord[],
      {
        title: '⚡ Tesoro • Notificação Ativa',
        body: 'Tudo certo! Você receberá alertas 3 dias antes e no dia de cada conta ou fatura.',
        url: '/configuracoes',
        tag: `test-${Date.now()}`,
      },
      async (expiredId) => {
        await supabase
          .from('push_subscriptions')
          .update({ is_active: false })
          .eq('id', expiredId)
          .eq('user_id', user.id);
      }
    );

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
