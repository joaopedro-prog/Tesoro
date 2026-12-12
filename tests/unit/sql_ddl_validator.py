"""
SQL DDL Parser & Architectural Validator
Validates the SQL DDL extracted from TECHNICAL_PROPOSAL.md against PostgreSQL rules
and Supabase best practices.
"""

import re
import sys
from pathlib import Path

def validate_ddl():
    proposal_path = Path(r"C:\Users\João Pedro\.gemini\antigravity\scratch\meu-financeiro\TECHNICAL_PROPOSAL.md")
    content = proposal_path.read_text(encoding="utf-8")

    # Extract SQL DDL section
    ddl_match = re.search(r"```sql(.*?)```", content, re.DOTALL)
    if not ddl_match:
        print("ERROR: No SQL code block found in proposal")
        sys.exit(1)

    sql = ddl_match.group(1)

    findings = []

    # 1. Check categories unique constraint
    if "constraint categories_user_parent_name_unique unique (user_id, parent_id, name)" in sql:
        findings.append({
            "severity": "CRITICAL",
            "entity": "categories",
            "issue": "Unique constraint 'categories_user_parent_name_unique unique (user_id, parent_id, name)' does not prevent duplicate root categories where parent_id IS NULL.",
            "rationale": "In standard SQL and PostgreSQL, NULL <> NULL in unique constraints unless 'UNIQUE NULLS NOT DISTINCT' (Postgres 15+) is specified. Users can create duplicate root categories with the same name.",
            "mitigation": "Use 'unique nulls not distinct (user_id, parent_id, name)' or create a unique partial index for parent_id is null."
        })

    # 2. Check transfers table for fee column
    transfers_match = re.search(r"create table public\.transfers \((.*?)\);", sql, re.DOTALL)
    if transfers_match:
        transfers_cols = transfers_match.group(1)
        if "fee" not in transfers_cols:
            findings.append({
                "severity": "HIGH",
                "entity": "transfers",
                "issue": "transfers table lacks 'fee' column, while PROJECT.md (/api/transfers) explicitly includes 'fee'.",
                "rationale": "Transfer fees break the Delta PL = 0 invariant if not tracked and debited as an expense.",
                "mitigation": "Add 'fee numeric(14, 2) not null default 0.00 check (fee >= 0)' to transfers, and create an associated 'expense' transaction when fee > 0."
            })

    # 3. Check fn_pay_credit_card_invoice
    fn_pay_match = re.search(r"create or replace function public\.fn_pay_credit_card_invoice\((.*?)\)\s*returns uuid.*?as \$\$(.*?)\$\$", content, re.DOTALL)
    if fn_pay_match:
        fn_body = fn_pay_match.group(2)
        # Check if invoice_id is inserted
        if "insert into public.transactions" in fn_body:
            insert_stmt = re.search(r"insert into public\.transactions\s*\((.*?)\)\s*values\s*\((.*?)\)", fn_body, re.DOTALL)
            if insert_stmt:
                cols = insert_stmt.group(1)
                if "invoice_id" not in cols:
                    findings.append({
                        "severity": "CRITICAL",
                        "entity": "fn_pay_credit_card_invoice",
                        "issue": "fn_pay_credit_card_invoice inserts transaction without setting 'invoice_id'.",
                        "rationale": "Payment transactions cannot be linked to the invoice they liquidated, breaking traceability and rollback triggers.",
                        "mitigation": "Include invoice_id in the insert into public.transactions: (user_id, type, account_id, invoice_id, amount, ...)."
                    })
        # Check IDOR on p_source_account_id
        if "where i.id = p_invoice_id" in fn_body and "accounts" not in fn_body:
            findings.append({
                "severity": "CRITICAL",
                "entity": "fn_pay_credit_card_invoice",
                "issue": "IDOR Vulnerability: p_source_account_id is not checked to belong to the authenticated user.",
                "rationale": "A user can pass another user's account_id and cause transactions and balance recalculations on victim's account.",
                "mitigation": "Add check: perform 1 from public.accounts where id = p_source_account_id and user_id = v_user_id; if not found then raise exception 'Conta de pagamento inválida ou não pertence ao usuário'; end if;"
            })

    # 4. Check credit_card_invoices constraints
    cc_inv_match = re.search(r"create table public\.credit_card_invoices \((.*?)\);", sql, re.DOTALL)
    if cc_inv_match:
        cc_cols = cc_inv_match.group(1)
        if "due_date > closing_date" not in cc_cols and "check (due_date" not in cc_cols:
            findings.append({
                "severity": "MEDIUM",
                "entity": "credit_card_invoices",
                "issue": "credit_card_invoices table lacks check constraint verifying that due_date > closing_date.",
                "rationale": "Allows inverted invoice cycles where payment is due before invoice closing.",
                "mitigation": "Add 'constraint chk_invoice_dates check (due_date > closing_date)'."
            })

    # 5. Check counterparty cascade trigger for transfers
    if "trg_delete_transfer_counterparty" not in content and "trg_sync_transfer" not in content:
        findings.append({
            "severity": "HIGH",
            "entity": "transfers & transactions",
            "issue": "Missing counterparty cascade trigger promised in Section 4.1 line 923.",
            "rationale": "Line 923 states: 'A exclusão de uma perna via interface remove imediatamente a perna contraparte via trigger atômico.' No such trigger exists in DDL. Deleting transfer_out leaves transfer_in orphaned in destination account, creating ghost net worth.",
            "mitigation": "Implement trigger after delete on transactions to delete the paired transfer leg and the transfer record."
        })

    # 6. Check installment_groups table
    ig_match = re.search(r"create table public\.installment_groups \((.*?)\);", sql, re.DOTALL)
    if ig_match:
        ig_cols = ig_match.group(1)
        if "installment_amount" in ig_cols:
            findings.append({
                "severity": "MEDIUM",
                "entity": "installment_groups",
                "issue": "installment_groups stores a single 'installment_amount', ignoring cent rounding remainders.",
                "rationale": "In purchases like 100/3, installments are [33.34, 33.33, 33.33]. Storing a single installment_amount is misleading or leads to penny loss if used as an authoritative per-installment amount.",
                "mitigation": "Clarify that installment_amount is nominal/base installment, or rename to base_installment_amount, with actual installment amounts residing in individual transaction records."
            })

    print(f"SQL DDL Validation completed. Found {len(findings)} structural issues:")
    for i, f in enumerate(findings, 1):
        print(f"[{i}] {f['severity']}: {f['entity']} - {f['issue']}")
    
    return findings

if __name__ == "__main__":
    findings = validate_ddl()
    if any(f["severity"] == "CRITICAL" for f in findings):
        sys.exit(2)
