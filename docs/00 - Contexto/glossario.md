---
tipo: contexto
area: projeto
status: ativo
tokens: baixo
fonte: []
atualizado: 2026-12-26
tags: [glossario, dominio, financas]
---

> [!tldr] TL;DR
> Dicionário canônico dos termos financeiros do FinancasPro (efetivação, faturas, recorrências, transferências e saldos). Consulta obrigatória para manter consistência entre regras de negócio, banco de dados e UI.

# Glossário

| Termo | Significado | Nota relacionada |
|---|---|---|
| **Efetivação (`is_paid`)** | Confirmação de que uma transação (receita, despesa ou pagamento de fatura) efetivamente entrou ou saiu da conta. Separa lançamentos **Efetivados** (impactam o Saldo Atual) de **Pendentes** (impactam apenas o Saldo Previsto). | [[gestao-transacoes]], [[transactions]] |
| **Competência** | Mês/ano ao qual um lançamento pertence contabilmente (ex.: compra no cartão em março entra na competência da fatura de março/abril), independente da data exata da liquidação em conta. | [[gestao-transacoes]], [[invoices]] |
| **Fatura Aberta** | Fatura do ciclo atual do cartão de crédito, antes do **Dia de Fechamento**, que ainda aceita novos lançamentos de compras. | [[gestao-cartoes-faturas]], [[invoices]] |
| **Fatura Fechada** | Fatura cujo período de compras já encerrou (após o **Dia de Fechamento**), com valor consolidado aguardando pagamento até o **Dia de Vencimento**. | [[gestao-cartoes-faturas]], [[invoices]] |
| **Fatura Paga** | Fatura quitada mediante débito efetivado na **Conta de Pagamento** vinculada ao cartão, liberando o limite consumido por ela. | [[gestao-cartoes-faturas]], [[invoices]] |
| **Recorrência Fixa** | Lançamento recorrente de valor regular ou contínuo todos os meses (ex.: aluguel, internet, assinaturas, salário). | [[gestao-transacoes]], [[dashboard-resumo-mensal]] |
| **Recorrência Parcelada** | Lançamento dividido em *N* parcelas mensais numeradas (`1/12`, `6/10`), comum em compras no cartão de crédito ou financiamentos. | [[gestao-transacoes]], [[transactions]] |
| **Recorrência Variável** | Lançamento pontual ou esporádico sem periodicidade fixa (ex.: restaurante, farmácia, compras avulsas). | [[gestao-transacoes]], [[dashboard-resumo-mensal]] |
| **Transferência entre Contas** | Movimentação de saldo de uma conta de origem (**Transf. Débito**) para uma conta de destino (**Transf. Crédito**). Não entra como receita nem despesa no resultado mensal, preservando o patrimônio líquido total. | [[gestao-contas]], [[gestao-transacoes]] |
| **Saldo Inicial** | Valor de abertura configurado na criação de uma conta, base para o cálculo acumulado de saldos. | [[gestao-contas]], [[accounts]] |
| **Saldo Atual** | Saldo real disponível hoje na conta: `Saldo Inicial + Receitas Efetivadas - Despesas Efetivadas + Transf. Crédito Efetivadas - Transf. Débito Efetivadas`. | [[gestao-contas]], [[dashboard-resumo-mensal]] |
| **Saldo Previsto** | Projeção de saldo ao fim do período selecionado considerando todos os lançamentos efetivados **mais** os lançamentos pendentes (receitas, despesas, transferências e faturas agendadas). | [[gestao-contas]], [[dashboard-resumo-mensal]] |
| **Limite Total / Valor em Aberto / Limite Disponível** | No cartão de crédito: **Limite Total** é o teto contratado; **Valor em Aberto** soma todas as faturas/parcelas ainda não pagas; **Limite Disponível** = `Limite Total - Valor em Aberto`. | [[gestao-cartoes-faturas]], [[credit-cards]] |
| **Open Finance (Fase 2)** | Integração bancária regulada (via agregador como Pluggy ou Belvo) planejada para o pós-MVP para importar contas, transações e faturas automaticamente. | [[ADR-002-arquitetura-mvp-e-open-finance-fase-2]] |

> Sempre que aparecer um termo novo de domínio numa nota, registre-o aqui e linke.
