---
tipo: arquitetura
area: dashboard
camada: fullstack
status: ativo
tokens: baixo
fonte:
  - src/app/page.tsx
  - src/components/DashboardView.tsx
  - src/lib/finance-engine.ts
atualizado: 2026-12-26
tags: [dashboard, resumo-mensal, graficos]
---

> [!tldr] TL;DR
> Consolida a visão analítica mensal do usuário: cards de Entrada, Saída, Saldo Atual e Saldo Previsto, evolução dos últimos 7 dias, listas de despesas pendentes e últimas despesas, e gráfico de rosca por recorrência (Fixas, Parceladas, Variáveis).

# Dashboard — Resumo Mensal

## Responsabilidade
- **Faz:** Agregar receitas, despesas e saldos para o mês/ano selecionado, renderizar indicadores visuais de saúde financeira e destacar pendências imediatas.
- **Não faz:** Alterar regras de cálculo de fatura ou editar estrutura de contas (delega ações rápidas de efetivação para [[gestao-transacoes]]).

## Como funciona (essencial)
1. O usuário seleciona o período (mês/ano; default: mês corrente) ou usa a **busca global** no topo (procura em todo o histórico de contas e cartões e abre `TransactionDetailModal` ao clicar).
2. A camada de consulta agrega dados de [[accounts]], [[transactions]] e [[invoices]]:
   - **Cards principais:**
     - **Entradas:** soma de receitas (`type = 'income'`) no mês.
     - **Saídas:** soma de despesas (`type = 'expense'`) no mês (respeitando competência sem duplicar pagamento de fatura).
     - **Saldo Atual:** soma do saldo efetivado de todas as contas com `include_in_total = true`.
     - **Saldo Previsto:** Saldo Atual + receitas pendentes - despesas/faturas pendentes até o fim do mês.
   - **Evolução dos últimos 7 dias:** série diária de entradas vs. saídas ou saldo acumulado nos últimos 7 dias.
   - **Despesas pendentes:** lista ordenada por data das despesas `is_paid = false` no período, com ação rápida para efetivar.
   - **Últimas despesas:** lista das despesas mais recentes (efetivadas ou lançadas).
   - **Gráfico de rosca por recorrência:** distribuição percentual e absoluta das despesas do mês agrupadas por `recurrence_type` (`fixed`, `installment`, `variable`).

## Interface / contrato
- **Entrada:** `month` (`1..12`), `year` (`YYYY`), opcionalmente filtro de conta.
- **Saída (DTO do resumo):**
  - `totals: { income, expense, currentBalance, projectedBalance }`
  - `last7Days: Array<{ date, income, expense, balance }>`
  - `pendingExpenses: TransactionSummary[]`
  - `recentExpenses: TransactionSummary[]`
  - `recurrenceBreakdown: Array<{ type: 'fixed' | 'installment' | 'variable', total, percentage }>`

## Dependências e relações
- Depende de: [[accounts]], [[transactions]], [[invoices]], [[gestao-contas]], [[gestao-transacoes]]
- Decisões: [[ADR-002-arquitetura-mvp-e-open-finance-fase-2]]

## Gotchas
- **Dupla contagem de cartão de crédito:** nunca somar simultaneamente as compras individuais da fatura (`invoice_id IS NOT NULL`) e a transação de pagamento da fatura (`payment_transaction_id`) no card de **Saídas** do mês. Definir regra consistente por competência da fatura e usar o pagamento apenas no fluxo de caixa da conta.
- **Transferências:** `type = 'transfer'` não deve entrar em **Entradas** nem em **Saídas** do dashboard.
