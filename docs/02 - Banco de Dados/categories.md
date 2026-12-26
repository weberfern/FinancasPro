---
tipo: banco
area: transacoes
status: ativo
tokens: baixo
fonte:
  - supabase/migrations/001_initial_schema.sql
atualizado: 2026-12-26
tags: [schema, categorias]
---

> [!tldr] TL;DR
> Hierarquia de categorias e subcategorias (1 nível via `parent_id`) para classificar receitas e despesas. Suporta categorias padrão do sistema e personalização por usuário.

# Tabela: `categories`

## Colunas (essenciais)
| Coluna | Tipo | Nota |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK → [[users]] (NOT NULL) |
| `parent_id` | uuid | FK opcional → `categories(id)` para subcategorias |
| `name` | text | Nome da categoria (ex.: "Alimentação", "Mercado") |
| `type` | text | Enum/check: `income` (receita) ou `expense` (despesa) |
| `color` | text | Cor hex para gráficos e badges |
| `icon` | text | Ícone exibido nas listas de transações |
| `is_archived` | boolean | Oculta da seleção de novos lançamentos sem quebrar histórico |
| `created_at` | timestamptz | Data de criação |

## Relações
- FK → [[users]]
- Auto-relação opcional: `parent_id` → `categories(id)`
- Referenciada por: [[transactions]]

## Índices / constraints relevantes
- Índice em `(user_id, type, is_archived)` para popular seletores de categoria por tipo de transação.
- Constraint opcional para impedir profundidade > 2 níveis (categoria → subcategoria).

## Observações
- **RLS:** `user_id = auth.uid()`.
- Transferências entre contas não exigem categoria (`category_id` pode ser `NULL` em [[transactions]]).
- Na Fase 2 (Open Finance), esta tabela será o alvo da categorização inteligente — ver [[ADR-002-arquitetura-mvp-e-open-finance-fase-2]].
