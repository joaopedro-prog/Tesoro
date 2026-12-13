-- Migration: 0006_user_finance_state.sql
-- Cross-device cloud persistence for accounts, cards, invoices, transactions, and Pluggy items

create table if not exists public.user_finance_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_finance_state enable row level security;

create policy "user_finance_state_select_own" on public.user_finance_state
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "user_finance_state_insert_own" on public.user_finance_state
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "user_finance_state_update_own" on public.user_finance_state
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "user_finance_state_delete_own" on public.user_finance_state
  for delete to authenticated using ((select auth.uid()) = user_id);
