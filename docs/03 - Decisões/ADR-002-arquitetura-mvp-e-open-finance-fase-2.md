---
tipo: decisao
area: arquitetura
status: ativo
tokens: baixo
fonte: []
decisao: aceita
data: 2026-12-26
atualizado: 2026-12-26
tags: [adr, mvp, open-finance, arquitetura]
---

> [!tldr] TL;DR
> O MVP será uma aplicação web (Next.js + Supabase/PostgreSQL) com entrada manual e suporte planejado a importação OFX/CSV, adiando a integração Open Finance (via agregador como Pluggy/Belvo) para a Fase 2. Isso elimina custo recorrente, burocracia de homologação e complexidade de sincronização antes de validar o núcleo do produto.

# ADR-002 — Arquitetura do MVP Web/Local-First e Open Finance na Fase 2

## Contexto
O FinancasPro tem como objetivo entregar um controle financeiro pessoal completo (multi-contas, competência/efetivação, faturas de cartão e projeção de saldo). Integrar bancos via Open Finance logo no início traz custos de API por conexão ativa, tratamento de webhooks/reconciliação, deduplicação de lançamentos e instabilidades de conectores bancários — riscos que podem atrasar a entrega do núcleo funcional.

## Decisão
1. **Fase 1 (MVP):** Construir a aplicação como web app com persistência relacional em PostgreSQL (Supabase com Auth e RLS) e foco em experiência ágil (atualizações otimistas / local-first na percepção do usuário). A entrada de dados será manual, podendo incluir importação assíncrona de arquivos **OFX/CSV** ainda no MVP para facilitar a migração inicial.
2. **Fase 2 (Pós-MVP):** Adicionar integração **Open Finance** através de um agregador especializado (como **Pluggy** ou **Belvo**), desacoplado por uma camada de sincronização e reconciliação para importar contas, transações e faturas automaticamente e aplicar categorização inteligente.
3. **Preparação no Schema:** Desde o MVP, as tabelas centrais (`accounts`, `credit_cards`, `invoices`, `transactions`) manterão fronteiras claras de domínio para permitir adicionar `external_id` / metadados de origem na Fase 2 sem refatoração destrutiva.

## Alternativas consideradas
- **Integrar Open Finance diretamente com instituições financeiras (sem agregador)** — inviável para um produto pessoal/MVP pela exigência regulatória do Banco Central, certificados mTLS e manutenção individual de dezenas de bancos.
- **Open Finance obrigatório já no MVP via Pluggy/Belvo** — aumenta custo fixo/variável antes da validação do modelo de faturas e saldos, além de adicionar complexidade de deduplicação (compra manual vs. compra importada).
- **Aplicação 100% offline/local (SQLite/IndexedDB sem backend)** — dificulta acesso multi-dispositivo (desktop + mobile) e futura integração de webhooks do Open Finance na Fase 2.

## Consequências
- ✅ Entrega rápida do MVP com foco total em precisão de saldos, efetivação e ciclo de faturas.
- ✅ Custo de infraestrutura próximo de zero na fase inicial (free tier de Vercel + Supabase).
- ✅ Importação OFX/CSV oferece atalho prático sem depender de APIs bancárias pagas.
- ⚠️ Exige disciplina de lançamento manual (ou importação de extratos) até a chegada da Fase 2.
- ⚠️ A futura camada de reconciliação na Fase 2 precisará lidar com deduplicação entre lançamentos manuais e importados.

## Relacionado
- Afeta: [[visao-geral]], [[gestao-contas]], [[gestao-transacoes]], [[gestao-cartoes-faturas]]
- Banco de dados: [[accounts]], [[credit-cards]], [[invoices]], [[transactions]]
- Decisão anterior: [[ADR-001-cofre-de-contexto]]
