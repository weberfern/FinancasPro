---
tipo: aprendizado
area: arquitetura
status: ativo
tokens: baixo
fonte:
  - src/app/(app)/layout.tsx
  - src/components/FinanceContext.tsx
  - src/lib/supabase/middleware.ts
  - src/app/globals.css
  - src/components/ConfirmModal.tsx
atualizado: 2026-12-26
tags: [aprendizado, performance, tailwind-v4, ux, supabase]
---

> [!tldr] TL;DR
> Três padrões fixos do FinancasPro para não repetir retrabalho: (1) dados carregados uma única vez no layout `(app)` + `FinanceContext` para troca instantânea de abas; (2) regra global de `cursor: pointer` no `globals.css` (Tailwind v4 remove de `<button>`); (3) sempre usar `ConfirmModal`, nunca `window.confirm()`.

# Padrões de Performance, Tailwind v4 e Modais

## 1. Navegação instantânea entre abas (Next.js + Supabase)
- **Problema:** chamar `supabase.auth.getUser()` no middleware + `loadFinanceWorkspace()` em cada página `force-dynamic` gerava ~1.5s de latência em cada troca de aba.
- **Solução:** todas as rotas autenticadas vivem em `src/app/(app)/` sob um `layout.tsx` único que valida `getUser()` e injeta os dados no `FinanceProvider`. O middleware faz apenas fast-path por cookie `sb-*`, enquanto `layout.tsx` e todas as Server Actions validam `auth.getUser()` criptograficamente. Mutações chamam `revalidatePath("/", "layout")`.

## 2. Cursor de clique no Tailwind CSS v4
- **Gotcha:** o Preflight do Tailwind v4 define `cursor: default` em `<button>`.
- **Solução:** regra global `@layer base` em `src/app/globals.css` aplicando `cursor: pointer` a botões, links, selects, checkboxes e `[role="button"]`.

## 3. Confirmações sempre via `ConfirmModal` e Paginação via `Pagination`
- Nunca usar `window.confirm()` ou `window.alert()`. Reutilizar `src/components/ConfirmModal.tsx` (suporta 2 ou 3 ações, como exclusão de parcelas).
- Todas as listas de transações (`/transacoes`, `/contas/[id]` e `/cartoes`) usam `src/components/Pagination.tsx` (mais recente → mais antigo, seletor de itens por página, sem rolagem infinita).

## Relacionado
- [[gestao-contas]], [[gestao-transacoes]], [[gestao-cartoes-faturas]]
