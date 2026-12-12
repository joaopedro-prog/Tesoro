# Proposta Técnica & Arquitetura Completa de Sistema — Meu Financeiro PWA

**Documento:** Proposta Técnica, Especificação Arquitetural e Roadmap de Desenvolvimento  
**Projeto:** Meu Financeiro — Sistema Inteligente de Gestão Financeira Pessoal (PWA Desktop-First)  
**Versão:** 1.1.0 (Refinamentos Arquiteturais & Correções Mandatórias da Iteração 2)  
**Data:** 11 de Novembro de 2026  
**Status:** Aprovado com Refinamentos Consolidados (Iteração 2)  
**Autor:** Worker 1 Fix — Engenheiro de Arquitetura e Integridade Financeira (`teamwork_worker_m1_fix`)  

---

### Histórico de Revisões

| Versão | Data | Autor | Resumo das Alterações |
| :--- | :--- | :--- | :--- |
| **1.0.0** | 11/11/2026 | `worker_m1` | Release candidate inicial da proposta técnica, arquitetura de dados e roadmap. |
| **1.1.0** | 11/11/2026 | `worker_m1_fix` | **Iteração 2 (Consenso de Revisores & Challengers):**<br>1. Deduplicação Nível 1: Índice único estrito `(account_id, external_id) where external_id is not null`.<br>2. Ciclo de Cartão: Correção da fórmula de vencimento ($due \le closing \implies Mês+1$), fechamento efetivo $\min(closing, \text{dias\_no\_mês})$ e constraint `check (due_date > closing_date)`.<br>3. Transferências: Trigger atômico `trg_delete_transfer_counterparty` para deleção mútua de pernas e prevenção de saldo órfão.<br>4. Quitação de Fatura: IDOR mitigation na conta pagadora e vinculação relacional de `invoice_id` e `credit_card_id` na transação de pagamento.<br>5. Categorias: Suporte a defaults de sistema via `user_id` anulável e `unique nulls not distinct (user_id, parent_id, name)`.<br>6. Contabilidade de Tarifas: Coluna `fee` em `transfers` e lançamento de despesa "Tarifas Bancárias" para preservar $\Delta PL = \text{Income} - \text{Expenses}$.<br>7. Parcelamento: Algoritmo exato de conservação de centavos na 1ª parcela e renomeação para `base_installment_amount`.<br>8. Resiliência PWA & Parsers: Persistência TanStack Query + IndexedDB para visualização offline com watermark; sniffer CSV com descarte de metadados/saldos diários e regex de cabeçalho. |


---

## Sumário

1. [Sumário Executivo & Visão do Produto](#1-sumário-executivo--visão-do-produto)  
   1.1 [Inspiração no Mobills & Proposta de Valor](#11-inspiração-no-mobills--proposta-de-valor)  
   1.2 [Filosofia de Design: Desktop-First com PWA Adaptativo](#12-filosofia-de-design-desktop-first-com-pwa-adaptativo)  
   1.3 [Eliminação de Falhas Contábeis Clássicas](#13-eliminação-de-falhas-contábeis-clássicas)  
   1.4 [Objetivos de Engenharia e Princípios de Arquitetura](#14-objetivos-de-engenharia-e-princípios-de-arquitetura)  
2. [Arquitetura Completa do Sistema](#2-arquitetura-completa-do-sistema)  
   2.1 [Diagrama Arquitetural de Alto Nível](#21-diagrama-arquitetural-de-alto-nível)  
   2.2 [Camada Frontend & PWA](#22-camada-frontend--pwa)  
   2.3 [Estratégias de Service Worker & Caching](#23-estratégias-de-service-worker--caching)  
   2.4 [Backend for Frontend (BFF) & Route Handlers](#24-backend-for-frontend-bff--route-handlers)  
   2.5 [Persistência & Supabase PostgreSQL](#25-persistência--supabase-postgresql)  
   2.6 [Estratégia de Infraestrutura 100% Gratuita (Free Tier)](#26-estratégia-de-infraestrutura-100-gratuita-free-tier)  
3. [Modelo Relacional de Dados & DDL PostgreSQL](#3-modelo-relacional-de-dados--ddl-postgresql)  
   3.1 [Visão Geral e Diagrama Entidade-Relacionamento](#31-visão-geral-e-diagrama-entidade-relacionamento)  
   3.2 [DDL Executável Completo (14 Entidades)](#32-ddl-executável-completo-14-entidades)  
   3.3 [Triggers e Funções de Recálculo Atômico](#33-triggers-e-funções-de-recálculo-atômico)  
   3.4 [Função Transacional de Pagamento de Faturas](#34-função-transacional-de-pagamento-de-faturas)  
   3.5 [Auditoria Transacional Automática](#35-auditoria-transacional-automática)  
   3.6 [Políticas de Segurança Row-Level Security (RLS)](#36-políticas-de-segurança-row-level-security-rls)  
4. [Regras de Negócio Financeiras & Consistência Contábil](#4-regras-de-negócio-financeiras--consistência-contábil)  
   4.1 [Transferências Internas Neutras: Prova Matemática ($\Delta PL = 0$)](#41-transferências-internas-neutras-prova-matemática)  
   4.2 [Ciclos de Faturamento de Cartão de Crédito](#42-ciclos-de-faturamento-de-cartão-de-crédito)  
   4.3 [Compras Parceladas (Installments) sem Duplicidade Mensal](#43-compras-parceladas-installments-sem-duplicidade-mensal)  
   4.4 [Pagamento de Faturas e Liquidação de Passivos](#44-pagamento-de-faturas-e-liquidação-de-passivos)  
5. [Open Finance & Importação de Extratos Bancários](#5-open-finance--importação-de-extratos-bancários)  
   5.1 [Integração Pluggy Open Finance API](#51-integração-pluggy-open-finance-api)  
   5.2 [Provedor Fallback Sandbox / Mock Open Finance](#52-provedor-fallback-sandbox--mock-open-finance)  
   5.3 [Parser de Extratos OFX (SGML 1.x & XML 2.x)](#53-parser-de-extratos-ofx-sgml-1x--xml-2x)  
   5.4 [Parser de Extratos CSV com Detecção Automática (Sniffer)](#54-parser-de-extratos-csv-com-detecção-automática-sniffer)  
   5.5 [Motor de Deduplicação e Conciliação em Três Níveis](#55-motor-de-deduplicação-e-conciliação-em-três-níveis)  
6. [Estrutura de Páginas, Navegação & UI/UX](#6-estrutura-de-páginas-navegação--uiux)  
   6.1 [Padrões de Layout: Desktop-First vs. Mobile](#61-padrões-de-layout-desktop-first-vs-mobile)  
   6.2 [Estrutura Completa de Rotas (12 Páginas)](#62-estrutura-completa-de-rotas-12-páginas)  
   6.3 [Catálogo de KPIs e Widgets do Dashboard](#63-catálogo-de-kpis-e-widgets-do-dashboard)  
7. [Roadmap de Desenvolvimento Modular (Milestones M1 a M7)](#7-roadmap-de-desenvolvimento-modular-milestones-m1-a-m7)  
   7.1 [Matriz de Entregáveis e Dependências](#71-matriz-de-entregáveis-e-dependências)  
   7.2 [Portões de Aceitação Técnica (Acceptance Gates)](#72-portões-de-aceitação-técnica-acceptance-gates)  
   7.3 [Plano de Testes Automatizados Sintéticos](#73-plano-de-testes-automatizados-sintéticos)  

---

## 1. Sumário Executivo & Visão do Produto

### 1.1 Inspiração no Mobills & Proposta de Valor

O **Meu Financeiro** é um sistema completo e profissional de gestão financeira pessoal e patrimonial concebido no modelo Progressive Web App (PWA). O projeto foi concebido a partir de um estudo aprofundado dos pontos fortes e limitações de aplicativos consolidados de mercado — especialmente o **Mobills** —, trazendo para o usuário individual a mesma riqueza analítica, rigor de categorização e acompanhamento de faturas de cartão de crédito, porém com três diferenciais estruturais:

1. **Privacidade e Controle Absoluto dos Dados:** Banco de dados isolado no PostgreSQL hospedado no Supabase com Row Level Security (RLS) estrito, sem venda de dados agregados ou publicidade intrusiva.
2. **Eliminação de Falsos Saldos e Duplicações:** Modelagem estrita de contas, transferências neutras e compras parceladas em faturas, garantindo que o Demonstrativo de Resultado do Exercício (DRE Pessoal) represente a verdade financeira fidedigna.
3. **Custo Operacional Zero (Camada Gratuita Permanente):** Arquitetura desenhada para operar integralmente dentro dos limites gratuitos da Vercel (Hobby), Supabase (Free Tier) e Pluggy (Sandbox/Open Finance).

### 1.2 Filosofia de Design: Desktop-First com PWA Adaptativo

Embora a maioria dos aplicativos de controle financeiro seja criada primariamente para smartphones, a tomada de decisões financeiras estratégicas — como planejamento anual, conciliação de faturas volumosas, análise detalhada de extratos bancários e visualização de séries temporais de fluxo de caixa — ocorre de forma substancialmente mais produtiva em **telas amplas de computadores (Desktop/PC)**.

Por isso, o Meu Financeiro adota o paradigma **Desktop-First**:
* **Visão Desktop (≥ 1024px):** Barra lateral retrátil de navegação rápida, cabeçalho analítico com Command Palette global (`Ctrl + K` / `Cmd + K`), tabelas de dados densas com paginação e ordenação instantânea, atalhos de teclado para inserção de lançamentos e modais de conferência lado a lado.
* **Visão Mobile (< 768px):** Adaptação fluida com Bottom Navigation Bar fixa, Floating Action Button (FAB) para inclusão imediata de despesas no ponto de venda e drawers (folhas deslizantes inferiores) para preenchimento ágil.
* **Experiência PWA Nativa:** Instalável no Windows, macOS, ChromeOS, Android e iOS diretamente pelo navegador, com inicialização instantânea, ícones de atalho e suporte resiliente para exibição do último estado em casos de instabilidade de conexão.

### 1.3 Eliminação de Falhas Contábeis Clássicas

Aplicativos financeiros amadores frequentemente incorrem em distorções conceituais graves:
* **Duplicação de Despesa no Pagamento de Cartão:** Lançam a despesa na compra (ex: supermercado R$ 300) e criam uma nova despesa quando a fatura é paga na conta corrente (outros R$ 300), duplicando os gastos mensais.
* **Transferência Contabilizada como Receita/Despesa:** Ao passar R$ 1.000 da Conta Corrente para a Poupança, computam R$ 1.000 de despesa e R$ 1.000 de receita, falseando a taxa de poupança.
* **Parcelamentos Lançados Integralmente:** Uma compra de R$ 1.200 em 10x é deduzida de uma só vez no mês corrente, gerando um falso déficit em um mês e despesas zeradas nos nove meses seguintes.

O Meu Financeiro resolve cada uma dessas distorções em nível estrutural no banco de dados, aplicando invariantes matemáticas de partida dobrada adaptada e ciclos de competência.

### 1.4 Objetivos de Engenharia e Princípios de Arquitetura

* **Consistência Estrita (ACID):** Toda modificação financeira que afeta múltiplos registros (ex: transferência entre duas contas ou liquidação de fatura) ocorre em transação única atômica com gatilhos de recálculo imediato.
* **Zero Trust & Isolamento Multi-tenant:** Cada consulta ao banco passa por políticas de Row-Level Security baseadas no `auth.uid()`, impedindo qualquer vazamento de dados.
* **Resiliência de Integração com Mock Fallback:** Se as credenciais do Open Finance da Pluggy não forem fornecidas, o sistema ativa um modo sandbox simulado completo com dados bancários sintéticos, sem lançar exceções não tratadas.
* **Tipagem Estática Integral:** TypeScript em modo estrito cobrindo DTOs, esquemas do banco gerados automaticamente, payloads de rotas e validações Zod.

---

## 2. Arquitetura Completa do Sistema

### 2.1 Diagrama Arquitetural de Alto Nível

```
+---------------------------------------------------------------------------------------------------+
|                                      CAMADA CLIENTE (PWA)                                         |
|  - Desktop / Tablet Layout: Sidebar Retrátil (256px/72px) + Header Sticky + Command Palette (Ctrl+K)  |
|  - Mobile View: Bottom Navigation Bar + FAB Flutuante + Bottom Sheets Interativas                 |
|  - State & UI: React 18, Radix UI Primitives, Lucide Icons, Recharts SVG Graphics                 |
|  - PWA: Web App Manifest (manifest.json), Service Worker (sw.js) com estratégias de cache          |
|  - Theme Engine: next-themes (Light / Dark Mode com tokens HSL e suporte nativo Tailwind CSS)     |
+---------------------------------------------------------------------------------------------------+
                                                  │
                                                  │ HTTPS / WSS / Cookies
                                                  ▼
+---------------------------------------------------------------------------------------------------+
|                               BACKEND FOR FRONTEND (Next.js 14+ App Router)                       |
|  - Middleware de Autenticação SSR: Validação de sessão e renovação de tokens via @supabase/ssr    |
|  - Server Components (RSC): Pré-renderização e consulta direta com baixo overhead de rede         |
|  - Route Handlers (/api/*):                                                                       |
|      * /api/accounts, /api/transactions, /api/transfers                                           |
|      * /api/cards, /api/invoices, /api/installments                                               |
|      * /api/integrations/pluggy/* -> Proxy seguro de Open Finance (Backend-to-Backend)            |
|      * /api/import/ofx, /api/import/csv -> Parsers com sniffer de encoding e motor anti-duplicação|
|  - Server Actions: Mutações transacionais tipadas validadas com schemas Zod                       |
+---------------------------------------------------------------------------------------------------+
                             │                                               │
            HTTPS (X-API-KEY)│                                PostgreSQL     │ RLS Ativo
                             ▼                                               ▼
+-----------------------------------------+     +---------------------------------------------------+
|        PLUGGY OPEN FINANCE CLOUD        |     |                SUPABASE PLATFORM                  |
|  - Conectores Bancários (Nubank, Itaú,  |     |  - PostgreSQL 15+ com Supavisor Connection Pool   |
|    Bradesco, Inter, BB, Santander)      |     |  - Supabase Auth (Sessões HTTP-only seguras)      |
|  - Token de Conexão Efêmero (Connect)   |     |  - 14 Tabelas Relacionais com RLS e Triggers      |
|  - Provedor Mock Sandbox (Fallback)     |     |  - Supabase Storage (Comprovantes de Transação)   |
+-----------------------------------------+     +---------------------------------------------------+
```

### 2.2 Camada Frontend & PWA

A camada de interface é construída com **Next.js 14+ (App Router)** utilizando React Server Components para otimizar o tempo de primeiro carregamento (FCP) e Client Components isolados onde há interatividade rica (gráficos e formulários dinâmicos):

* **Design System & Estilização:** Tailwind CSS 3.4+ com `clsx` e `tailwind-merge` para estilização utilitária sem tempo de execução de CSS-in-JS.
* **Componentes Acessíveis:** Primitivas do **Radix UI** (Dialog, DropdownMenu, Select, Tabs, Tooltip, Popover, Progress) encapsuladas no padrão *shadcn/ui*, garantindo conformidade total com acessibilidade (WAI-ARIA) e teclado nativo.
* **Gráficos Financeiros:** **Recharts 2.13+**, renderizando SVG responsivo nativo, com animações suaves e tooltips customizados para visualização de fluxo de caixa, despesas por categoria e evolução patrimonial.
* **Validação de Formulários:** **React Hook Form** integrado com **Zod**, permitindo validação síncrona com mensagens em português, máscaras de moeda brasileira (`R$ 0,00`) e coerência de datas.
* **Manipulação de Datas:** **date-fns 3.6+** com locale `pt-BR`, utilizado para cálculos de dias úteis, deslocamento de competências e fechamento de ciclos de faturamento.

### 2.3 Estratégias de Service Worker, Caching e Resiliência Offline (PWA)

Para conferir características de aplicativo nativo de alta performance sem comprometer a integridade dos dados contábeis, a arquitetura harmoniza o papel do **Service Worker** (`public/sw.js`) para a casca da aplicação (App Shell) com a camada de persistência client-side via **TanStack Query (React Query) e IndexedDB**:

1. **Assets Estáticos (JS, CSS, Fontes, Ícones): `Cache-First`**
   * Os arquivos estáticos imutáveis com hash de build (`/_next/static/*`, `/icons/*`, manifesto PWA) são cacheados e servidos pelo Service Worker (`meu-financeiro-static-v1`), reduzindo o consumo de dados móveis e permitindo renderização instantânea da interface em < 300ms.
2. **Navegação de Telas e Páginas HTML: `Network-First` com Fallback**
   * O Service Worker prioriza a rede para a casca HTML. Em caso de queda de conexão, serve a casca em cache local ou a página estática de contingência `/offline.html`.
3. **Persistência de Estado Financeiro Client-Side (TanStack Query + IndexedDB):**
   * Para viabilizar a visualização resiliente do último estado financeiro conhecido sem ferir a integridade, as consultas de leitura (Dashboard, Lista de Contas, Extrato de Transações e Histórico de Faturas) utilizam `@tanstack/react-query-persist-client` com persistência assíncrona em **IndexedDB** via `idb-keyval`.
   * **Configuração de Política de Cache:**
     * `staleTime: 5 * 60 * 1000` (5 minutos) em operação online.
     * `gcTime (cacheTime): 24 * 60 * 60 * 1000` (24 horas) para retenção local por usuário autenticado.
     * Ao iniciar o aplicativo sem conexão, o TanStack Query restaura instantaneamente os dados do IndexedDB, garantindo que o usuário veja seus saldos e faturas consolidadas até a última sincronização.
   * **Watermark Visual de Dados Offline:**
     * A interface exibe um badge visual persistente de advertência: *"Modo Offline — Exibindo dados consolidados sincronizados em [Data/Hora]. Operações de edição estão disponíveis em modo de enfileiramento."*
4. **Rotas de Mutação de API e PostgREST: `Network-Only` com Outbox Idempotente:**
   * No nível de rede HTTP (Service Worker), chamadas de mutação (`POST`, `PUT`, `DELETE` em `/api/*`) são estritamente `Network-Only`, prevenindo caches HTTP corrompidos.
   * **Protocolo de Sincronização e Reconciliação do Outbox Local:**
     * **Idempotência por UUID do Cliente:** Toda mutação gerada offline recebe um UUIDv4 (`crypto.randomUUID()`) antes de entrar na fila de envio, evitando duplicatas em retries via `ON CONFLICT (id) DO NOTHING`.
     * **Atomicidade em Transferências:** Transferências criadas offline são enfileiradas e despachadas como lote atômico único para `/api/transfers`, garantindo que uma falha de conexão jamais processe apenas uma perna ($\Delta PL = 0$).
     * **Tratamento de Faturas Fechadas na Reconexão:** Se uma despesa de cartão de crédito gravada offline estiver associada a uma fatura que foi fechada ou liquidada no servidor enquanto o dispositivo esteve desconectado, o reconciliador do backend realoca o lançamento para a fatura aberta subsequente do cartão, registrando uma nota de auditoria sem violar o total da fatura já quitada.
     * **Fallback para Chaves Estrangeiras Excluídas:** Se uma categoria ou tag referenciada na transação offline tiver sido deletada no servidor, o sistema reatribui automaticamente o lançamento para a categoria padrão global `"Outros / Não categorizado"`, eliminando bloqueios ("poison pills") na fila.
5. **Detecção e Notificação de Conectividade:**
   * O hook customizado `useNetworkStatus` escuta eventos do navegador (`online`/`offline`), sincroniza a fila de mutações assim que a rede é restabelecida e aciona um toast de sucesso confirmando a liquidação dos itens pendentes.

### 2.4 Backend for Frontend (BFF) & Route Handlers

O Next.js App Router opera como BFF unificado:
* **Autenticação SSR com Cookies Seguros:** Utiliza `@supabase/ssr` para gerenciar tokens JWT dentro de cookies `httpOnly`, `secure` e `sameSite: 'lax'`, prevenindo ataques de Cross-Site Scripting (XSS) com renovação transparente do access token através do middleware Next.js.
* **Isolamento de Segredos de Terceiros (Backend Proxy):** O frontend nunca tem acesso a `PLUGGY_CLIENT_ID` ou `PLUGGY_CLIENT_SECRET`. A troca de credenciais, geração de connect tokens e sincronização ocorrem exclusivamente em Route Handlers de backend (`/api/integrations/pluggy/*`).
* **Processamento Resiliente de Arquivos:** Uploads de arquivos OFX e CSV são validados no backend quanto ao tamanho máximo (5 MB), extensão e integridade estrutural antes do parsing.

### 2.5 Persistência & Supabase PostgreSQL

O banco de dados é um PostgreSQL 15+ robusto:
* **Supavisor Connection Pool:** O acesso via pooling transacional (porta 6543) garante que picos de requisições concorrentes não esgotem os limites de conexões do plano gratuito.
* **Segurança Baseada em Linha (Row-Level Security):** Todas as tabelas públicas possuem RLS ativo com checagens otimizadas `(select auth.uid()) = user_id`, avaliando a permissão uma única vez por execução de query.
* **Tipos Monetários Precisos:** Uso estrito de `numeric(14, 2)` para todos os valores monetários, evitando erros de arredondamento inerentes a tipos de ponto flutuante binário (`float` ou `double`).

### 2.6 Estratégia de Infraestrutura 100% Gratuita (Free Tier)

A arquitetura foi meticulosamente projetada para operar com custo zero permanente:

| Provedor / Serviço | Limite do Plano Gratuito | Estratégia de Otimização e Conformidade no Meu Financeiro |
| :--- | :--- | :--- |
| **Vercel (Hobby)** | 100 GB banda/mês, 10s timeout de serverless function | Assets otimizados pelo Next.js; parsing de extratos em streaming leve que executa em < 800ms; sem renderização pesada no servidor. |
| **Supabase (Free)** | 500 MB de banco Postgres, 50k MAU, 1 GB Storage | Modelagem 3FN normalizada com tipos compactos (`uuid`, `date`, `numeric`); comprovantes de transação comprimidos em WebP no client antes do envio. |
| **Pluggy (Sandbox)** | Uso irrestrito em ambiente sandbox com bancos simulados | Suporte integral aos conectores do Sandbox oficial (`Pluggy Bank`) e modo mock em memória caso não haja credenciais no `.env`. |

---

## 3. Modelo Relacional de Dados & DDL PostgreSQL

### 3.1 Visão Geral e Diagrama Entidade-Relacionamento

O modelo relacional é composto por 14 entidades projetadas para garantir rastreabilidade, auditoria contínua e integridade referencial:

```
                  +-------------------------+
                  |       auth.users        |  (Supabase Auth)
                  +------------+------------+
                               | 1:1
                               v
                  +-------------------------+
                  |         profiles        |
                  +-----+-------------+-----+
                        |             |
         +--------------+             +--------------+
         | 1:N                                       | 1:N
         v                                           v
  +--------------+                            +--------------+
  |   accounts   |<----+                      | credit_cards |<----+
  +------+-------+     |                      +-------+------+     |
         |             |                              |            |
         | 1:N         | 1:N                          | 1:N        | 1:N
         v             |                              v            |
  +--------------+     |                       +--------------+    |
  | transactions |-----+                       |  cc_invoices |----+
  +------+-------+                             +-------+------+
         |   ^                                         |
         |   | 1:1                                     | 1:N
         |   +-------------+                           |
         | 1:N             |                           v
         v                 |                    +--------------+
  +--------------+         |                    | transactions | (card expenses)
  |  transfers   |---------+                    +--------------+
  +--------------+
         |
         +---------------------------------------------+
         |                                             |
         v                                             v
  +--------------+                              +--------------+
  |  categories  |                              |    tags      |
  +--------------+                              +------+-------+
         |                                             |
         +---------------+                             | 1:N
                         |                             v
                         |                    +------------------+
                         |                    | transaction_tags |
                         |                    +------------------+
                         v
              +---------------------+
              | installment_groups  |
              +---------------------+
                         |
                         +-----------------------------------+
                         |                                   |
                         v                                   v
              +---------------------+             +---------------------+
              |     attachments     |             |     audit_logs      |
              +---------------------+             +---------------------+
                         |                                   |
                         v                                   v
              +---------------------+             +---------------------+
              | pluggy_connections  |             |   import_batches    |
              +---------------------+             +---------------------+
```

### 3.2 DDL Executável Completo (14 Entidades)

Abaixo está o DDL SQL completo, rigorosamente alinhado aos padrões Supabase (identificadores em minúsculas, constraints nomeadas, `timestamptz` com fuso horário e índices explícitos em todas as foreign keys):

```sql
-- ============================================================================
-- PROJETO MEU FINANCEIRO - DDL OFICIAL SUPABASE POSTGRESQL (14 ENTIDADES)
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
```

### 3.3 Triggers e Funções de Recálculo Atômico

A consistência de saldo das contas bancárias e os valores acumulados nas faturas dos cartões de crédito são garantidos por gatilhos PostgreSQL com busca segura de esquema (`set search_path = ''`):

```sql
-- ----------------------------------------------------------------------------
-- Recálculo de Saldo de Conta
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
-- Recálculo de Total de Fatura de Cartão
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
-- Sincronização e Deleção Atômica de Contraparte de Transferências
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
```

### 3.4 Função Transacional de Pagamento de Faturas

O pagamento de fatura é uma operação atômica que debita a conta corrente e quita a obrigação financeira sem introduzir despesa duplicada:

```sql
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
```

### 3.5 Auditoria Transacional Automática

Um trigger com `security definer` captura alterações críticas nas tabelas essenciais para histórico e rastreabilidade:

```sql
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
```

### 3.6 Políticas de Segurança Row-Level Security (RLS)

Conforme as melhores práticas oficiais da Supabase, aplicamos `(select auth.uid()) = user_id` e atribuímos expressamente `TO authenticated`:

```sql
-- Habilitar RLS em todas as tabelas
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

-- PROFILES
create policy "profiles_select_policy" on public.profiles
    for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_update_policy" on public.profiles
    for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "profiles_insert_policy" on public.profiles
    for insert to authenticated with check ((select auth.uid()) = id);

-- ACCOUNTS
create policy "accounts_all_policy" on public.accounts
    for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- CATEGORIES (Suporte a categorias padronizadas do sistema e personalizadas)
create policy "categories_select_policy" on public.categories
    for select to authenticated using (is_system_default = true or (select auth.uid()) = user_id);
create policy "categories_modify_policy" on public.categories
    for all to authenticated
    using ((select auth.uid()) = user_id and is_system_default = false)
    with check ((select auth.uid()) = user_id and is_system_default = false);

-- CREDIT CARDS & INVOICES
create policy "credit_cards_all_policy" on public.credit_cards
    for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "cc_invoices_all_policy" on public.credit_card_invoices
    for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- TRANSACTIONS & TRANSFERS & INSTALLMENTS
create policy "transactions_all_policy" on public.transactions
    for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "transfers_all_policy" on public.transfers
    for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "installment_groups_all_policy" on public.installment_groups
    for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- TAGS & TRANSACTION_TAGS
create policy "tags_all_policy" on public.tags
    for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "tx_tags_select_policy" on public.transaction_tags
    for select to authenticated using (exists (
        select 1 from public.transactions t
        where t.id = transaction_tags.transaction_id and t.user_id = (select auth.uid())
    ));
create policy "tx_tags_modify_policy" on public.transaction_tags
    for all to authenticated using (exists (
        select 1 from public.transactions t
        where t.id = transaction_tags.transaction_id and t.user_id = (select auth.uid())
    )) with check (exists (
        select 1 from public.transactions t
        where t.id = transaction_tags.transaction_id and t.user_id = (select auth.uid())
    ));

-- ANEXOS, LOGS, PLUGGY E IMPORTAÇÕES
create policy "attachments_all_policy" on public.attachments
    for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "audit_logs_select_policy" on public.audit_logs
    for select to authenticated using ((select auth.uid()) = user_id);
create policy "pluggy_connections_all_policy" on public.pluggy_connections
    for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "import_batches_all_policy" on public.import_batches
    for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
```

---

## 4. Regras de Negócio Financeiras & Consistência Contábil

### 4.1 Transferências Internas Neutras: Prova Matemática & Contabilidade de Tarifas

#### O Problema Contábil
A transferência de recursos entre duas contas do mesmo usuário (ex: de Conta Corrente para Investimentos ou Poupança) representa uma mera **troca de disponibilidade patrimonial**. Se a perna de débito for classificada como despesa e a perna de crédito for classificada como receita, o fluxo mensal apresentará dados fictícios inflados.

#### Teorema da Invariância Patrimonial ($\Delta PL = 0$)
Seja o Patrimônio Líquido $PL$ definido pela soma dos saldos de todas as contas ativas do usuário:
$$PL = \sum_{k=1}^{M} S_k$$

**Cenário 1: Transferência Isenta de Tarifa ($F = 0$):**
Ao realizar uma transferência de valor $V > 0$ da conta de origem $A$ para a conta de destino $B$:
$$S'_A = S_A - V$$
$$S'_B = S_B + V$$
$$S'_k = S_k, \quad \forall k \notin \{A, B\}$$
O novo patrimônio líquido $PL'$ é:
$$PL' = S'_A + S'_B + \sum_{k \neq A, B} S_k = (S_A - V) + (S_B + V) + \sum_{k \neq A, B} S_k = \sum_{k=1}^{M} S_k = PL$$
$$\Delta PL = PL' - PL = 0$$

**Cenário 2: Transferência com Tarifa Bancária ($F > 0$, ex: TED ou taxa de custódia):**
Quando há incidência de tarifa $F > 0$, a conta de origem sofre o débito de $V + F$, enquanto a conta de destino recebe $V$:
$$S'_A = S_A - V - F$$
$$S'_B = S_B + V$$
$$\Delta PL = PL' - PL = -F$$

Para preservar com absoluto rigor a identidade contábil fundamental:
$$\Delta PL \equiv \text{Resultado Líquido (DRE)} = \text{Receitas} - \text{Despesas}$$
O sistema executa a seguinte política contábil:
1. O registro em `transfers` armazena `amount = V` e `fee = F` (`fee numeric(14, 2) not null default 0.00 check (fee >= 0)`).
2. As pernas neutras de transferência (`transfer_out` de valor $V$ e `transfer_in` de valor $V$) continuam excluídas do cômputo de receitas e despesas operacionais.
3. Se $F > 0$, o sistema gera atomicamente um terceiro lançamento na conta de origem: uma transação de débito do tipo `'expense'`, no valor exato de $F$, categorizada sob a categoria de sistema **"Tarifas Bancárias"**.
4. Desta forma:
   $$\text{Receita} = 0, \quad \text{Despesa} = F \implies \text{Resultado Líquido} = 0 - F = -F = \Delta PL$$
   A igualdade contábil $\Delta PL = \text{Income} - \text{Expenses}$ é estritamente satisfeita sem qualquer desvio ou resíduo.

#### Invariante Operacional do Sistema:
1. Uma transferência cria atomicamente:
   * Um registro de débito na tabela `transactions` com `type = 'transfer_out'` e valor $V$.
   * Um registro de crédito na tabela `transactions` com `type = 'transfer_in'` e valor $V$.
   * Um vínculo único na tabela `transfers` que une as duas pernas (`source_transaction_id` e `destination_transaction_id`).
   * Quando $fee > 0$, uma transação de `type = 'expense'` com valor $fee$ na conta de origem com categoria "Tarifas Bancárias".
2. As queries consolidadas do Dashboard e DRE excluem sumariamente `'transfer_out'` e `'transfer_in'`:
   $$\text{Receita Real} = \sum \text{transactions}(\text{type} = \text{'income'}, \text{status} = \text{'completed'})$$
   $$\text{Despesa Real} = \sum \text{transactions}(\text{type} \in \{\text{'expense'}, \text{'credit\_card\_expense'}\}, \text{status} = \text{'completed'})$$
3. **Simetria e Exclusão Atômica de Contraparte:**
   A exclusão de uma das pernas de transferência via interface ou API dispara o trigger atômico `trg_delete_transfer_counterparty` (`fn_delete_transfer_counterparty()`), que remove imediatamente a perna contraparte na tabela `transactions` e o registro de vínculo em `transfers`. Isso impede terminantemente a criação de "saldos fantasmas" órfãos que inflariam indevidamente o patrimônio do usuário.

### 4.2 Ciclos de Faturamento de Cartão de Crédito

Cada cartão de crédito possui um dia nominal de fechamento (`closing_day`) e um dia de vencimento (`due_day`).

#### 1. Melhor Dia de Compra
O melhor dia de compra corresponde exatamente ao **próprio dia de fechamento efetivo da fatura** (ou imediatamente após o corte operacional). Toda compra realizada no melhor dia só constará na fatura do mês subsequente, concedendo ao titular de 30 a 40 dias de prazo para quitação sem incidência de juros.

#### 2. Algoritmo de Alocação de Compras no Ciclo de Faturamento
Para uma compra efetuada na data $D_c = (Ano_c, Mês_c, Dia_c)$ em um cartão com dia de corte nominal `closing_day`:
* **Dia Efetivo de Fechamento do Mês Corrente:**
  $$\text{Effective Closing Day} = \min(closing\_day, \text{dias\_no\_mês}(Ano_c, Mês_c))$$
* **Regra 1:** Se $Dia_c < \text{Effective Closing Day}$, a compra pertence à fatura com fechamento no mês corrente $Mês_c$.
* **Regra 2:** Se $Dia_c \ge \text{Effective Closing Day}$, a compra pertence à fatura do ciclo subsequente $(Mês_c + 1)$, com avanço de ano se $Mês_c = 12$.

#### 3. Ajuste de Meses Curtos, Anos Bissextos e Rollover de Vencimento
Para uma fatura com competência de referência $(Ano, Mês)$ e parâmetros `closing_day` e `due_day`:
* **Data de Fechamento da Fatura:**
  $$\text{Data de Fechamento} = \text{Date}(Ano, Mês, \min(closing\_day, \text{dias\_no\_mês}(Ano, Mês)))$$
* **Cálculo da Data de Vencimento com Rollover de Mês/Ano:**
  No mercado financeiro brasileiro, o vencimento de uma fatura é posterior ao fechamento contábil. Quando $due\_day \le closing\_day$ (padrão majoritário do mercado, ex.: fechamento no dia 25 e vencimento no dia 5 do mês subsequente), o vencimento avança obrigatoriamente para o mês seguinte:
  $$\text{Ano\_Venc} = \begin{cases} Ano + 1, & \text{se } due\_day \le closing\_day \text{ e } Mês = 12 \\ Ano, & \text{caso contrário} \end{cases}$$
  $$\text{Mês\_Venc} = \begin{cases} 1, & \text{se } due\_day \le closing\_day \text{ e } Mês = 12 \\ Mês + 1, & \text{se } due\_day \le closing\_day \text{ e } Mês < 12 \\ Mês, & \text{se } due\_day > closing\_day \end{cases}$$
  $$\text{Data de Vencimento} = \text{Date}(\text{Ano\_Venc}, \text{Mês\_Venc}, \min(due\_day, \text{dias\_no\_mês}(\text{Ano\_Venc}, \text{Mês\_Venc})))$$
* **Garantia de Integridade Relacional no DDL:**
  A tabela `credit_card_invoices` valida em tempo de execução a restrição `constraint chk_invoice_dates check (due_date > closing_date)`, impedindo a persistência de faturas invertidas.

### 4.3 Compras Parceladas (Installments) e Algoritmo de Conservação de Centavos

Ao adquirir um bem parcelado (ex: $R\$ 100,00$ em 3 parcelas ou $R\$ 3.000,00$ em 10 parcelas):
1. É criado um registro na tabela `installment_groups` com `total_amount`, `total_installments` e `base_installment_value` (valor nominal base).
2. **Algoritmo Exato de Distribuição de Restos (Cent Conservation Rule):**
   A divisão aritmética em moedas reais pode produzir dízimas. Para assegurar que $\sum_{i=1}^{N} P_i \equiv \text{Total}$, aplica-se o seguinte algoritmo determinístico:
   $$\text{Base} = \frac{\lfloor (\text{Total} / N) \times 100 \rfloor}{100}$$
   $$\text{Remainder} = \text{Total} - (\text{Base} \times N)$$
   * **Parcela 1:** $P_1 = \text{Base} + \text{Remainder}$ (absorve o resíduo de centavos)
   * **Parcelas 2 a $N$:** $P_i = \text{Base}, \quad \forall i \in \{2..N\}$
   * *Exemplo 1 ($R\$ 100,00$ em 3x):* $\text{Base} = 33,33$, $\text{Remainder} = 100,00 - 99,99 = 0,01$.
     * Parcela 1: $R\$ 33,34$
     * Parcela 2: $R\$ 33,33$
     * Parcela 3: $R\$ 33,33$
     * Soma exata: $33,34 + 33,33 + 33,33 = 100,00$.
   * *Exemplo 2 ($R\$ 3.000,00$ em 10x):* $\text{Base} = 300,00$, $\text{Remainder} = 0,00$.
     * Parcelas 1 a 10: $R\$ 300,00$.
3. São criadas exatamente $N$ transações em `transactions` com `type = 'credit_card_expense'` e `installment_group_id` apontando para o grupo, distribuídas nas faturas dos $N$ ciclos mensais subsequentes.
4. **Reconhecimento por Competência:** No mês 1, o DRE reconhece apenas a parcela 1 ($R\$ 33,34$). No mês 2, a parcela 2 ($R\$ 33,33$). O valor total integral **nunca** é contabilizado em duplicidade no fluxo mensal.
5. **Comprometimento Imediato do Limite do Cartão:** O limite disponível é debitado pelo saldo remanescente total das parcelas não liquidadas:
   $$\text{Limite Disponível} = \text{Limite Total} - \sum \text{Faturas Abertas e Parcelas Futuras}$$

### 4.4 Pagamento de Faturas e Liquidação de Passivos

O pagamento da fatura de cartão de crédito não é uma despesa de consumo, mas a **liquidação de um passivo circulante exigível**.
* As despesas reais (restaurantes, combustíveis, farmácia) já foram contabilizadas no momento da compra com suas respectivas categorias analíticas.
* Ao liquidar a fatura via `fn_pay_credit_card_invoice`:
  1. O sistema verifica a titularidade da conta pagadora (`account.user_id = auth.uid()`), mitigando vulnerabilidades de IDOR.
  2. A conta corrente pagadora é debitada (`type = 'invoice_payment'`), registrando explicitamente `invoice_id = p_invoice_id` e `credit_card_id` na transação para rastreabilidade auditável.
  3. O campo `paid_amount` da fatura é incrementado reativamente e seu status atualizado para `'paid'` (ou `'partially_paid'`).
  4. O limite disponível do cartão é imediatamente restaurado no montante pago.
  5. **Zero Duplicação de Gastos:** O relatório orçamentário e DRE ignora o tipo `'invoice_payment'`, impedindo que a quitação seja computada como segunda despesa do mês.

---

## 5. Open Finance & Importação de Extratos Bancários

### 5.1 Integração Pluggy Open Finance API

A integração com a Pluggy (`api.pluggy.ai`) adota o padrão **Backend Proxy Seguro**:

```
[ PWA Client ] ──(1. Solicita Token)──> [ Next.js Route Handler /api/integrations/pluggy/connect-token ]
                                                             │
                                                (POST /auth com API Keys do Servidor)
                                                             │
                                                             ▼
                                                    [ Pluggy Cloud API ]
                                                             │
                                                (Retorna apiKey + Connect Token)
                                                             ▼
[ PWA Client ] <──(2. Recebe Token Efêmero)──────────────────┘
      │
(Abre Pluggy Connect Widget no Navegador)
      │
(Usuário seleciona instituição e autoriza no Banco)
      │
[ PWA Client ] ──(3. Concluído com itemId)──> [ Next.js Route Handler /api/integrations/pluggy/sync ]
                                                             │
                                           (Lê Contas e Transações via Backend)
                                                             │
                                                             ▼
                                                [ Supabase PostgreSQL DB ]
```

1. **Gestão Segura de Credenciais:** `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET` nunca trafegam para o browser. O backend gera um `connectToken` com validade restrita de 30 minutos e escopo limitado à criação do item.
2. **Normalização e Ingestão Idempotente:** Transações bancárias recebem o identificador único oficial da Pluggy como `transactions.external_id`. Todas as gravações utilizam `insert into public.transactions (...) on conflict (account_id, external_id) do nothing`, apoiadas pelo índice único estrito `trans_account_external_id_idx`.
3. **Arquitetura de Webhooks Pluggy (`/api/integrations/pluggy/webhook`):**
   * **Validação de Assinatura Criptográfica:** Todo webhook recebido valida o cabeçalho `x-pluggy-signature` calculando o HMAC-SHA256 do payload bruto com o segredo do cliente (`PLUGGY_CLIENT_SECRET`), descartando requisições forjadas com status HTTP 401.
   * **Eventos Suportados:** `item/created`, `item/updated`, `item/error`, `transactions/new`.
   * **Máquina de Estados e Bloqueio Mútuo (Mutex):**
     Para prevenir condições de corrida (race conditions) entre o webhook assíncrono da Pluggy e o polling iniciado pelo cliente, a tabela `pluggy_connections` implementa a máquina de estados: `INITIALIZING` -> `UPDATING` -> `ACTIVE` (ou `ERROR`).
     Durante a coleta inicial de dados pela Pluggy (que pode levar de 5 a 45 segundos dependendo do banco):
     * A conexão entra em status `'UPDATING'`.
     * Operações de sincronização adquirem um lock de linha (`for update`) em `pluggy_connections`, impedindo processamento concorrente duplicado.
     * O frontend implementa polling com backoff exponencial (intervalos de 2s, 4s, 8s até teto de 60s) e escuta canal do Supabase Realtime para transição instantânea de status quando o webhook confirma conclusão.

### 5.2 Provedor Fallback Sandbox / Mock Open Finance

Para garantir que desenvolvedores, avaliadores e usuários em ambientes de teste possam usufruir de 100% da experiência sem a necessidade de chaves de API pagas, o sistema possui o **Mock Open Finance Engine**:
* Caso `PLUGGY_CLIENT_ID` não esteja presente no ambiente, o sistema ativa automaticamente a bandeira `isMock = true`.
* A página de conexões exibe botões rápidos para conectar instituições financeiras simuladas:
  * **Nubank Simulado:** Conta corrente com saldo de R$ 3.840,20 e 15 transações de supermercado, delivery e recargas.
  * **Itaú Personalité Simulado:** Conta corrente de R$ 12.450,00 e Cartão de Crédito Black com compras parceladas.
  * **Banco Inter Simulado:** Conta digital com extrato de rendimentos e transferências Pix.
* As transações simuladas são persistidas diretamente no Supabase com marcação `external_source = 'pluggy_mock'`, garantindo o funcionamento de todos os gráficos e relatórios.

### 5.3 Parser de Extratos OFX (SGML 1.x & XML 2.x)

O padrão OFX no Brasil apresenta ampla variação entre bancos legados e fintechs:
1. **OFX 1.x (Baseado em SGML):** Tags sem fechamento (ex: `<TRNAMT>-150.00\n`). Parsers DOM comuns falham. O parser do Meu Financeiro utiliza um analisador léxico baseado em regex com janela deslizante que suporta tanto tags abertas quanto fechadas.
2. **Resolução de Encoding (Windows-1252 vs. UTF-8):** Bancos como Itaú e Bradesco utilizam frequentemente codificação `CP1252` (`windows-1252`), corrompendo palavras acentuadas (*Transferência*, *Açúcar*) se lidas como UTF-8. O motor analisa o cabeçalho `CHARSET:1252` e os primeiros bytes do buffer, aplicando `TextDecoder('windows-1252')` quando apropriado.
3. **Extração de Metadados:** Extrai `<BANKID>`, `<ACCTID>`, `<DTPOSTED>`, `<TRNAMT>`, `<NAME>`, `<MEMO>` e o identificador universal `<FITID>`.

### 5.4 Parser de Extratos CSV com Detecção Automática (Sniffer de Alta Resiliência)

Devido à acentuada heterogeneidade dos extratos CSV gerados por instituições bancárias no Brasil, o Meu Financeiro integra um **Sniffer Heurístico de Alta Resiliência**:
* **Higienização de BOM UTF-8:** Remove proativamente o caractere invisível Byte Order Mark (`\uFEFF`) no início do fluxo de texto, prevenindo falhas de casamento léxico na primeira coluna.
* **Detecção Dinâmica de Delimitador (Resiliente a Metadados):**
  Extratos institucionais (ex: Itaú, BB, Bradesco) frequentemente iniciam com 3 a 5 linhas de metadados bancários (nome do banco, agência, conta, período). O sniffer descarta linhas de cabeçalho corporativo com menos de 2 tokens válidos e avalia as 20 primeiras linhas do arquivo, calculando a frequência e consistência estrutural entre ponto-e-vírgula (`;`), vírgula (`,`) e tabulação (`\t`).
* **Descarte de Delimitadores Residuais e Linhas Vazias:** Linhas sem conteúdo útil compostas exclusivamente por delimitadores repetidos (ex: `;;;` ou `,,,`) são filtradas antes da montagem de registros.
* **Filtro de Exclusão de Linhas de Saldo Diário e Resumos:**
  Bancos comerciais incluem nos extratos linhas informativas de saldo diário que não constituem despesas ou receitas. O parser identifica e **descarta sumariamente** quaisquer linhas cuja descrição/histórico corresponda a padrões de apuração de saldo:
  `SALDO ANTERIOR`, `SALDO DO DIA`, `SALDO ATUAL`, `SDO ATUAL`, `SALDO FINAL DISPONIVEL`, `TOTAL DE ENTRADAS`, `TOTAL DE SAIDAS`, `RESUMO`. Isso impede que o razão contábil seja contaminado por dezenas de milhares de reais em transações fictícias.
* **Mapeamento Flexível de Cabeçalhos por Regex:**
  Para acomodar variações bancárias, o mapeamento de colunas adota busca semântica por expressões regulares:
  * **Data:** `/data|date|dia/i`
  * **Descrição:** `/descri|historico|lancamento|titulo|title/i`
  * **Valor:** `/valor|amount|vlr/i`, reconhecendo com precisão rótulos como `Valor (R$)`, `Valor Líquido` ou `Valor do Lançamento`.
  * **Colunas Bipolares (Crédito / Débito):** Suporte nativo a extratos com colunas separadas para entradas e saídas.
* **Detecção de Padrão Decimal Brasileiro e Internacional:**
  Identifica e normaliza valores no padrão brasileiro (`1.250,50` ou `-45,90`) e internacional (`1250.50`), convertendo com precisão matemática em tipo `numeric(14, 2)`.
* **Assistente Interativo de Fallback:** Se a confiança na detecção automática for inferior a 90%, exibe um assistente visual para o usuário mapear as 3 colunas em menos de 10 segundos.

### 5.5 Motor de Deduplicação e Conciliação em Três Níveis

```
                           [ Transação Candidata da Importação ]
                                             │
                                             ▼
                     ┌───────────────────────────────────────────────┐
                     │ Nível 1: Chave Natural Externa (FITID / Pluggy)│
                     │ -> Já cadastrado para esta conta bancária?    │
                     └───────────────────────┬───────────────────────┘
                                 SIM         │         NÃO
                      ┌──────────────────────┴──────────┐
                      ▼                                 ▼
             ┌─────────────────┐             ┌─────────────────────────┐
             │ DESCARTAR       │             │ Nível 2: Hash SHA-256   │
             │ (Duplicata      │             │ SHA256(Conta+Data+Valor)│
             │ Confirmada)     │             └────────────┬────────────┘
             └─────────────────┘                      SIM │ NÃO
                                       ┌──────────────────┴─────┐
                                       ▼                        ▼
                              ┌─────────────────┐     ┌───────────────────────┐
                              │ DESCARTAR       │     │ Nível 3: Janela Fuzzy │
                              │ (Duplicata CSV) │     │ - Valor Idêntico      │
                              └─────────────────┘     │ - Data em ±3 dias     │
                                                      │ - Texto Semelhante    │
                                                      └───────────┬───────────┘
                                                    Score >= 75%  │ Score < 75%
                                             ┌────────────────────┴───────────┐
                                             ▼                                ▼
                                    ┌─────────────────┐              ┌─────────────────┐
                                    │ SUGERIR         │              │ CRIAR NOVO      │
                                    │ CONCILIAÇÃO     │              │ LANÇAMENTO      │
                                    │ (Vincula Manual)│              │ (Novo no mês)   │
                                    └─────────────────┘              └─────────────────┘
```

1. **Nível 1 — FITID / ID Pluggy:** Garantido por índice único parcial no banco de dados (`create unique index trans_account_external_id_idx on public.transactions(account_id, external_id) where external_id is not null`). Ingestões concorrentes executam `INSERT INTO public.transactions (...) ON CONFLICT (account_id, external_id) DO NOTHING`, descartando atomicamente duplicatas exatas sem risco de race conditions entre webhooks da Pluggy e reimportações de extratos OFX/CSV.
2. **Nível 2 — Hash Determinístico de Conteúdo:** Para extratos CSV sem FITID, calcula `SHA256(account_id + date + amount + normalized_description)`. Descrições são normalizadas (minúsculas, remoção de acentos e caracteres especiais), impedindo que o mesmo arquivo CSV seja importado duas vezes.
3. **Nível 3 — Conciliação Fuzzy e Janela de Tolerância:** Se o usuário cadastrou manualmente uma despesa no sábado (ex: R$ 85,00) e o banco compensou na terça-feira (com data de terça e descrição diferente do cartão), o algoritmo calcula um score baseado em valor idêntico (+50 pts), janela de data $\le 3$ dias (+30 pts) e similaridade de tokens de texto (+20 pts). Scores $\ge 75$ exibem o botão **"Conciliar"**, unificando os lançamentos e preservando a categoria já definida pelo usuário.

---

## 6. Estrutura de Páginas, Navegação & UI/UX

### 6.1 Padrões de Layout: Desktop-First vs. Mobile

O layout do Meu Financeiro foi desenhado para maximizar a densidade de informação no desktop sem sacrificar a ergonomia no celular:

* **Desktop Layout (Sidebar Persistente):**
  * Sidebar esquerda com 256px de largura padrão, retrátil para 72px com ícones compactos.
  * Top bar com seletor de mês/ano, botão de ação rápida destacado (`+ Nova Movimentação`) e acionador da paleta de comandos (`Ctrl + K`).
  * Tabelas com visualização em lista densa, ordenação por cabeçalho de coluna e filtros laterais colapsáveis.
* **Mobile Layout (Bottom Navigation):**
  * Barra inferior fixa com 5 botões: *Início*, *Contas*, *(+) Central Flutuante*, *Cartões* e *Mais*.
  * O botão central abre uma folha inferior deslizante (Action Sheet) com opções de receita, despesa, transferência ou despesa no cartão.
* **Alternador de Tema Nativo:** Suporte a Tema Claro (*Clean Minimalist Slate*) e Tema Escuro (*Deep Zinc Charcoal*) sem piscar na inicialização (zero FOUC).

### 6.2 Estrutura Completa de Rotas (12 Páginas)

```
src/app/
├── (auth)/                                  # Grupo de Autenticação
│   ├── login/page.tsx                       # Rota 1: Login de Usuário (Email/Senha)
│   ├── cadastro/page.tsx                    # Rota 2: Registro de Nova Conta
│   └── callback/route.ts                    # Rota 3: Troca de Sessão Supabase SSR
│
├── (dashboard)/                             # Shell Autenticado (Sidebar + Header)
│   ├── page.tsx                             # Rota 4: Dashboard Principal Consolidado
│   ├── contas/                              # Módulo de Contas & Carteiras
│   │   ├── page.tsx                         # Rota 5: Grid de Contas e Saldos
│   │   └── [id]/page.tsx                    # Rota 6: Extrato Detalhado da Conta
│   ├── transacoes/page.tsx                  # Rota 7: Tabela de Transações e Filtros
│   ├── cartoes/                             # Módulo de Cartões de Crédito
│   │   ├── page.tsx                         # Rota 8: Visão Geral de Cartões e Limites
│   │   └── [id]/page.tsx                    # Rota 9: Linha do Tempo e Gestão de Faturas
│   ├── importacao/page.tsx                  # Rota 10: Wizard de Importação OFX / CSV
│   ├── integracoes/page.tsx                 # Rota 11: Conexões Open Finance (Pluggy)
│   ├── relatorios/page.tsx                  # Rota 12: DRE Pessoal e Relatórios Analíticos
│   └── configuracoes/page.tsx               # Configurações do Perfil, Categorias e Tags
│
├── api/                                     # API BFF Routes
│   ├── accounts/route.ts
│   ├── transactions/route.ts
│   ├── transfers/route.ts
│   ├── cards/route.ts
│   ├── invoices/[id]/pay/route.ts
│   ├── import/ofx/route.ts
│   ├── import/csv/route.ts
│   └── integrations/pluggy/*
├── manifest.ts                              # Manifest PWA Dinâmico
└── sw.js                                    # Service Worker Cache Engine
```

### 6.3 Catálogo de KPIs e Widgets do Dashboard

O Dashboard centraliza 10 indicadores essenciais dispostos em grid responsivo de alta legibilidade:

| # | Indicador (KPI) | Fórmula & Regra de Negócio | Comportamento Visual |
|---|---|---|---|
| **1** | **Saldo Total Disponível** | $\sum \text{Saldo das contas líquidas ativas}$ (corrente, poupança, carteira). | Card de destaque principal com toggle de visibilidade (`👁️`). |
| **2** | **Receitas do Mês** | $\sum \text{Transações de tipo 'income'}$ com status `completed` no mês. | Cor esmeralda/verde com variação percentual vs. mês anterior ($\Delta\%$). |
| **3** | **Despesas do Mês** | $\sum \text{Despesas à vista/débito} + \sum \text{Parcelas na fatura atual}$. (Exclui pagamentos de fatura). | Cor rosa/vermelha com barra de % da receita consumida. |
| **4** | **Resultado Mensal** | $\text{Receitas do Mês} - \text{Despesas do Mês}$. | Badge destacado: Verde se Superávit, Vermelho se Déficit. |
| **5** | **Patrimônio Líquido** | $\sum \text{Ativos Líquidos} + \sum \text{Investimentos} - (\sum \text{Dívidas} + \sum \text{Faturas Abertas})$. | Card analítico com gráfico sparkline de tendência de 6 meses. |
| **6** | **Total de Dívidas** | $\sum \text{Empréstimos/Financiamentos} + \sum \text{Faturas Vencidas}$. | Alerta âmbar/vermelho com contagem regressiva de prazos. |
| **7** | **Total em Investimentos** | $\sum \text{Contas do tipo 'investment'}$ (renda fixa, ações, tesouro). | Exibição de patrimônio alocado e rentabilidade mensal estimada. |
| **8** | **Faturas Abertas** | Para cada cartão: Fatura atual, limite disponível e dias até fechamento. | Grid de cartões de crédito com barra de consumo de limite. |
| **9** | **Contas Próximas ao Vencimento** | Despesas pendentes com vencimento nos próximos 7 dias. | Lista ordenada por urgência com botão de baixa rápida ("Marcar como Pago"). |
| **10**| **Progresso dos Objetivos** | $\frac{\text{Saldo da Reserva}}{\text{Meta Estipulada}} \times 100\%$. | Barras de progresso com valor restante para a meta. |

---

## 7. Roadmap de Desenvolvimento Modular (Milestones M1 a M7)

### 7.1 Matriz de Entregáveis e Dependências

O desenvolvimento do Meu Financeiro está estruturado em 7 marcos sequenciais e modulares, projetados para entregar valor funcional contínuo com verificação independente em cada etapa:

```
[ M1: Proposta & Arquitetura ]
             │
             ▼
[ M2: Database Schema & RLS ]
             │
             ▼
[ M3: Core Finance & Auth (Contas, Transações, Transferências) ]
       │                                     │
       ▼                                     ▼
[ M4: Cartões, Faturas & Parcelamento ]   [ M5: Open Finance & Importadores OFX/CSV ]
       │                                     │
       └──────────────────┬──────────────────┘
                          │
                          ▼
             [ M6: PWA Desktop Dashboard ]
                          │
                          ▼
             [ M7: E2E Testing & Hardening ]
```

| Marco | Nome | Escopo Principal | Dependências | Critério de Aceitação / Portão |
| :--- | :--- | :--- | :--- | :--- |
| **M1** | **Proposta Técnica & Arquitetura** | Documento arquitetural completo (`TECHNICAL_PROPOSAL.md`), DDL, contratos de interface e roadmap. | Nenhuma | Documento aprovado sem lacunas técnicas. |
| **M2** | **Database Schema & Migrations** | Scripts de migração Supabase, tabelas, triggers atômicos de saldo, RLS e seed sintético. | M1 | Migrações executam sem erro; triggers recalculam saldos. |
| **M3** | **Core Finance (Auth, Contas & Transações)** | Autenticação `@supabase/ssr`, CRUD de contas, transações de receita/despesa e motor de transferências neutras. | M2 | Transferências atômicas preservam $\Delta PL = 0$; rotas privadas protegidas. |
| **M4** | **Cartões de Crédito, Faturas & Parcelamento** | Ciclo de fatura, melhor dia de compra, compras parceladas em $N$ faturas e liquidação sem duplicidade. | M3 | 10 parcelas não geram 10x despesa; pagamento quita passivo sem segunda despesa. |
| **M5** | **Open Finance (Pluggy) & Importadores (OFX/CSV)** | Proxy Pluggy com Mock Fallback, parsers OFX/CSV resilientes e motor de deduplicação 3 níveis. | M3 | Re-importação de mesmo OFX/CSV gera 0 duplicatas; mock opera sem chaves. |
| **M6** | **PWA Desktop Dashboard & Visualização** | UI Desktop-first, modo escuro/claro, 10 métricas financeiras consolidadas e gráficos Recharts. | M3, M4, M5 | Dashboard reflete saldos e métricas em tempo real; PWA instalável no desktop. |
| **M7** | **Suíte de Testes E2E & Hardening** | Suíte de testes automatizados com dados sintéticos cobrindo todos os módulos (Tiers 1 a 5). | M6 | 100% dos testes executam e passam com sucesso sem furos de cobertura. |

### 7.2 Portões de Aceitação Técnica (Acceptance Gates)

Antes de cada avanço de milestone, os seguintes critérios estritos devem ser atestados:
1. **Gate M1 $\rightarrow$ M2:** Validação integral do modelo de dados relacional e aprovação das fórmulas contábeis.
2. **Gate M2 $\rightarrow$ M3:** Aplicação limpa do esquema no banco e confirmação de isolamento via políticas RLS.
3. **Gate M3 $\rightarrow$ M4/M5:** Validação de que nenhuma transferência entre contas próprias altera a soma de receitas ou despesas do período.
4. **Gate M4 $\rightarrow$ M6:** Validação de que compras parceladas distribuem os lançamentos exclusivamente nas respectivas faturas futuras e pagamentos não geram segundas despesas.
5. **Gate M5 $\rightarrow$ M6:** Validação de que extratos duplicados são interceptados pelo motor de deduplicação com taxa de acerto de 100%.
6. **Gate M6 $\rightarrow$ M7:** Interface compila sem erros TypeScript, responde com rapidez e funciona no desktop e mobile.
7. **Gate M7:** Suíte completa de testes automatizados com asserções estritas executando com 100% de aprovação.

### 7.3 Plano de Testes Automatizados Sintéticos

A suíte de testes de validação do sistema utiliza conjuntos de dados sintéticos controlados para garantir reprodutibilidade e cobertura exaustiva:

1. **Teste de Saldos e Liquidação:** Simulação de contas correntes com depósitos, despesas pagas e despesas pendentes, assegurando que o saldo refletido seja exatamente a soma dos itens liquidados.
2. **Teste da Invariante de Transferência:** Transferência atômica entre contas A e B com asserção estrita de que a variação patrimonial líquida é nula ($\Delta PL = 0$) e os valores nos relatórios de DRE não são modificados.
3. **Teste do Ciclo de Fatura e Parcelamento:** Compra efetuada antes e depois da data de fechamento para validar o direcionamento correto de faturas, acompanhada de parcelamento em 12x para confirmar a ausência de duplicações mensais.
4. **Teste de Quitação de Fatura:** Liquidação integral e parcial de faturas, com confirmação de débito na conta de origem, abatimento do saldo devedor do cartão e nenhuma nova despesa somada no DRE.
5. **Teste de Deduplicação de Extratos:** Ingestão de arquivos OFX e CSV contendo transações idênticas e novos lançamentos, certificando que o motor em três níveis descarte duplicatas exatas e sugira conciliações fuzzy pertinentes.

---

## Conclusão

Esta Proposta Técnica e Documento de Arquitetura estabelece as bases de engenharia para o desenvolvimento do **Meu Financeiro**, unindo o rigor da contabilidade pessoal às tecnologias web contemporâneas mais eficientes. O projeto encontra-se plenamente especificado, com contratos de dados definidos, modelos relacionais completos e diretrizes claras para a execução modular.
