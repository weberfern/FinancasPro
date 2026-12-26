---
tipo: banco
area: transacoes
status: ativo
tokens: baixo
fonte:
  - supabase/migrations/001_initial_schema.sql
atualizado: 2026-12-26
tags: [schema, transacoes, lancamentos]
---

> [!tldr] TL;DR
> Núcleo financeiro do sistema: registra receitas, despesas (em conta ou cartão) e transferências entre contas, com controle de efetivação (`is_paid`), recorrência (`fixed`/`installment`/`variable`) e parcelamento (`installment_current`/`installment_total`).

# Tabela: `transactions`

## Colunas (essenciais)
| Coluna | Tipo | Nota |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK → [[users]] (NOT NULL) |
| `type` | text | Enum/check: `income` (receita), `expense` (despesa), `transfer` (transferência) |
| `description` | text | Descrição do lançamento |
| `amount` | numeric(14,2) | Valor positivo (> 0); o sinal é dado por `type` |
| `date` | date | Data do lançamento / competência |
| `is_paid` | boolean | `true` = Efetivada (entra no Saldo Atual); `false` = Pendente (apenas Saldo Previsto) |
| `recurrence_type` | text | Enum/check: `fixed` (Fixa), `installment` (Parcelada), `variable` (Variável) |
| `installment_group_id` | uuid | Agrupa todas as parcelas de uma mesma compra (nullable) |
| `installment_current` | smallint | Número da parcela atual, ex.: `1` em `1/12` (nullable) |
| `installment_total` | smallint | Total de parcelas, ex.: `12` em `1/12` (nullable) |
| `category_id` | uuid | FK opcional → [[categories]] (`NULL` em transferências) |
| `account_id` | uuid | FK opcional → [[accounts]] (conta de origem/movimentação; `NULL` se compra em cartão) |
| `destination_account_id` | uuid | FK opcional → [[accounts]] (preenchida apenas quando `type = 'transfer'`) |
| `invoice_id` | uuid | FK opcional → [[invoices]] (preenchida quando despesa é no cartão de crédito) |
| `notes` | text | Observações livres (nullable) |
| `created_at` | timestamptz | Data de criação |

## Relações
- FK → [[users]]
- FK opcional → [[categories]]
- FK opcional → [[accounts]] (`account_id` e `destination_account_id`)
- FK opcional → [[invoices]] (`invoice_id`)

## Índices / constraints relevantes
- `CHECK (amount > 0)`
- Exclusividade de origem: lançamento em conta tem `account_id IS NOT NULL AND invoice_id IS NULL`; lançamento em cartão tem `invoice_id IS NOT NULL AND account_id IS NULL` e `type IN ('expense', 'income')` (`income` = estorno/crédito na fatura que abate o total — ver `002_allow_invoice_credits.sql`).
- Transferência exige `type = 'transfer' AND account_id IS NOT NULL AND destination_account_id IS NOT NULL AND account_id <> destination_account_id`.
- Parcelamento exige `installment_current <= installment_total` quando `recurrence_type = 'installment'`.
- Índices compostos em `(user_id, date DESC)`, `(user_id, account_id, is_paid)` e `(invoice_id)` para performance do dashboard e extratos.

## Observações
- **RLS:** `user_id = auth.uid()`.
- Pagamento de fatura gera uma transação em `account_id` (conta de pagamento) referenciada por `invoices.payment_transaction_id` — ver [[gestao-cartoes-faturas]] para evitar dupla contagem no dashboard.
- Decisão de arquitetura e futura integração Open Finance (`external_id` na Fase 2): [[ADR-002-arquitetura-mvp-e-open-finance-fase-2]].
