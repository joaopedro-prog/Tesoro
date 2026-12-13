-- Migration: 0005_notify_new_transactions.sql
-- Add notify_new_transactions preference and allow 'new_transaction' in notification_logs

alter table public.notification_preferences
  add column if not exists notify_new_transactions boolean not null default true;

alter table public.notification_logs
  drop constraint if exists notification_logs_trigger_type_check;

alter table public.notification_logs
  add constraint notification_logs_trigger_type_check
  check (trigger_type in ('3_days', 'due_today', 'new_transaction', 'manual', 'custom'));
