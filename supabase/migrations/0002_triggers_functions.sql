-- ============================================================================
-- PROJETO MEU FINANCEIRO - TRIGGERS E FUNÇÕES DE RECÁLCULO ATÔMICO
-- Migration: 0002_triggers_functions.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. FUNÇÃO UTILITÁRIA PARA ATUALIZAÇÃO DO CAMPO updated_at
-- ----------------------------------------------------------------------------
create or replace function public.fn_update_timestamp()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
    NEW.updated_at = now();
    return NEW;
end;
$$;

create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.fn_update_timestamp();

create trigger trg_accounts_updated_at
before update on public.accounts
for each row execute function public.fn_update_timestamp();

create trigger trg_categories_updated_at
before update on public.categories
for each row execute function public.fn_update_timestamp();

create trigger trg_credit_cards_updated_at
before update on public.credit_cards
for each row execute function public.fn_update_timestamp();

create trigger trg_credit_card_invoices_updated_at
before update on public.credit_card_invoices
for each row execute function public.fn_update_timestamp();

create trigger trg_installment_groups_updated_at
before update on public.installment_groups
for each row execute function public.fn_update_timestamp();

create trigger trg_transactions_updated_at
before update on public.transactions
for each row execute function public.fn_update_timestamp();

create trigger trg_pluggy_connections_updated_at
before update on public.pluggy_connections
for each row execute function public.fn_update_timestamp();

-- ----------------------------------------------------------------------------
-- 2. RECÁLCULO DE SALDO DE CONTA (Atomic Balance Recalculation)
-- ----------------------------------------------------------------------------
create or replace function public.fn_recalculate_account_balance(p_account_id uuid)
returns numeric(14, 2)
language plpgsql
security invoker
set search_path = ''
as $$
declare
    v_init numeric(14, 2);
    v_delta numeric(14, 2);
    v_new_bal numeric(14, 2);
begin
    select initial_balance into v_init
    from public.accounts
    where id = p_account_id
    for no key update;

    if not found then
        return 0.00;
    end if;

    select coalesce(sum(
        case 
            when type in ('income', 'transfer_in') then amount
            when type in ('expense', 'transfer_out', 'invoice_payment') then -amount
            else 0.00
        end
    ), 0.00)
    into v_delta
    from public.transactions
    where account_id = p_account_id
      and status = 'completed';

    v_new_bal := v_init + v_delta;

    update public.accounts
    set current_balance = v_new_bal,
        updated_at = now()
    where id = p_account_id;

    return v_new_bal;
end;
$$;

create or replace function public.fn_sync_account_balance()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
    if (TG_OP = 'INSERT') then
        if (NEW.account_id is not null and NEW.status = 'completed') then
            perform public.fn_recalculate_account_balance(NEW.account_id);
        end if;
    elsif (TG_OP = 'UPDATE') then
        if (OLD.account_id is not null) then
            perform public.fn_recalculate_account_balance(OLD.account_id);
        end if;
        if (NEW.account_id is not null and NEW.account_id <> coalesce(OLD.account_id, '00000000-0000-0000-0000-000000000000'::uuid)) then
            perform public.fn_recalculate_account_balance(NEW.account_id);
        end if;
    elsif (TG_OP = 'DELETE') then
        if (OLD.account_id is not null and OLD.status = 'completed') then
            perform public.fn_recalculate_account_balance(OLD.account_id);
        end if;
    end if;
    return null;
end;
$$;

create trigger trg_transactions_sync_balance
after insert or update or delete on public.transactions
for each row execute function public.fn_sync_account_balance();

-- ----------------------------------------------------------------------------
-- 3. RECÁLCULO DE TOTAL DE FATURA DE CARTÃO (Invoice Total Recalculation)
-- ----------------------------------------------------------------------------
create or replace function public.fn_recalculate_invoice_total(p_invoice_id uuid)
returns numeric(14, 2)
language plpgsql
security invoker
set search_path = ''
as $$
declare
    v_total numeric(14, 2);
begin
    select coalesce(sum(amount), 0.00)
    into v_total
    from public.transactions
    where invoice_id = p_invoice_id
      and type = 'credit_card_expense'
      and status <> 'cancelled';

    update public.credit_card_invoices
    set total_amount = v_total,
        updated_at = now()
    where id = p_invoice_id;

    return v_total;
end;
$$;

create or replace function public.fn_sync_invoice_total()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
    if (TG_OP = 'INSERT' and NEW.invoice_id is not null) then
        perform public.fn_recalculate_invoice_total(NEW.invoice_id);
    elsif (TG_OP = 'UPDATE') then
        if (OLD.invoice_id is not null) then
            perform public.fn_recalculate_invoice_total(OLD.invoice_id);
        end if;
        if (NEW.invoice_id is not null and NEW.invoice_id <> coalesce(OLD.invoice_id, '00000000-0000-0000-0000-000000000000'::uuid)) then
            perform public.fn_recalculate_invoice_total(NEW.invoice_id);
        end if;
    elsif (TG_OP = 'DELETE' and OLD.invoice_id is not null) then
        perform public.fn_recalculate_invoice_total(OLD.invoice_id);
    end if;
    return null;
end;
$$;

create trigger trg_transactions_sync_invoice
after insert or update or delete on public.transactions
for each row execute function public.fn_sync_invoice_total();

-- ----------------------------------------------------------------------------
-- 4. SINCRONIZAÇÃO E DELEÇÃO ATÔMICA DE CONTRAPARTE DE TRANSFERÊNCIAS
-- ----------------------------------------------------------------------------
create or replace function public.fn_delete_transfer_counterparty()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_source_tx uuid;
    v_dest_tx uuid;
begin
    if (TG_TABLE_NAME = 'transfers') then
        -- Se o registro de transfer for deletado diretamente, remove ambas as pernas
        delete from public.transactions where id in (OLD.source_transaction_id, OLD.destination_transaction_id);
    elsif (TG_TABLE_NAME = 'transactions') then
        -- Se uma das pernas for deletada via interface, busca a transferência correspondente e apaga a contraparte
        select source_transaction_id, destination_transaction_id
        into v_source_tx, v_dest_tx
        from public.transfers
        where source_transaction_id = OLD.id or destination_transaction_id = OLD.id;

        if found then
            if (v_source_tx = OLD.id) then
                delete from public.transactions where id = v_dest_tx;
            else
                delete from public.transactions where id = v_source_tx;
            end if;
            delete from public.transfers where source_transaction_id = OLD.id or destination_transaction_id = OLD.id;
        end if;
    end if;
    return OLD;
end;
$$;

create trigger trg_delete_transfer_counterparty
before delete on public.transactions
for each row execute function public.fn_delete_transfer_counterparty();

create trigger trg_delete_transfer_cascade_legs
after delete on public.transfers
for each row execute function public.fn_delete_transfer_counterparty();

-- ----------------------------------------------------------------------------
-- 5. FUNÇÃO TRANSACIONAL DE PAGAMENTO DE FATURAS (Com Mitigação IDOR)
-- ----------------------------------------------------------------------------
create or replace function public.fn_pay_credit_card_invoice(
    p_invoice_id uuid,
    p_source_account_id uuid,
    p_payment_amount numeric(14, 2),
    p_payment_date date default current_date
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
    v_user_id uuid;
    v_card_id uuid;
    v_card_name text;
    v_payment_tx_id uuid;
begin
    select i.user_id, i.credit_card_id, c.name
    into v_user_id, v_card_id, v_card_name
    from public.credit_card_invoices i
    join public.credit_cards c on c.id = i.credit_card_id
    where i.id = p_invoice_id
      and i.user_id = (select auth.uid());

    if not found then
        raise exception 'Fatura inexistente ou não autorizada para o usuário autenticado';
    end if;

    -- Prevenção de IDOR: valida titularidade da conta pagadora
    perform 1 from public.accounts where id = p_source_account_id and user_id = v_user_id;
    if not found then
        raise exception 'Conta de pagamento inválida ou não autorizada para o usuário autenticado';
    end if;

    if p_payment_amount <= 0 then
        raise exception 'O valor de liquidação da fatura deve ser estritamente positivo';
    end if;

    -- Lança a transação de pagamento na conta pagadora vinculada explicitamente à fatura e ao cartão
    insert into public.transactions (
        user_id,
        type,
        account_id,
        credit_card_id,
        invoice_id,
        amount,
        description,
        notes,
        competence_date,
        settlement_date,
        status
    ) values (
        v_user_id,
        'invoice_payment',
        p_source_account_id,
        v_card_id,
        p_invoice_id,
        p_payment_amount,
        'Pagamento Fatura ' || v_card_name,
        'Liquidação via Conta ID: ' || p_source_account_id::text,
        p_payment_date,
        p_payment_date,
        'completed'
    ) returning id into v_payment_tx_id;

    -- Atualiza montante liquidado e status da fatura
    update public.credit_card_invoices
    set paid_amount = paid_amount + p_payment_amount,
        status = case 
            when (paid_amount + p_payment_amount) >= total_amount then 'paid'
            else 'partially_paid'
        end,
        updated_at = now()
    where id = p_invoice_id;

    return v_payment_tx_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. AUDITORIA TRANSACIONAL AUTOMÁTICA (Audit Trail)
-- ----------------------------------------------------------------------------
create or replace function public.fn_audit_trail()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user uuid;
    v_rec_id uuid;
begin
    v_user := auth.uid();
    
    if (TG_OP = 'DELETE') then
        v_rec_id := OLD.id;
        insert into public.audit_logs (user_id, table_name, record_id, action, old_data)
        values (v_user, TG_TABLE_NAME, v_rec_id, 'DELETE', to_jsonb(OLD));
        return OLD;
    elsif (TG_OP = 'UPDATE') then
        v_rec_id := NEW.id;
        insert into public.audit_logs (user_id, table_name, record_id, action, old_data, new_data)
        values (v_user, TG_TABLE_NAME, v_rec_id, 'UPDATE', to_jsonb(OLD), to_jsonb(NEW));
        return NEW;
    elsif (TG_OP = 'INSERT') then
        v_rec_id := NEW.id;
        insert into public.audit_logs (user_id, table_name, record_id, action, new_data)
        values (v_user, TG_TABLE_NAME, v_rec_id, 'INSERT', to_jsonb(NEW));
        return NEW;
    end if;
    return null;
end;
$$;

create trigger trg_audit_accounts
after insert or update or delete on public.accounts
for each row execute function public.fn_audit_trail();

create trigger trg_audit_transactions
after insert or update or delete on public.transactions
for each row execute function public.fn_audit_trail();

create trigger trg_audit_transfers
after insert or update or delete on public.transfers
for each row execute function public.fn_audit_trail();
