-- ============================================================================
-- PROJETO MEU FINANCEIRO - DDL OFICIAL SUPABASE POSTGRESQL (14 ENTIDADES)
-- Migration: 0001_initial_schema.sql
-- ============================================================================

-- Habilitar extensões necessárias
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PERFIS DE USUÁRIO (profiles)
-- ----------------------------------------------------------------------------
create table public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    full_name text,
    currency text not null default 'BRL',
    theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
    monthly_closing_day integer not null default 1 check (monthly_closing_day between 1 and 31),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. CONTAS BANCÁRIAS E CARTEIRAS (accounts)
-- ----------------------------------------------------------------------------
create table public.accounts (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    name text not null,
    type text not null check (type in ('checking', 'savings', 'investment', 'cash', 'other')),
    initial_balance numeric(14, 2) not null default 0.00,
    current_balance numeric(14, 2) not null default 0.00,
    color text,
    icon text,
    institution text,
    is_active boolean not null default true,
    include_in_net_worth boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index accounts_user_id_idx on public.accounts(user_id);
create index accounts_user_type_idx on public.accounts(user_id, type);

-- ----------------------------------------------------------------------------
-- 3. CATEGORIAS E SUBCATEGORIAS (categories)
-- ----------------------------------------------------------------------------
create table public.categories (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users(id) on delete cascade,
    parent_id uuid references public.categories(id) on delete cascade,
    name text not null,
    type text not null check (type in ('income', 'expense')),
    icon text,
    color text,
    is_system_default boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint chk_categories_system_owner check (
        (is_system_default = true and user_id is null) or
        (is_system_default = false and user_id is not null)
    ),
    constraint categories_user_parent_name_unique unique nulls not distinct (user_id, parent_id, name)
);

create index categories_user_id_idx on public.categories(user_id);
create index categories_parent_id_idx on public.categories(parent_id);

-- ----------------------------------------------------------------------------
-- 4. CARTÕES DE CRÉDITO (credit_cards)
-- ----------------------------------------------------------------------------
create table public.credit_cards (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    name text not null,
    limit_amount numeric(14, 2) not null check (limit_amount >= 0),
    closing_day integer not null check (closing_day between 1 and 31),
    due_day integer not null check (due_day between 1 and 31),
    default_payment_account_id uuid references public.accounts(id) on delete set null,
    brand text check (brand in ('visa', 'mastercard', 'elo', 'amex', 'hipercard', 'other')),
    color text,
    icon text,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index credit_cards_user_id_idx on public.credit_cards(user_id);
create index credit_cards_default_acc_idx on public.credit_cards(default_payment_account_id);

-- ----------------------------------------------------------------------------
-- 5. FATURAS DE CARTÃO DE CRÉDITO (credit_card_invoices)
-- ----------------------------------------------------------------------------
create table public.credit_card_invoices (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    credit_card_id uuid not null references public.credit_cards(id) on delete cascade,
    reference_month integer not null check (reference_month between 1 and 12),
    reference_year integer not null check (reference_year between 2000 and 2100),
    closing_date date not null,
    due_date date not null,
    status text not null default 'open' check (status in ('open', 'closed', 'paid', 'partially_paid', 'overdue')),
    total_amount numeric(14, 2) not null default 0.00,
    paid_amount numeric(14, 2) not null default 0.00,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint cc_invoices_card_period_unique unique (credit_card_id, reference_year, reference_month),
    constraint chk_invoice_dates check (due_date > closing_date)
);

create index cc_invoices_user_id_idx on public.credit_card_invoices(user_id);
create index cc_invoices_card_id_idx on public.credit_card_invoices(credit_card_id);
create index cc_invoices_status_idx on public.credit_card_invoices(credit_card_id, status);

-- ----------------------------------------------------------------------------
-- 6. GRUPOS DE PARCELAMENTO (installment_groups)
-- ----------------------------------------------------------------------------
create table public.installment_groups (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    description text not null,
    total_amount numeric(14, 2) not null check (total_amount > 0),
    total_installments integer not null check (total_installments >= 2),
    base_installment_value numeric(14, 2) not null check (base_installment_value > 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index installment_groups_user_id_idx on public.installment_groups(user_id);

-- ----------------------------------------------------------------------------
-- 7. TRANSAÇÕES PRINCIPAIS (transactions)
-- ----------------------------------------------------------------------------
create table public.transactions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    type text not null check (type in (
        'income', 
        'expense', 
        'transfer_out', 
        'transfer_in', 
        'credit_card_expense', 
        'invoice_payment'
    )),
    account_id uuid references public.accounts(id) on delete restrict,
    credit_card_id uuid references public.credit_cards(id) on delete restrict,
    invoice_id uuid references public.credit_card_invoices(id) on delete set null,
    category_id uuid references public.categories(id) on delete set null,
    installment_group_id uuid references public.installment_groups(id) on delete cascade,
    amount numeric(14, 2) not null check (amount > 0),
    description text not null,
    notes text,
    competence_date date not null,
    settlement_date date,
    status text not null default 'completed' check (status in ('pending', 'completed', 'cancelled')),
    installment_number integer check (installment_number is null or installment_number >= 1),
    total_installments integer check (total_installments is null or total_installments >= 1),
    recurrence_rule text,
    external_source text check (external_source in ('manual', 'ofx', 'csv', 'pluggy', 'pluggy_mock')),
    external_id text,
    is_reconciled boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    
    constraint chk_trans_account_or_card check (
        (type in ('income', 'expense', 'transfer_out', 'transfer_in', 'invoice_payment') and account_id is not null) or
        (type = 'credit_card_expense' and credit_card_id is not null)
    ),
    constraint chk_trans_invoice_link check (
        (type = 'credit_card_expense' and invoice_id is not null) or
        (type <> 'credit_card_expense')
    )
);

create index trans_user_id_idx on public.transactions(user_id);
create index trans_account_id_idx on public.transactions(account_id);
create index trans_card_id_idx on public.transactions(credit_card_id);
create index trans_invoice_id_idx on public.transactions(invoice_id);
create index trans_category_id_idx on public.transactions(category_id);
create index trans_installment_grp_idx on public.transactions(installment_group_id);
create index trans_user_competence_idx on public.transactions(user_id, competence_date);
create index trans_user_type_status_idx on public.transactions(user_id, type, status);
create unique index trans_account_external_id_idx on public.transactions(account_id, external_id) where external_id is not null;

-- ----------------------------------------------------------------------------
-- 8. TRANSFERÊNCIAS VINCULADAS (transfers)
-- ----------------------------------------------------------------------------
create table public.transfers (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    source_account_id uuid not null references public.accounts(id) on delete restrict,
    destination_account_id uuid not null references public.accounts(id) on delete restrict,
    source_transaction_id uuid not null unique references public.transactions(id) on delete cascade,
    destination_transaction_id uuid not null unique references public.transactions(id) on delete cascade,
    amount numeric(14, 2) not null check (amount > 0),
    fee numeric(14, 2) not null default 0.00 check (fee >= 0),
    transfer_date date not null,
    created_at timestamptz not null default now(),
    constraint chk_transfers_distinct_accounts check (source_account_id <> destination_account_id)
);

create index transfers_user_id_idx on public.transfers(user_id);
create index transfers_source_acc_idx on public.transfers(source_account_id);
create index transfers_dest_acc_idx on public.transfers(destination_account_id);

-- ----------------------------------------------------------------------------
-- 9. TAGS (tags) & RELACIONAMENTO N:N (transaction_tags)
-- ----------------------------------------------------------------------------
create table public.tags (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    name text not null,
    color text,
    created_at timestamptz not null default now(),
    constraint tags_user_name_unique unique (user_id, name)
);

create index tags_user_id_idx on public.tags(user_id);

create table public.transaction_tags (
    transaction_id uuid not null references public.transactions(id) on delete cascade,
    tag_id uuid not null references public.tags(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (transaction_id, tag_id)
);

create index tx_tags_tag_id_idx on public.transaction_tags(tag_id);

-- ----------------------------------------------------------------------------
-- 10. ANEXOS DE COMPROVANTES (attachments)
-- ----------------------------------------------------------------------------
create table public.attachments (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    transaction_id uuid not null references public.transactions(id) on delete cascade,
    file_name text not null,
    file_size_bytes bigint not null,
    mime_type text not null,
    storage_path text not null,
    created_at timestamptz not null default now()
);

create index attachments_user_id_idx on public.attachments(user_id);
create index attachments_trans_id_idx on public.attachments(transaction_id);

-- ----------------------------------------------------------------------------
-- 11. AUDITORIA E LOGS DE ALTERAÇÃO (audit_logs)
-- ----------------------------------------------------------------------------
create table public.audit_logs (
    id bigint generated always as identity primary key,
    user_id uuid references auth.users(id) on delete set null,
    table_name text not null,
    record_id uuid not null,
    action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
    old_data jsonb,
    new_data jsonb,
    ip_address text,
    user_agent text,
    created_at timestamptz not null default now()
);

create index audit_logs_user_id_idx on public.audit_logs(user_id);
create index audit_logs_record_idx on public.audit_logs(table_name, record_id);
create index audit_logs_created_at_idx on public.audit_logs(created_at);

-- ----------------------------------------------------------------------------
-- 12. CONEXÕES OPEN FINANCE PLUGGY (pluggy_connections)
-- ----------------------------------------------------------------------------
create table public.pluggy_connections (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    item_id text not null,
    connector_id integer not null,
    connector_name text not null,
    connector_image_url text,
    status text not null default 'ACTIVE' check (status in ('ACTIVE', 'LOGIN_ERROR', 'OUTDATED', 'WAITING_USER_INPUT', 'UPDATING')),
    error_code text,
    error_message text,
    last_synced_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint uq_user_item unique (user_id, item_id)
);

create index pluggy_conn_user_id_idx on public.pluggy_connections(user_id);
create index pluggy_conn_item_id_idx on public.pluggy_connections(item_id);

-- ----------------------------------------------------------------------------
-- 13. LOTES DE IMPORTAÇÃO E AUDITORIA (import_batches)
-- ----------------------------------------------------------------------------
create table public.import_batches (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    account_id uuid not null references public.accounts(id) on delete cascade,
    source_type text not null check (source_type in ('ofx', 'csv', 'pluggy', 'pluggy_mock')),
    file_name text,
    file_hash text,
    total_records integer not null default 0,
    imported_records integer not null default 0,
    skipped_records integer not null default 0,
    created_at timestamptz not null default now()
);

create index import_batches_user_id_idx on public.import_batches(user_id);
create index import_batches_acc_hash_idx on public.import_batches(account_id, file_hash);
