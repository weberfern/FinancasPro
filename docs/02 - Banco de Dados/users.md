---
tipo: banco
area: auth
status: ativo
tokens: baixo
fonte:
  - supabase/migrations/001_initial_schema.sql
atualizado: 2026-12-26
tags: [schema, auth, usuarios]
---

> [!tldr] TL;DR
> Guarda o perfil do usuário autenticado (espelho de `auth.users` no Supabase) e preferências financeiras globais (moeda padrão, dia de início do mês). É a raiz de isolamento multi-tenant via RLS para todas as demais tabelas.

# Tabela: `users`

## Colunas (essenciais)
| Coluna | Tipo | Nota |
|---|---|---|
| `id` | uuid | PK, FK para `auth.users(id)` (Supabase Auth) |
| `full_name` | text | Nome exibido no perfil e saudações do dashboard |
| `email` | text | Único, sincronizado do provedor de autenticação |
| `currency` | text | Moeda padrão (default `'BRL'`) |
| `created_at` | timestamptz | Data de criação do perfil |
| `updated_at` | timestamptz | Última atualização |

## Relações
- Referenciada por: [[accounts]], [[categories]], [[credit-cards]], [[invoices]], [[transactions]]

## Índices / constraints relevantes
- `UNIQUE (email)`
- `ON DELETE CASCADE` a partir de `auth.users` para remoção limpa de conta.

## Observações
- **RLS obrigatório:** `auth.uid() = id` em `SELECT` e `UPDATE`.
- Recomenda-se trigger em `auth.users` (`AFTER INSERT`) para criar o registro em `public.users` e semear categorias padrão em [[categories]].
- Ver decisão de arquitetura em [[ADR-002-arquitetura-mvp-e-open-finance-fase-2]].
