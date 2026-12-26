---
tipo: arquitetura
area: transacoes
camada: fullstack
status: ativo
tokens: baixo
fonte:
  - src/app/(app)/transacoes/page.tsx
  - src/components/TransactionsView.tsx
  - src/components/TransactionModal.tsx
  - src/components/TransactionDetailModal.tsx
  - src/components/ConfirmModal.tsx
  - src/lib/actions.ts
atualizado: 2026-12-26
tags: [transacoes, extrato, parcelamento, recorrencia]
---

> [!tldr] TL;DR
> Controla o ciclo completo de lançamentos financeiros em quatro visões (Despesas, Receitas, Transferências e Extrato Geral) com filtro por mês/ano, status Efetivada vs. Pendente, categorias/subcategorias e geração automática de parcelas (`1/12`, `6/10`).

# Gestão de Transações e Extrato

## Responsabilidade
- **Faz:** Criar, editar, efetivar/estornar e excluir receitas, despesas e transferências; gerar séries parceladas e recorrentes; filtrar e exibir extratos por mês/ano.
- **Não faz:** Fechar ou quitar faturas de cartão (apenas vincula despesas de cartão à fatura correta via [[gestao-cartoes-faturas]]).

## Como funciona (essencial)
1. **Abas da interface:**
   - **Despesas:** `type = 'expense'` (em conta ou cartão), com toggle rápido de efetivação (`is_paid`).
   - **Receitas:** `type = 'income'`, vinculadas a uma conta.
   - **Transferências:** `type = 'transfer'` entre `account_id` (origem) e `destination_account_id` (destino).
   - **Extrato Geral:** visão cronológica unificada de todas as movimentações do mês/ano selecionado.
2. **Parcelamento (`recurrence_type = 'installment'`):**
   - Ao lançar uma compra/receita em *N* parcelas, o usuário escolhe se o valor digitado é o **Valor total** (divide com ajuste de centavos na 1ª parcela) ou o **Valor da parcela** (repete o valor exato em cada uma das *N* parcelas).
   - O sistema gera *N* registros em [[transactions]] compartilhando o mesmo `installment_group_id`, com `installment_current` de `1` a `N` e `installment_total = N`, avançando 1 mês (ou 1 fatura em [[invoices]]) por parcela.
3. **Recorrência fixa (`recurrence_type = 'fixed'`):**
   - Marca despesas/receitas recorrentes para projeção mensal e classificação no gráfico de rosca do [[dashboard-resumo-mensal]].
4. **Efetivação, Atalhos (`F1`/`F2`/`F3`) e Modal de Detalhes (`TransactionDetailModal`):**
   - **Atalhos globais de teclado** em `FinanceContext.tsx`: `F1` (Receita), `F2` (Despesa) e `F3` (Transferência entre contas), exibidos na barra lateral desktop.
   - Clicar em qualquer transação (no extrato da conta ou em `/transacoes`) abre o modal de detalhes com: **Editar**, **Excluir** (via `ConfirmModal`, nunca `window.confirm`), **Alterar Valor**, **Duplicar**, **Transformar em Receita/Despesa** e switch rápido de **Efetivada**.
   - Alternar `is_paid` move o impacto do lançamento entre **Saldo Previsto** e **Saldo Atual** imediatamente.

## Interface / contrato
- **Filtros de consulta:** `tab` (`expenses | incomes | transfers | statement`), `month`, `year`, `accountId?`, `categoryId?`, `status?` (`paid | pending`), `recurrenceType?`.
- **Ações:** `createTransaction` (simples ou parcelada), `updateTransaction` (escopo: apenas esta ou esta e futuras), `toggleTransactionPaid`, `deleteTransaction`.

## Dependências e relações
- Depende de: [[transactions]], [[categories]], [[accounts]], [[invoices]]
- Usado por: [[dashboard-resumo-mensal]], [[gestao-contas]], [[gestao-cartoes-faturas]]
- Decisões: [[ADR-002-arquitetura-mvp-e-open-finance-fase-2]]

## Gotchas
- **Edição/exclusão de compras parceladas:** sempre perguntar o escopo ao usuário ("somente esta parcela" vs. "esta e as próximas"), preservando parcelas já pagas em faturas fechadas/pagas.
- **Arredondamento de parcelas:** ao dividir um valor total (ex.: R\$ 100,00 em 3x), absorver a diferença de centavos na 1ª parcela (`33,34 + 33,33 + 33,33`) para manter a soma exata.
