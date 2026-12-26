---
tipo: arquitetura
area: contas
camada: fullstack
status: ativo
tokens: baixo
fonte:
  - src/app/(app)/layout.tsx
  - src/app/(app)/contas/page.tsx
  - src/app/(app)/contas/[id]/page.tsx
  - src/components/AccountsView.tsx
  - src/components/AccountDetailView.tsx
  - src/components/FinanceContext.tsx
  - src/lib/finance-engine.ts
  - src/lib/actions.ts
atualizado: 2026-12-26
tags: [contas, carteiras, saldos]
---

> [!tldr] TL;DR
> Gerencia múltiplas contas/carteiras com distinção visual entre efetivadas e pendentes na listagem (`/contas`) e tela dedicada **Detalhes da Conta** (`/contas/[id]`) com resumo por movimentação (efetivadas vs. pendentes) e extrato agrupado por dia com saldo acumulado.

# Gestão de Contas e Carteiras

## Responsabilidade
- **Faz:** CRUD de contas/carteiras, arquivamento seguro e cálculo consolidado de movimentações e saldos por conta.
- **Não faz:** Gerenciar limites de cartão de crédito (responsabilidade de [[gestao-cartoes-faturas]]).

## Como funciona (essencial)
1. Cada conta nasce em [[accounts]] com um `initial_balance` e um tipo (`checking`, `savings`, `investment`, `wallet`, `purpose`).
2. Para cada conta (e para o período selecionado), o módulo calcula a partir de [[transactions]]:
   - **Saldo Inicial (`openingBalance`):** `initial_balance` **+** soma de todas as movimentações anteriores ao mês selecionado (carrega automaticamente o saldo final do mês anterior para o mês seguinte).
   - **Receitas:** soma de `type = 'income'` vinculadas a `account_id`.
   - **Despesas:** soma de `type = 'expense'` vinculadas a `account_id` (incluindo pagamentos de fatura debitados nela).
   - **Transf. Crédito:** soma de `type = 'transfer'` onde `destination_account_id = account.id`.
   - **Transf. Débito:** soma de `type = 'transfer'` onde `account_id = account.id`.
   - **Saldo Atual:** considera apenas lançamentos com `is_paid = true`.
   - **Saldo Previsto:** considera lançamentos com `is_paid = true` **e** `is_paid = false` até o fim do período.
   - **Separação visual na listagem (`/contas`):** colunas exibem efetivadas em destaque e pendentes abaixo (`+R$ X pend.`); contas com `pendingCount > 0` recebem borda/selo âmbar.
3. **Detalhes da Conta (`/contas/[id]`):** layout 2 colunas — esquerda com Saldo Inicial, seção expansível **Movimentação** (Receitas, Transf. creditadas/debitadas e Despesas divididas em Efetivadas/Pendentes), Saldo Atual, Saldo Previsto e Saldo sem o inicial; direita com **Extrato** agrupado por dia (`DD • dia-da-semana`), saldo acumulado diário e clique em qualquer transação abrindo [[gestao-transacoes|TransactionDetailModal]].

## Interface / contrato
- **Ações:** `createAccount`, `updateAccount`, `archiveAccount`, `listAccountsWithBalances(month, year)`.
- **Saída por conta:** `{ id, name, type, initialBalance, income, expense, transferCredit, transferDebit, currentBalance, projectedBalance, includeInTotal }`.

## Dependências e relações
- Depende de: [[accounts]], [[transactions]]
- Usado por: [[dashboard-resumo-mensal]], [[gestao-transacoes]], [[gestao-cartoes-faturas]] (como Conta de Pagamento)
- Decisões: [[ADR-002-arquitetura-mvp-e-open-finance-fase-2]]

## Gotchas
- **Exclusão de conta com histórico:** nunca fazer `DELETE` físico em conta que possui transações ou cartões vinculados; usar `is_archived = true` para preservar a integridade dos saldos históricos.
- **Contas fora do total:** na tela `/contas`, os cards consolidados sempre somam **todas** as contas ativas. Cada conta possui toggle rápido (`Eye`/`EyeOff`, `toggleAccountIncludeInTotalAction`) para marcar/desmarcar `include_in_total`, controlando exclusivamente se ela entra no Saldo Atual/Previsto do [[dashboard-resumo-mensal]].
