---
tipo: banco
area: cartoes
status: ativo
tokens: baixo
fonte:
  - supabase/migrations/001_initial_schema.sql
atualizado: 2026-12-26
tags: [schema, cartoes, credito]
---

> [!tldr] TL;DR
> Cadastro dos cartões de crédito do usuário com limite total, dias de fechamento e vencimento, e vínculo com a conta bancária usada para pagar a fatura. Valor em aberto e limite disponível são derivados das faturas e lançamentos não pagos.

# Tabela: `credit_cards`

## Colunas (essenciais)
| Coluna | Tipo | Nota |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK → [[users]] (NOT NULL) |
| `payment_account_id` | uuid | FK → [[accounts]] (conta padrão para débito do pagamento da fatura) |
| `name` | text | Nome do cartão (ex.: "Nubank Ultravioleta", "Inter Black") |
| `brand` | text | Bandeira opcional (`visa`, `mastercard`, `elo`, `amex`) |
| `credit_limit` | numeric(14,2) | Limite Total contratado (> 0) |
| `closing_day` | smallint | Dia de fechamento da fatura (`1..31`) |
| `due_day` | smallint | Dia de vencimento da fatura (`1..31`) |
| `color` | text | Cor visual do cartão na UI |
| `is_archived` | boolean | Arquiva cartão cancelado mantendo histórico de faturas |
| `created_at` | timestamptz | Data de criação |

## Relações
- FK → [[users]]
- FK → [[accounts]] (`payment_account_id`)
- Referenciada por: [[invoices]]

## Índices / constraints relevantes
- `CHECK (closing_day BETWEEN 1 AND 31)` e `CHECK (due_day BETWEEN 1 AND 31)`.
- `CHECK (credit_limit >= 0)`.
- Índice em `(user_id, is_archived)`.

## Observações
- **RLS:** `user_id = auth.uid()`.
- **Cálculo de limite:** `Valor em Aberto` = soma das despesas em [[transactions]] vinculadas a [[invoices]] cujo status seja `open` ou `closed` (ou parcelas futuras ainda não pagas); `Limite Disponível` = `credit_limit - Valor em Aberto`. Ver regras detalhadas em [[gestao-cartoes-faturas]].
- Em meses com menos de 31 dias, `closing_day` / `due_day` devem ser ajustados ao último dia válido do mês na camada de domínio.
