'use client';

import * as React from 'react';
import {
  Bell,
  BellOff,
  Send,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import {
  getCurrentPushSubscription,
  isPushSupported,
  subscribeDeviceToPush,
  unsubscribeDeviceFromPush,
} from '@/lib/notifications/client';
import { cn } from '@/lib/utils';

interface SavedSub {
  id: string;
  endpoint: string;
  device_label: string;
  updated_at: string;
}

interface NotificationLog {
  id: string;
  trigger_type: string;
  title: string;
  body: string;
  sent_at: string;
}

export function NotificationSettingsCard() {
  const [supported, setSupported] = React.useState(false);
  const [isSubscribedHere, setIsSubscribedHere] = React.useState(false);
  const [pushEnabled, setPushEnabled] = React.useState(true);
  const [notify3Days, setNotify3Days] = React.useState(true);
  const [notifyDueToday, setNotifyDueToday] = React.useState(true);
  const [notifyNewTx, setNotifyNewTx] = React.useState(true);
  const [devices, setDevices] = React.useState<SavedSub[]>([]);
  const [logs, setLogs] = React.useState<NotificationLog[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const loadStatus = React.useCallback(async () => {
    try {
      const ok = isPushSupported();
      setSupported(ok);
      if (ok) {
        const currentSub = await getCurrentPushSubscription();
        setIsSubscribedHere(Boolean(currentSub));
      }

      const res = await fetch('/api/notifications/subscribe');
      if (res.ok) {
        const data = await res.json();
        setDevices(data.subscriptions || []);
        setLogs(data.logs || []);
        if (data.preferences) {
          setPushEnabled(data.preferences.push_enabled !== false);
          setNotify3Days(data.preferences.notify_3_days_before !== false);
          setNotifyDueToday(data.preferences.notify_on_due_day !== false);
          setNotifyNewTx(data.preferences.notify_new_transactions !== false);
        }
      }
    } catch {
      // Ignore
    }
  }, []);

  React.useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleToggleDevice = async () => {
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      if (isSubscribedHere) {
        await unsubscribeDeviceFromPush();
        setIsSubscribedHere(false);
        setStatusMsg('Notificações desativadas neste aparelho.');
      } else {
        await subscribeDeviceToPush();
        setIsSubscribedHere(true);
        setStatusMsg('Aparelho conectado! Notificações push ativadas.');
      }
      await loadStatus();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Não foi possível alterar as notificações.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendTest = async () => {
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/notifications/test', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao enviar notificação de teste.');
      }
      setStatusMsg(`Notificação de teste enviada para ${data.sent} aparelho(s)!`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao enviar teste.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckDueNow = async () => {
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/notifications/check-due', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao verificar vencimentos.');
      }
      setStatusMsg(
        `Verificados ${data.checked} lembrete(s): ${data.sent} notificação(ões) disparada(s).`
      );
      await loadStatus();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao verificar vencimentos.');
    } finally {
      setLoading(false);
    }
  };

  const updatePref = async (patch: {
    push_enabled?: boolean;
    notify_3_days_before?: boolean;
    notify_on_due_day?: boolean;
    notify_new_transactions?: boolean;
  }) => {
    const next = {
      push_enabled: patch.push_enabled ?? pushEnabled,
      notify_3_days_before: patch.notify_3_days_before ?? notify3Days,
      notify_on_due_day: patch.notify_on_due_day ?? notifyDueToday,
      notify_new_transactions: patch.notify_new_transactions ?? notifyNewTx,
    };
    setPushEnabled(next.push_enabled);
    setNotify3Days(next.notify_3_days_before);
    setNotifyDueToday(next.notify_on_due_day);
    setNotifyNewTx(next.notify_new_transactions);

    await fetch('/api/notifications/subscribe', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    }).catch(() => {});
  };

  return (
    <Card id="notificacoes" className="space-y-4">
      <CardHeader className="pb-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-400" />
              Notificações Push (PC & Celular)
            </CardTitle>
            <CardDescription>
              Alertas nativos do sistema operacional 3 dias antes e no dia do vencimento
            </CardDescription>
          </div>
          <Badge variant={isSubscribedHere ? 'success' : 'outline'}>
            {isSubscribedHere ? 'Ativo neste aparelho' : 'Inativo neste aparelho'}
          </Badge>
        </div>
      </CardHeader>

      {statusMsg && (
        <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          type="button"
          size="sm"
          disabled={!supported || loading}
          onClick={handleToggleDevice}
          className={cn(
            'rounded-full gap-1.5',
            isSubscribedHere
              ? 'bg-secondary text-foreground hover:bg-secondary/80'
              : 'bg-foreground text-background hover:bg-foreground/90'
          )}
        >
          {isSubscribedHere ? (
            <>
              <BellOff className="w-3.5 h-3.5" />
              <span>Desativar neste aparelho</span>
            </>
          ) : (
            <>
              <Bell className="w-3.5 h-3.5" />
              <span>Ativar Notificações neste Aparelho</span>
            </>
          )}
        </Button>

        {devices.length > 0 && (
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={handleSendTest}
              className="rounded-full gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Testar Push</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={handleCheckDueNow}
              className="rounded-full gap-1.5"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
              <span>Verificar Vencimentos</span>
            </Button>
          </>
        )}
      </div>

      {/* Rules */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
        <button
          type="button"
          onClick={() => updatePref({ notify_new_transactions: !notifyNewTx })}
          className={cn(
            'rounded-2xl border p-3.5 flex items-center justify-between gap-3 text-left transition-colors',
            notifyNewTx
              ? 'bg-secondary/70 border-violet-500/30'
              : 'bg-secondary/30 border-border/50 opacity-70'
          )}
        >
          <div>
            <div className="text-xs font-semibold text-foreground">Novas movimentações</div>
            <div className="text-[11px] text-muted-foreground">
              Entrada ou saída detectada
            </div>
          </div>
          <Badge variant={notifyNewTx ? 'info' : 'outline'}>
            {notifyNewTx ? 'Ativo' : 'Off'}
          </Badge>
        </button>

        <button
          type="button"
          onClick={() => updatePref({ notify_3_days_before: !notify3Days })}
          className={cn(
            'rounded-2xl border p-3.5 flex items-center justify-between gap-3 text-left transition-colors',
            notify3Days
              ? 'bg-secondary/70 border-blue-500/30'
              : 'bg-secondary/30 border-border/50 opacity-70'
          )}
        >
          <div>
            <div className="text-xs font-semibold text-foreground">Faltando 3 dias</div>
            <div className="text-[11px] text-muted-foreground">
              Avisa 3 dias antes do vencimento
            </div>
          </div>
          <Badge variant={notify3Days ? 'info' : 'outline'}>
            {notify3Days ? 'Ativo' : 'Off'}
          </Badge>
        </button>

        <button
          type="button"
          onClick={() => updatePref({ notify_on_due_day: !notifyDueToday })}
          className={cn(
            'rounded-2xl border p-3.5 flex items-center justify-between gap-3 text-left transition-colors',
            notifyDueToday
              ? 'bg-secondary/70 border-emerald-500/30'
              : 'bg-secondary/30 border-border/50 opacity-70'
          )}
        >
          <div>
            <div className="text-xs font-semibold text-foreground">No dia do vencimento</div>
            <div className="text-[11px] text-muted-foreground">
              Lembrete de &ldquo;pagar hoje&rdquo; às 08:00
            </div>
          </div>
          <Badge variant={notifyDueToday ? 'success' : 'outline'}>
            {notifyDueToday ? 'Ativo' : 'Off'}
          </Badge>
        </button>
      </div>

      {/* Connected Devices */}
      {devices.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-border/50">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Aparelhos conectados ({devices.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {devices.map((d) => (
              <div
                key={d.id}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-secondary/70 border border-border/60 text-xs text-foreground"
              >
                <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                <span>{d.device_label || 'Dispositivo'}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Logs */}
      {logs.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-border/50">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Últimas notificações enviadas
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {logs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl bg-secondary/50 border border-border/50 px-3 py-2 text-xs"
              >
                <div className="font-semibold text-foreground">{log.title}</div>
                <div className="text-muted-foreground">{log.body}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="text-[11px] text-muted-foreground pt-1">
        No iPhone/iPad (iOS 16.4+), toque em <strong>Compartilhar → Adicionar à Tela de Início</strong> e abra o app pela tela inicial para ativar as notificações nativas.
      </div>
    </Card>
  );
}
