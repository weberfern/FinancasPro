---
tipo: arquitetura
area: cartoes
camada: fullstack
status: ativo
tokens: baixo
fonte:
  - src/app/(app)/cartoes/page.tsx
  - src/components/CreditCardsView.tsx
  - src/components/ImportCardCsvModal.tsx
  - src/lib/csv-import.ts
  - src/lib/finance-engine.ts
  - src/lib/actions.ts
atualizado: 2026-12-26
tags: [cartoes, faturas, limite, credito]
---

> [!tldr] TL;DR
> Gerencia cartões de crédito, cálculo de limite (Total, Valor em Aberto, Disponível) e o ciclo completo de faturas mensais (`Aberta` → `Fechada` → `Paga`), incluindo roteamento automático de compras pela data de fechamento e quitação na conta vinculada.

# Gestão de Cartões de Crédito e Faturas

## Responsabilidade
- **Faz:** CRUD de cartões, determinação automática de qual fatura recebe cada compra/parcela, cálculo de limite disponível, exibição do extrato detalhado da fatura e fluxo de pagamento da fatura.
- **Não faz:** Movimentar saldos de conta diretamente sem gerar a transação de pagamento correspondente em [[transactions]].

## Como funciona (essencial)
1. **Roteamento de compras para faturas:**
   - Dada uma compra na data *D* em um cartão com `closing_day`:
     - Se `dia(D) < closing_day` (ou `<=`, conforme regra fixa do sistema), a compra entra na fatura do mês corrente; caso contrário, entra na fatura do mês seguinte.
   - Se a fatura correspondente em [[invoices]] ainda não existir, ela é criada automaticamente com `status = 'open'`.
   - Compras parceladas distribuem as parcelas `1..N` nas *N* faturas consecutivas.
2. **Ciclo de vida da fatura:**
   - **Aberta (`open`):** antes da `closing_date`; aceita novos lançamentos.
   - **Fechada (`closed`):** após a `closing_date`; valor consolidado aguardando pagamento até `due_date`.
   - **Paga (`paid`):** ao acionar "Pagar Fatura", o sistema cria (ou efetiva) uma transação de débito na `payment_account_id` do cartão, vincula `payment_transaction_id`, marca `status = 'paid'` e `paid_at = now()`.
3. **Cálculo de limites (regra bancária em `computeCreditCardSummaries`):**
   - **Limite Total:** `credit_cards.credit_limit`.
   - **Valor em Aberto (`openAmount`):** soma o **saldo restante inteiro** de compras parceladas (`k..N`, reservando automaticamente parcelas futuras ainda não projetadas no banco), parcelas aceleradas 1x, estornos/créditos e despesas variáveis/fixas apenas até o ciclo corrente/fechado (assinaturas fixas projetadas 12 meses à frente **não** travam o limite).
   - **Limite Disponível:** `Limite Total - Valor em Aberto`.
4. **Importação de CSV na fatura (`ImportCardCsvModal`) e Extrato Diário:**
   - Parser em `src/lib/csv-import.ts` suporta CSV multi-seção estilo Bradesco (`WEBER FERNANDES ;;; 0002`, cabeçalhos repetidos `Data;Histórico;Valor(US$);Valor(R$)`, datas curtas `DD/MM`, Windows-1252/UTF-8, `SALDO ANTERIOR`/`PAG BOLETO` desmarcados, estornos negativos como `income` e parcelas `1/10`, `13/60`). Modal permite escolher explicitamente **Mês e Ano da fatura de destino**.
   - **Gotcha:** o CSV do Bradesco pode vir sem quebras de linha utilizáveis (tudo em uma linha ou só `\r`). O parser divide por `\r\n|\r|\n` e, se não achar linhas/rows, cai em `scanStatementStream` (regex contínua `DD/MM;Hist;US$;R$` — valores sempre com 2 decimais separam `79,49` da data seguinte). Validado: 112 linhas, 110 selecionadas, total líquido = R$ 6.561,00 (bate com o banco).
   - **Deduplicação na prévia (`markDuplicateCsvRows`):** compara `(data, descrição normalizada, valor, direção)` contra lançamentos já existentes no cartão (priorizando a fatura de destino; cada transação existente é consumida 1x para preservar compras legítimas repetidas). Duplicatas vêm desmarcadas com badge de alerta (`Duplicada nesta fatura` / `Já lançada no cartão`) e banner com botão *Marcar apenas novas*.
   - **Projeção automática de parcelas e fixas:** na importação (`importCardCsvTransactionsAction`) e via botão *Projetar próximas faturas* (`projectInvoiceFutureTransactionsAction`), projeta parcelas restantes (`k+1..N`) **mantendo a data original da compra** (padrão dos bancos BR — evita duplicidade na reimportação da fatura seguinte) e despesas `fixed` (12 meses). Ignora compras aceleradas (múltiplas parcelas na mesma fatura, ex.: `Suno 1/12..12/12`) e deduplica contra faturas futuras existentes. Parser detecta automaticamente assinaturas/serviços recorrentes (`Fixa`), editável por clique na prévia.
5. **Aba Parcelamentos e Antecipação (`computeCardInstallmentPlans`):**
   - Lista todos os parcelamentos ativos do cartão com progresso (`X de Y pagas`, `Z restantes`), total necessário para quitar cada compra e botão **Adiantar** com simulador de % de desconto (`settleCardInstallmentsAction`).
   - Extrato da fatura exibe timeline agrupada por dia (`DD/MM/YYYY • dia`) com subtotal acumulado **Fatura** por dia e clique em cada item abrindo `TransactionDetailModal`.

## Interface / contrato
- **Ações:** `createCreditCard`, `updateCreditCard`, `getCardSummary(cardId)`, `getInvoiceStatement(cardId, month, year)`, `payInvoice(invoiceId, paymentAccountId, paidAt)`.
- **Saída do card do cartão:** `{ id, name, creditLimit, openAmount, availableLimit, closingDay, dueDay, paymentAccount, currentInvoiceStatus }`.

## Dependências e relações
- Depende de: [[credit-cards]], [[invoices]], [[transactions]], [[accounts]]
- Usado por: [[dashboard-resumo-mensal]], [[gestao-transacoes]]
- Decisões: [[ADR-002-arquitetura-mvp-e-open-finance-fase-2]]

## Gotchas
- **Virada de ano no vencimento:** quando `closing_day > due_day` (ex.: fecha dia 25, vence dia 5), a data de vencimento cai no mês seguinte — atenção especial na virada de dezembro para janeiro.
- **Reabertura/estorno de pagamento:** se o usuário desfizer o pagamento de uma fatura `paid`, deve-se remover/estornar a `payment_transaction_id` associada e retornar a fatura para `closed` (ou `open` se anterior ao fechamento).
