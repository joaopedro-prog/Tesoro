# Project: Meu Financeiro PWA

## Architecture

"Meu Financeiro" is an intelligent, professional personal finance management PWA inspired by Mobills, optimized desktop-first with responsive mobile adaptation, powered by Next.js 14+ (App Router), TypeScript, Tailwind CSS, Supabase (PostgreSQL with RLS), and Pluggy Open Finance API.

### High-Level Architecture & Separation of Concerns

```
+-------------------------------------------------------------------------------+
|                             CLIENT / PWA LAYER                                |
|  - Desktop-First Layout: Collapsible Sidebar + Command Palette (Ctrl+K)       |
|  - Mobile View: Bottom Navigation Bar + Quick Action FAB                      |
|  - PWA: manifest.json, sw.js (CacheFirst static, NetworkFirst offline-ready)  |
|  - Offline Persistence: TanStack Query + IndexedDB (@tanstack/react-query-     |
|    persist-client + idb-keyval) for offline viewing with watermark badge      |
|  - State & UI: React 18 / Lucide Icons / Radix UI / Recharts Interactive      |
|  - Theme: Native Dark / Light Mode with Tailwind CSS                          |
+-------------------------------------------------------------------------------+
                                      │ HTTP / HTTPS
                                      ▼
+-------------------------------------------------------------------------------+
|                      BACKEND / API & BFF (Next.js App Router)                 |
|  - Auth Middleware & Session Validation (@supabase/ssr cookies)               |
|  - API Routes:                                                                |
|    * /api/accounts, /api/transactions, /api/transfers (atomic compound)       |
|    * /api/cards, /api/invoices, /api/installments                             |
|    * /api/dashboard/metrics, /api/reports                                     |
|    * /api/integrations/pluggy/* (Proxy, Webhook with HMAC, Mock Fallback)     |
|    * /api/import/ofx, /api/import/csv (Resilient Parsers & Deduplication)     |
+-------------------------------------------------------------------------------+
                                      │ PostgreSQL Protocol / Supabase Client
                                      ▼
+-------------------------------------------------------------------------------+
|                       DATABASE & PERSISTENCE (Supabase)                       |
|  - PostgreSQL 15+ with Strict Relational Constraints & Foreign Keys           |
|  - DDL: Unique Nulls Not Distinct for Categories, Check due_date > closing    |
|  - Level 1 Unique Index: (account_id, external_id) where external_id is not null|
|  - Row-Level Security (RLS) on 100% of tables: auth.uid() = user_id           |
|  - Balance Recalculation Triggers (FOR NO KEY UPDATE) & Zero-Drift Audit      |
|  - Counterparty Transfer Cascade Deletion Trigger (trg_delete_transfer_counter)|
|  - Tables: profiles, accounts, categories, credit_cards, credit_card_invoices|
|    installment_groups, transactions, transfers, tags, transaction_tags,       |
|    attachments, audit_logs, pluggy_connections, import_batches                 |
+-------------------------------------------------------------------------------+
```

---

## Feature Inventory

Every requirement from ORIGINAL_REQUEST.md mapped to its implementing milestone:

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Proposta Técnica & Arquitetura | Documentação técnica completa, separação front/back, rotas e modelo relacional | M1 | R1, Survey |
| 2 | Modelo Relacional & RLS Migrations | Esquema DDL Supabase Postgres, tabelas, chaves, triggers de saldo e RLS | M2 | R1, R6, Survey |
| 3 | Autenticação & Gestão de Sessão | Login, cadastro, recuperação, proteção de rotas privadas via @supabase/ssr | M3 | R6, Survey |
| 4 | Gestão de Contas & Carteiras | Contas correntes, poupança, dinheiro, investimento com saldos dinâmicos | M3 | R3, Survey |
| 5 | Movimentações Financeiras (Receitas/Despesas) | Cadastro, edição, exclusão, filtros, categorias/subcategorias, recorrência | M3 | R3, Survey |
| 6 | Transferências Neutras Entre Contas | Transferência atômica entre contas próprias sem impactar receitas/despesas | M3 | R3, Survey |
| 7 | Cartões de Crédito & Limites | Cadastro de cartões, limites totais/disponíveis, fechamento e vencimento | M4 | R4, Survey |
| 8 | Faturas de Cartão & Ciclo de Cobrança | Agrupamento de compras no ciclo, melhor dia de compra, fechamento e histórico | M4 | R4, Survey |
| 9 | Compras Parceladas (Installments) | Divisão em N faturas futuras sem duplicar valor integral no mês | M4 | R4, Survey |
| 10 | Pagamento de Faturas sem Duplicidade | Baixa na conta pagadora e quitação de fatura sem gerar segunda despesa | M4 | R4, Survey |
| 11 | Pluggy Open Finance Integration | Backend proxy, sincronização de contas/extratos com Mock Sandbox Fallback | M5 | R5, Survey |
| 12 | Parser de Extratos OFX | Leitor resiliente SGML/XML com detecção CP1252/UTF-8 e extração FITID | M5 | R5, Survey |
| 13 | Parser de Extratos CSV | Sniffer de delimitadores (`,` e `;`), decimais brasileiros e mapeamento | M5 | R5, Survey |
| 14 | Motor de Deduplicação & Conciliação | Deduplicação 3 níveis (FITID, SHA-256, Fuzzy +-3 dias) evitando duplicidade | M5 | R5, Survey |
| 15 | Dashboard PWA Desktop & Mobile | Indicadores consolidados (11 métricas), modo escuro/claro, PWA manifest/SW | M6 | R2, Survey |
| 16 | Gráficos Interativos & Relatórios | Fluxo de caixa, evolução de despesas/receitas, divisão por categoria | M6 | R2, Survey |
| 17 | E2E Test Suite (Tiers 1-4) & Coverage | Testes automatizados sintéticos: saldos, transferências, cartões, parsers | M7 | Acceptance Criteria |
| 18 | Adversarial Coverage Hardening (Tier 5) | Testes adversariais de borda, concorrência e integridade sem furos | M7 | Project Pattern |

---

## Milestones

| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Proposta Técnica & Arquitetura | Especificação técnica detalhada, diagramas, rotas, contratos de interface e roadmap | none | IN_PROGRESS |
| M2 | Database Schema & Migrations | DDL Supabase Postgres, triggers de recálculo de saldo, funções RLS e seed sintético | M1 | PLANNED |
| M3 | Core Finance (Contas, Transações & Transferências) | Auth, CRUD de contas e transações, motor de transferências neutras | M2 | PLANNED |
| M4 | Cartões de Crédito, Faturas & Parcelamento | Ciclo de fatura, melhor dia de compra, parcelamentos e liquidação de faturas | M3 | PLANNED |
| M5 | Open Finance (Pluggy) & Importadores (OFX/CSV) | Conexão Pluggy com Mock Fallback, parsers OFX/CSV e motor de deduplicação 3 níveis | M3 | PLANNED |
| M6 | PWA Desktop Dashboard & Visualização | UI Desktop-first PWA, modo escuro/claro, 11 métricas financeiras e gráficos | M3, M4, M5 | PLANNED |
| M7 | E2E Testing Suite & Adversarial Hardening | Suíte de testes automatizados completa (Tiers 1-5), 100% de sucesso garantido | M6 | PLANNED |

---

## Interface Contracts

### Contratos de Dados & API

#### 1. Accounts & Balances (`/api/accounts`)
- `GET /api/accounts`: Retorna lista de contas com `id, name, type, color, icon, initial_balance, current_balance, is_active`.
- `POST /api/accounts`: Criação de conta.
- Invariante de Saldo: $\text{current\_balance} = \text{initial\_balance} + \sum \text{receitas recebidas} - \sum \text{despesas pagas} + \sum \text{transferências recebidas} - \sum \text{transferências enviadas} - \sum \text{pagamentos de fatura}$.
- Concorrência Segura: Recálculo de saldo executa `FOR NO KEY UPDATE` na conta, eliminando condições de corrida sob importações concorrentes.

#### 2. Transactions, Neutral Transfers & Fees (`/api/transactions`, `/api/transfers`)
- `POST /api/transactions`: `{ account_id, type: 'INCOME'|'EXPENSE', amount, category_id, competence_date, settlement_date, status, recurrence }`.
- `POST /api/transfers`: `{ source_account_id, destination_account_id, amount, transfer_date, fee, notes }`.
  - Invariante de Transferência Neutra: Cria 2 pernas de transação atômicas com tipo `TRANSFER` (`transfer_out` e `transfer_in`). Não é computado no DRE pessoal nem como receita nem como despesa.
  - Contabilidade de Tarifas ($fee > 0$): Quando há tarifa bancária, o sistema debita $amount + fee$ da conta pagadora, credita $amount$ na conta recebedora ($\Delta PL = -fee$) e gera uma transação de `type = 'expense'` categorizada sob "Tarifas Bancárias", preservando a identidade contábil $\Delta PL = \text{Income} - \text{Expenses}$.
  - Exclusão Atômica de Contraparte: O trigger `trg_delete_transfer_counterparty` no PostgreSQL garante que a exclusão de uma perna remove atomicamente a contraparte e o vínculo em `transfers`, prevenindo saldos órfãos.

#### 3. Credit Cards, Invoices & Installments (`/api/cards`, `/api/invoices`)
- `POST /api/cards`: `{ name, brand, credit_limit, closing_day, due_day, default_account_id, color }`.
- `POST /api/cards/:id/purchases`: `{ amount, description, purchase_date, category_id, total_installments }`.
  - Invariante de Ciclo de Fatura: dia efetivo de fechamento $= \min(closing\_day, \text{dias\_no\_mês})$. Se `purchase_date.day >= effective_closing_day`, parcela 1 entra na fatura do mês subsequente $(Mês + 1)$.
  - Invariante de Vencimento de Fatura: quando $due\_day \le closing\_day$, o vencimento avança obrigatoriamente para o mês seguinte ($Mês + 1$, e $Ano + 1$ se $Mês = 12$). DDL assegura `check (due_date > closing_date)`.
  - Invariante de Parcelamento & Centavos: Base $= \lfloor (\text{Total} / N) \times 100 \rfloor / 100$, Resto $= \text{Total} - (\text{Base} \times N)$. Parcela 1 absorve o resto $(\text{Base} + \text{Resto})$ e parcelas $2..N$ recebem $\text{Base}$, garantindo $\sum P_i = \text{Total}$ com zero perda de centavos.
- `POST /api/invoices/:id/pay`: `{ payment_account_id, payment_date, amount }`.
  - Prevenção de IDOR: Valida estritamente se `payment_account_id` pertence ao `auth.uid()`.
  - Invariante de Pagamento de Fatura: Debita `payment_account_id` com `type = 'invoice_payment'` e armazena explicitamente `invoice_id` e `credit_card_id` na transação. Altera status da fatura para `PAID` e restaura o limite disponível sem duplicar despesa no DRE.

#### 4. Pluggy API & Statement Parsers (`/api/integrations/pluggy`, `/api/import/ofx`, `/api/import/csv`)
- `POST /api/integrations/pluggy/webhook`: Endpoint seguro com validação criptográfica HMAC via cabeçalho `x-pluggy-signature`.
- Ingestão Idempotente Nível 1: Índice único parcial `(account_id, external_id) where external_id is not null` com `ON CONFLICT DO NOTHING`, evitando duplicidade sob conexões concorrentes.
- `POST /api/import/ofx`: Upload de arquivo `.ofx`. Decodifica CP1252/UTF-8, extrai FITID e executa deduplicação em 3 níveis (FITID, Hash SHA-256, Fuzzy $\pm 3$ dias).
- `POST /api/import/csv`: Sniffer heurístico resiliente com descarte de metadados bancários do topo (linhas 1 a 20), exclusão automática de linhas de saldo diário (`SALDO DO DIA`, `SALDO ANTERIOR`), regex flexível de cabeçalho (`/valor|amount|vlr/i`) e remoção de BOM UTF-8.

#### 5. PWA Resiliência Offline & Outbox
- Persistência Client-Side: TanStack Query integrado ao IndexedDB (`@tanstack/react-query-persist-client` + `idb-keyval`) para visualização offline de saldos e faturas com watermark visual.
- Outbox Local Idempotente: Mutações offline geram UUIDv4 no cliente (`crypto.randomUUID()`), despacham transferências atômicas compostas e remapeiam faturas fechadas ou categorias excluídas sem travar a sincronização.

---

## Code Layout

```
meu-financeiro/
├── .agents/                    # Coordination metadata (briefings, plans, progress)
├── public/                     # Static assets, icons, manifest.json, sw.js
├── src/
│   ├── app/                    # Next.js 14+ App Router
│   │   ├── (auth)/             # Login, Register, Session recovery
│   │   ├── (dashboard)/        # Authenticated Desktop-First Layout
│   │   │   ├── page.tsx        # Main Financial Dashboard
│   │   │   ├── contas/         # Accounts & Wallets Management
│   │   │   ├── transacoes/     # Income, Expenses & Transfers
│   │   │   ├── cartoes/        # Credit Cards, Invoices & Installments
│   │   │   ├── faturas/        # Invoices History & Payments
│   │   │   ├── integracoes/    # Pluggy Open Finance & Statement Importers
│   │   │   ├── relatorios/     # Financial Reports & Category Breakdown
│   │   │   └── configuracoes/  # User Settings & Theme Toggle
│   │   ├── api/                # Backend API Routes (Accounts, Cards, Pluggy, Import)
│   │   ├── layout.tsx          # Root Layout (Theme Provider, Query Provider)
│   │   └── globals.css         # Tailwind CSS & Theme variables
│   ├── components/             # Reusable UI & Business components
│   │   ├── ui/                 # Atoms & Primitives (Button, Modal, Input, Card)
│   │   ├── dashboard/          # Dashboard Widgets, Metric Cards, Charts
│   │   ├── layout/             # Sidebar, Header, Mobile Nav, CommandPalette
│   │   ├── accounts/           # Account list, Transfer modal
│   │   ├── transactions/       # Transaction table, Filter bar, Entry modal
│   │   ├── cards/              # Credit card widget, Invoice viewer
│   │   └── import/             # OFX/CSV Dropzone, Column mapper, Duplicate resolver
│   ├── lib/                    # Core Business Engines, Parsers & Utilities
│   │   ├── supabase/           # Supabase client & server instances (@supabase/ssr)
│   │   ├── finance/            # Balance calculation, CC billing cycles, Installments
│   │   ├── pluggy/             # Pluggy API client & Mock Sandbox provider
│   │   ├── parsers/            # OFX (SGML/XML) and CSV sniffer parsers
│   │   └── deduplication/      # 3-Level deduplication and reconciliation engine
│   └── types/                  # TypeScript domain models and database types
├── supabase/                   # Supabase migrations, DDL schema, and seeds
│   └── migrations/             # 0001_initial_schema.sql, etc.
├── tests/                      # Automated synthetic test suite
│   ├── e2e/                    # E2E test scenarios
│   ├── unit/                   # Financial logic, Parsers, Deduplication tests
│   └── fixtures/               # Synthetic OFX & CSV files
├── package.json
├── tsconfig.json
├── tailwind.config.ts
└── next.config.mjs
```
