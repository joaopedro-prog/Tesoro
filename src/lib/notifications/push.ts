import * as webpush from 'web-push';

export interface PushSubscriptionRecord {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  device_label?: string | null;
  is_active: boolean;
}

export interface DueReminderRecord {
  id?: string;
  user_id: string;
  source_key: string;
  kind: 'bill' | 'invoice';
  title: string;
  amount: number;
  due_date: string; // YYYY-MM-DD
  is_paid: boolean;
  url: string;
}

export interface NotificationPrefs {
  push_enabled: boolean;
  notify_3_days_before: boolean;
  notify_on_due_day: boolean;
  notify_new_transactions?: boolean;
  timezone: string;
}

export interface TransactionAlertInput {
  id: string;
  type: 'income' | 'expense' | 'credit_card_expense' | 'transfer_in' | 'transfer_out' | 'invoice_payment';
  amount: number;
  description: string;
  originName?: string;
}

export function buildTransactionPushPayload(tx: TransactionAlertInput): PushNotificationPayload {
  const amountStr = formatBRL(Math.abs(Number(tx.amount) || 0));
  const originSuffix = tx.originName ? ` • ${tx.originName}` : '';
  const desc = tx.description || 'Movimentação';
  const url = tx.id ? `/transacoes?tx=${encodeURIComponent(tx.id)}` : '/transacoes';

  if (tx.type === 'income') {
    return {
      title: `💚 Entrada detectada • +${amountStr}`,
      body: `${desc}${originSuffix}`,
      url,
      tag: `tx-${tx.id}`,
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-192x192.png',
    };
  }

  if (tx.type === 'credit_card_expense') {
    return {
      title: `💳 Saída detectada no cartão • -${amountStr}`,
      body: `${desc}${originSuffix}`,
      url,
      tag: `tx-${tx.id}`,
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-192x192.png',
    };
  }

  return {
    title: `💸 Saída detectada • -${amountStr}`,
    body: `${desc}${originSuffix}`,
    url,
    tag: `tx-${tx.id}`,
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
  };
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
  icon?: string;
  badge?: string;
  data?: Record<string, unknown>;
}

let vapidConfigured = false;

export function ensureVapidConfigured(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:contato@tesoro.app';

  if (!publicKey || !privateKey) {
    return false;
  }

  if (!vapidConfigured) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
  }
  return true;
}

export function getTodayISOInTimezone(timezone = 'America/Sao_Paulo'): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function diffDaysISO(targetDateISO: string, baseDateISO: string): number {
  const [ty, tm, td] = targetDateISO.slice(0, 10).split('-').map(Number);
  const [by, bm, bd] = baseDateISO.slice(0, 10).split('-').map(Number);
  const targetMs = Date.UTC(ty, (tm || 1) - 1, td || 1);
  const baseMs = Date.UTC(by, (bm || 1) - 1, bd || 1);
  return Math.round((targetMs - baseMs) / (1000 * 60 * 60 * 24));
}

function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value) || 0);
}

function formatDateBR(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export interface PendingNotification {
  reminder: DueReminderRecord;
  triggerType: '3_days' | 'due_today';
  payload: PushNotificationPayload;
}

export function evaluateDueReminders(
  reminders: DueReminderRecord[],
  todayISO: string,
  prefs: Pick<NotificationPrefs, 'notify_3_days_before' | 'notify_on_due_day'>
): PendingNotification[] {
  const results: PendingNotification[] = [];

  for (const r of reminders) {
    if (r.is_paid || !r.due_date) continue;
    const daysLeft = diffDaysISO(r.due_date, todayISO);
    const amountStr = formatBRL(r.amount);
    const dateStr = formatDateBR(r.due_date);

    if (daysLeft === 3 && prefs.notify_3_days_before) {
      results.push({
        reminder: r,
        triggerType: '3_days',
        payload: {
          title:
            r.kind === 'invoice'
              ? '💳 Fatura vence em 3 dias'
              : '⏳ Conta vence em 3 dias',
          body: `${r.title} (${amountStr}) vence em ${dateStr}.`,
          url: r.url || (r.kind === 'invoice' ? '/cartoes' : '/transacoes'),
          tag: `due-3d-${r.source_key}-${todayISO}`,
          icon: '/icons/icon-192x192.png',
          badge: '/icons/icon-192x192.png',
        },
      });
    } else if (daysLeft === 0 && prefs.notify_on_due_day) {
      results.push({
        reminder: r,
        triggerType: 'due_today',
        payload: {
          title:
            r.kind === 'invoice'
              ? '💳 Fatura vence hoje!'
              : '🔔 Conta vence hoje!',
          body: `Hoje é o dia de pagar ${r.title} (${amountStr}).`,
          url: r.url || (r.kind === 'invoice' ? '/cartoes' : '/transacoes'),
          tag: `due-today-${r.source_key}-${todayISO}`,
          icon: '/icons/icon-192x192.png',
          badge: '/icons/icon-192x192.png',
        },
      });
    }
  }

  return results;
}

export async function sendPushToSubscriptions(
  subscriptions: PushSubscriptionRecord[],
  payload: PushNotificationPayload,
  onExpired?: (subscriptionId: string) => Promise<void> | void
): Promise<{ sent: number; failed: number; expiredIds: string[] }> {
  if (!ensureVapidConfigured()) {
    throw new Error('VAPID keys are not configured on the server.');
  }

  const bodyStr = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || '/',
    tag: payload.tag || 'tesoro-notification',
    icon: payload.icon || '/icons/icon-192x192.png',
    badge: payload.badge || '/icons/icon-192x192.png',
    data: {
      url: payload.url || '/',
      ...(payload.data || {}),
    },
  });

  let sent = 0;
  let failed = 0;
  const expiredIds: string[] = [];

  await Promise.all(
    subscriptions
      .filter((s) => s.is_active)
      .map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            bodyStr
          );
          sent++;
        } catch (err: any) {
          const statusCode = err?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            expiredIds.push(sub.id);
            if (onExpired) await onExpired(sub.id);
          }
          failed++;
        }
      })
  );

  return { sent, failed, expiredIds };
}
