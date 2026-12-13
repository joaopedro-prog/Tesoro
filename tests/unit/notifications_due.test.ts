import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTransactionPushPayload,
  diffDaysISO,
  evaluateDueReminders,
  type DueReminderRecord,
} from '../../src/lib/notifications/push.ts';

describe('Push Notifications: Due Date Evaluation (3 days before & due today)', () => {
  const today = '2026-12-13';

  it('computes exact day difference between ISO dates', () => {
    assert.equal(diffDaysISO('2026-12-13', today), 0);
    assert.equal(diffDaysISO('2026-12-16', today), 3);
    assert.equal(diffDaysISO('2026-12-12', today), -1);
  });

  it('emits 3_days and due_today alerts for unpaid bills and invoices, ignoring paid or other dates', () => {
    const reminders: DueReminderRecord[] = [
      {
        user_id: 'u1',
        source_key: 'tx-1',
        kind: 'bill',
        title: 'Conta de Luz',
        amount: 210.5,
        due_date: '2026-12-16', // 3 days
        is_paid: false,
        url: '/transacoes?tx=tx-1',
      },
      {
        user_id: 'u1',
        source_key: 'inv-1',
        kind: 'invoice',
        title: 'Fatura Inter',
        amount: 1450.0,
        due_date: '2026-12-13', // today
        is_paid: false,
        url: '/cartoes',
      },
      {
        user_id: 'u1',
        source_key: 'tx-2',
        kind: 'bill',
        title: 'Internet (Já paga)',
        amount: 120.0,
        due_date: '2026-12-13',
        is_paid: true,
        url: '/transacoes',
      },
      {
        user_id: 'u1',
        source_key: 'tx-3',
        kind: 'bill',
        title: 'Aluguel (Daqui 5 dias)',
        amount: 2000.0,
        due_date: '2026-12-18',
        is_paid: false,
        url: '/transacoes',
      },
    ];

    const notifications = evaluateDueReminders(reminders, today, {
      notify_3_days_before: true,
      notify_on_due_day: true,
    });

    assert.equal(notifications.length, 2);
    assert.equal(notifications[0].triggerType, '3_days');
    assert.match(notifications[0].payload.title, /3 dias/);
    assert.match(notifications[0].payload.body, /Conta de Luz/);

    assert.equal(notifications[1].triggerType, 'due_today');
    assert.match(notifications[1].payload.title, /hoje/i);
    assert.match(notifications[1].payload.body, /Fatura Inter/);
  });

  it('respects user notification preferences toggles', () => {
    const reminders: DueReminderRecord[] = [
      {
        user_id: 'u1',
        source_key: 'tx-1',
        kind: 'bill',
        title: 'Água',
        amount: 90,
        due_date: '2026-12-16',
        is_paid: false,
        url: '/transacoes',
      },
    ];

    const disabled = evaluateDueReminders(reminders, today, {
      notify_3_days_before: false,
      notify_on_due_day: true,
    });
    assert.equal(disabled.length, 0);
  });

  it('builds formatted Entrada detectada / Saída detectada payloads for new transactions', () => {
    const incomePayload = buildTransactionPushPayload({
      id: 'tx-in-1',
      type: 'income',
      amount: 3500.5,
      description: 'Pix recebido - Cliente',
      originName: 'Inter',
    });
    assert.match(incomePayload.title, /Entrada detectada/);
    assert.match(incomePayload.title, /3\.500,50/);
    assert.match(incomePayload.body, /Pix recebido - Cliente • Inter/);

    const expensePayload = buildTransactionPushPayload({
      id: 'tx-out-1',
      type: 'expense',
      amount: 89.9,
      description: 'Supermercado',
      originName: 'Itaú',
    });
    assert.match(expensePayload.title, /Saída detectada/);
    assert.match(expensePayload.title, /89,90/);
    assert.match(expensePayload.body, /Supermercado • Itaú/);

    const cardPayload = buildTransactionPushPayload({
      id: 'tx-card-1',
      type: 'credit_card_expense',
      amount: 199.0,
      description: 'Assinatura',
      originName: 'Itaú Platinum',
    });
    assert.match(cardPayload.title, /Saída detectada no cartão/);
    assert.match(cardPayload.title, /199,00/);
  });
});
