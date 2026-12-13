-- Migration: 0004_push_notifications.sql
-- Web Push subscriptions, due reminders, preferences, and deduplicated notification logs

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  device_label text,
  user_agent text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_subscriptions_user_endpoint_unique unique (user_id, endpoint)
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "push_subscriptions_insert_own" on public.push_subscriptions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "push_subscriptions_update_own" on public.push_subscriptions
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.due_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_key text not null,
  kind text not null check (kind in ('bill', 'invoice')),
  title text not null,
  amount numeric(14, 2) not null default 0,
  due_date date not null,
  is_paid boolean not null default false,
  url text not null default '/transacoes',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint due_reminders_user_source_unique unique (user_id, source_key)
);

create index if not exists due_reminders_user_due_idx on public.due_reminders(user_id, due_date) where is_paid = false;

alter table public.due_reminders enable row level security;

create policy "due_reminders_select_own" on public.due_reminders
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "due_reminders_insert_own" on public.due_reminders
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "due_reminders_update_own" on public.due_reminders
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "due_reminders_delete_own" on public.due_reminders
  for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  push_enabled boolean not null default true,
  notify_3_days_before boolean not null default true,
  notify_on_due_day boolean not null default true,
  timezone text not null default 'America/Sao_Paulo',
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;

create policy "notification_prefs_select_own" on public.notification_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "notification_prefs_insert_own" on public.notification_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "notification_prefs_update_own" on public.notification_preferences
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reminder_key text not null,
  trigger_type text not null check (trigger_type in ('3_days', 'due_today', 'manual', 'custom')),
  sent_for_date date not null,
  title text not null,
  body text not null,
  sent_at timestamptz not null default now(),
  constraint notification_logs_dedupe_unique unique (user_id, reminder_key, trigger_type, sent_for_date)
);

create index if not exists notification_logs_user_idx on public.notification_logs(user_id, sent_at desc);

alter table public.notification_logs enable row level security;

create policy "notification_logs_select_own" on public.notification_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "notification_logs_insert_own" on public.notification_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
