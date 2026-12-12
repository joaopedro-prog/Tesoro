-- ============================================================================
-- PROJETO MEU FINANCEIRO - POLÍTICAS ROW-LEVEL SECURITY (RLS)
-- Migration: 0003_rls_policies.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- HABILITAR RLS EM 100% DAS TABELAS DO ESQUEMA PÚBLICO
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.credit_cards enable row level security;
alter table public.credit_card_invoices enable row level security;
alter table public.installment_groups enable row level security;
alter table public.transactions enable row level security;
alter table public.transfers enable row level security;
alter table public.tags enable row level security;
alter table public.transaction_tags enable row level security;
alter table public.attachments enable row level security;
alter table public.audit_logs enable row level security;
alter table public.pluggy_connections enable row level security;
alter table public.import_batches enable row level security;

-- ----------------------------------------------------------------------------
-- 1. PROFILES
-- ----------------------------------------------------------------------------
create policy "profiles_select_policy" on public.profiles
    for select to authenticated
    using ((select auth.uid()) = id);

create policy "profiles_update_policy" on public.profiles
    for update to authenticated
    using ((select auth.uid()) = id)
    with check ((select auth.uid()) = id);

create policy "profiles_insert_policy" on public.profiles
    for insert to authenticated
    with check ((select auth.uid()) = id);

-- ----------------------------------------------------------------------------
-- 2. ACCOUNTS
-- ----------------------------------------------------------------------------
create policy "accounts_all_policy" on public.accounts
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 3. CATEGORIES (Suporte a categorias do sistema e personalizadas pelo usuário)
-- ----------------------------------------------------------------------------
create policy "categories_select_policy" on public.categories
    for select to authenticated
    using (is_system_default = true or (select auth.uid()) = user_id);

create policy "categories_modify_policy" on public.categories
    for all to authenticated
    using ((select auth.uid()) = user_id and is_system_default = false)
    with check ((select auth.uid()) = user_id and is_system_default = false);

-- ----------------------------------------------------------------------------
-- 4. CREDIT CARDS
-- ----------------------------------------------------------------------------
create policy "credit_cards_all_policy" on public.credit_cards
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 5. CREDIT CARD INVOICES
-- ----------------------------------------------------------------------------
create policy "cc_invoices_all_policy" on public.credit_card_invoices
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 6. INSTALLMENT GROUPS
-- ----------------------------------------------------------------------------
create policy "installment_groups_all_policy" on public.installment_groups
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 7. TRANSACTIONS
-- ----------------------------------------------------------------------------
create policy "transactions_all_policy" on public.transactions
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 8. TRANSFERS
-- ----------------------------------------------------------------------------
create policy "transfers_all_policy" on public.transfers
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 9. TAGS & TRANSACTION_TAGS
-- ----------------------------------------------------------------------------
create policy "tags_all_policy" on public.tags
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy "tx_tags_select_policy" on public.transaction_tags
    for select to authenticated
    using (exists (
        select 1 from public.transactions t
        where t.id = transaction_tags.transaction_id and t.user_id = (select auth.uid())
    ));

create policy "tx_tags_modify_policy" on public.transaction_tags
    for all to authenticated
    using (exists (
        select 1 from public.transactions t
        where t.id = transaction_tags.transaction_id and t.user_id = (select auth.uid())
    ))
    with check (exists (
        select 1 from public.transactions t
        where t.id = transaction_tags.transaction_id and t.user_id = (select auth.uid())
    ));

-- ----------------------------------------------------------------------------
-- 10. ATTACHMENTS
-- ----------------------------------------------------------------------------
create policy "attachments_all_policy" on public.attachments
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 11. AUDIT LOGS
-- ----------------------------------------------------------------------------
create policy "audit_logs_select_policy" on public.audit_logs
    for select to authenticated
    using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 12. PLUGGY CONNECTIONS
-- ----------------------------------------------------------------------------
create policy "pluggy_connections_all_policy" on public.pluggy_connections
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 13. IMPORT BATCHES
-- ----------------------------------------------------------------------------
create policy "import_batches_all_policy" on public.import_batches
    for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);
