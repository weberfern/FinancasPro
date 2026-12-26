---
tipo: contexto
area: projeto
status: ativo
tokens: baixo
fonte:
  - package.json
  - src/app/layout.tsx
  - src/middleware.ts
  - supabase/migrations/001_initial_schema.sql
atualizado: 2026-12-26
tags: [overview, stack, financas]
---

> [!tldr] TL;DR
> **FinancasPro** é um sistema de gestão financeira pessoal inspirado no *Minhas Finanças*, com controle multi-contas, lançamentos por competência/efetivação, gestão completa de cartões e faturas, transferências e dashboard mensal. Stack inicial planejada: **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase (PostgreSQL + Auth + RLS)**.

# Visão Geral do Projeto

> [!info] Esta é a nota mais lida do cofre. Mantenha-a densa e atual — ela substitui "ler o repositório pra entender o projeto".

## O que é
Sistema web de gestão financeira pessoal focado em previsibilidade de caixa e controle detalhado de cartões de crédito. Permite gerenciar múltiplas carteiras/contas (corrente, poupança, investimentos ou contas por finalidade como Combustível/Comida), acompanhar despesas e receitas efetivadas vs. pendentes, parcelar compras e consolidar faturas mensais de cartão.

## Escopo por fases
- **Fase 1 (MVP):** Dashboard mensal analítico, gestão de contas, transações (despesas, receitas, transferências e extrato geral com parcelamento e recorrência) e cartões de crédito com ciclo completo de faturas. Entrada manual + importação OFX/CSV opcional.
- **Fase 2 (Pós-MVP):** Integração Open Finance via agregador (Pluggy/Belvo) para sincronização automática de contas, faturas e categorização inteligente — ver [[ADR-002-arquitetura-mvp-e-open-finance-fase-2]].

## Stack (planejada para o MVP)
| Camada | Tecnologia |
|---|---|
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS |
| Backend | Next.js Server Actions / Route Handlers |
| Banco & Auth | Supabase (PostgreSQL, Auth, Row Level Security) |
| Infra/Deploy | Vercel (app) + Supabase Cloud (banco) |

> Nota: a stack acima segue o padrão sugerido e pode ser ajustada antes da geração do código-fonte.

## Como rodar (dev)
```bash
cp .env.local.example .env.local # preencher credenciais Supabase
# Executar supabase/migrations/001_initial_schema.sql no SQL Editor do Supabase
npm install
npm run dev
```

## Estrutura lógica (módulos do MVP)
- **Dashboard / Resumo Mensal** → [[dashboard-resumo-mensal]]
- **Contas e Carteiras** → [[gestao-contas]]
- **Transações e Extrato** → [[gestao-transacoes]]
- **Cartões de Crédito e Faturas** → [[gestao-cartoes-faturas]]
- **Modelo de Dados** → [[users]], [[accounts]], [[categories]], [[credit-cards]], [[invoices]], [[transactions]]

## Decisões e dívidas que moldam o projeto
- Decisões: [[ADR-001-cofre-de-contexto]], [[ADR-002-arquitetura-mvp-e-open-finance-fase-2]]
- Dívidas: ver painel em [[_INDICE]]
