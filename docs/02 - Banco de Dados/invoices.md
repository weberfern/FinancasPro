---
tipo: banco
area: cartoes
status: ativo
tokens: baixo
fonte:
  - supabase/migrations/001_initial_schema.sql
atualizado: 2026-12-26
tags: [schema, cartoes, faturas]
---

> [!tldr] TL;DR
> Representa a fatura mensal de um cartão de crédito (`credit_card_id` + `reference_month`/`reference_year`) e seu ciclo de vida (`open`, `closed`, `paid`). Agrupa todas as transações feitas no cartão para aquela competência.

# Tabela: `invoices`

## Colunas (essenciais)
| Coluna | Tipo | Nota |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK → [[users]] (NOT NULL) |
| `credit_card_id` | uuid | FK → [[credit-cards]] (NOT NULL) |
| `reference_month` | smallint | Mês de competência (`1..12`) |
| `reference_year` | smallint | Ano de competência (ex.: `2026`) |
| `closing_date` | date | Data efetiva de fechamento deste ciclo |
| `due_date` | date | Data de vencimento deste ciclo |
| `status` | text | Enum/check: `open` (Aberta), `closed` (Fechada), `paid` (Paga) |
| `paid_at` | timestamptz | Data/hora em que a fatura foi quitada (nullable) |
| `payment_transaction_id` | uuid | FK opcional → [[transactions]] (lançamento de débito na conta de pagamento) |
| `created_at` | timestamptz | Data de criação |

## Relações
- FK → [[users]]
- FK → [[credit-cards]]
- FK opcional → [[transactions]] (`payment_transaction_id`)
- Referenciada por: [[transactions]] (via `invoice_id`)

## Índices / constraints relevantes
- `UNIQUE (credit_card_id, reference_month, reference_year)` — garante exatamente uma fatura por cartão por mês.
- Índice em `(user_id, status, due_date)` para consultas de faturas abertas/fechadas e projeção de saldo.

## Observações
- **RLS:** `user_id = auth.uid()`.
- Faturas podem ser criadas *on-demand* (lazy) ao lançar uma compra ou parcela futura naquela competência.
- O valor total da fatura é a soma das [[transactions]] vinculadas a `invoice_id` (despesas menos eventuais estornos/créditos na fatura). Ver [[gestao-cartoes-faturas]].
