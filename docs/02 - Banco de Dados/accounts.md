---
tipo: banco
area: contas
status: ativo
tokens: baixo
fonte:
  - supabase/migrations/001_initial_schema.sql
atualizado: 2026-12-26
tags: [schema, contas, carteiras]
---

> [!tldr] TL;DR
> Armazena as contas/carteiras do usuário (corrente, poupança, investimentos ou contas por finalidade como Combustível/Comida) com seu `initial_balance`. Saldo Atual e Saldo Previsto são derivados dinamicamente a partir das transações vinculadas.

# Tabela: `accounts`

## Colunas (essenciais)
| Coluna | Tipo | Nota |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK → [[users]] (NOT NULL) |
| `name` | text | Nome da conta (ex.: "Nubank", "Poupança", "Combustível") |
| `type` | text | Enum/check: `checking`, `savings`, `investment`, `wallet`, `purpose` |
| `initial_balance` | numeric(14,2) | Saldo inicial de abertura (default `0.00`) |
| `color` | text | Cor hex para identificação visual na UI |
| `icon` | text | Identificador de ícone da carteira |
| `include_in_total` | boolean | Se entra no saldo consolidado do dashboard (default `true`) |
| `is_archived` | boolean | Soft-archive para ocultar contas inativas sem perder histórico |
| `created_at` | timestamptz | Data de criação |

## Relações
- FK → [[users]]
- Referenciada por: [[transactions]] (como `account_id` e `destination_account_id`), [[credit-cards]] (como `payment_account_id`)

## Índices / constraints relevantes
- Índice em `(user_id, is_archived)` para listagem rápida das contas ativas.

## Observações
- **RLS:** `user_id = auth.uid()`.
- **Não armazenar saldo calculado como fonte de verdade** sem trigger confiável; no MVP, calcular Saldo Atual (efetivadas) e Saldo Previsto (efetivadas + pendentes) via query agregada em [[transactions]] — ver [[gestao-contas]].
- Preparada para Fase 2 (Open Finance): poderá receber `external_id` e `institution_id` — ver [[ADR-002-arquitetura-mvp-e-open-finance-fase-2]].
