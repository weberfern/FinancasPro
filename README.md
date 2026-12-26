# 💰 FinancasPro

Sistema web de **gestão financeira pessoal** inspirado no *Minhas Finanças*, construído com **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS v4** e **Supabase (PostgreSQL + Auth + RLS)**.

Controle múltiplas contas, lançamentos por competência e efetivação, parcelamentos automáticos, recorrências fixas, cartões de crédito com ciclo completo de faturas, importação inteligente de CSV bancário, atalhos de teclado, PWA instalável no celular e API HTTP/JSON para integrações externas.

---

## 📸 Demonstração

### Dashboard — Resumo Mensal
![Dashboard FinancasPro](public/screenshots/dashboard.png)

### Cartões de Crédito & Faturas
![Cartões de Crédito FinancasPro](public/screenshots/cartoes.png)

---

## ✨ Funcionalidades

- **Dashboard / Resumo Mensal (`/`)**
  - Cards de **Entradas**, **Saídas**, **Saldo Atual** (efetivado) e **Saldo Previsto** (incluindo pendentes e faturas).
  - Gráfico de barras da **Evolução dos últimos 7 dias**.
  - Gráfico de rosca de **Despesas por recorrência** (*Fixas*, *Parceladas* e *Variáveis*).
  - Listas de **Despesas pendentes** (com efetivação em 1 clique) e **Últimas despesas**.
- **Contas e Carteiras (`/contas` e `/contas/[id]`)**
  - Múltiplas contas (corrente, poupança, investimentos ou finalidades como *Combustível* e *Comida*).
  - Separação visual entre valores **efetivados** e **pendentes** na tabela.
  - Toggle individual (`Eye`/`EyeOff`) para escolher exatamente quais contas somam no **Dashboard**, mantendo sempre o consolidado real na aba **Contas**.
  - Tela **Detalhes da Conta** com movimentação expansível e extrato agrupado por dia com saldo acumulado.
- **Transações e Extrato (`/transacoes`)**
  - Abas *Despesas*, *Receitas*, *Transferências* e *Extrato Geral* com busca, filtros e **paginação** (mais recente → mais antigo).
  - Parcelamento com escolha entre **Valor total** (divisão exata) ou **Valor da parcela** (repetição exata).
  - Lançamentos **Fixos** projetados automaticamente para os próximos 12 meses.
  - Modal completo de **Detalhes da Transação** (editar, alterar valor rápido, duplicar, transformar em receita/despesa, efetivar e excluir via `ConfirmModal`).
  - **Atalhos globais de teclado (desktop):** `F1` Receita · `F2` Despesa · `F3` Transferência.
- **Cartões de Crédito & Faturas (`/cartoes`)**
  - Limite total, valor comprometido (seguindo a **regra bancária real** — parcelamentos reservam o saldo inteiro restante; fixas projetadas não travam limite), limite disponível e ciclo de faturas (`Aberta` → `Fechada` → `Paga` + estorno).
  - Edição e arquivamento de cartões já cadastrados.
  - **Importação inteligente de CSV bancário** (compatível com **Bradesco** multi-cartões, `Valor(R$)`/`Valor(US$)`, arquivos sem quebra de linha, datas curtas `DD/MM`, detecção de parcelas/fixas, seletor explícito de mês/ano da fatura de destino e **deduplicação automática** com alerta visual).
  - Botão **Projetar próximas faturas** para lançar parcelas restantes e recorrências sem duplicar.
- **PWA + Atalhos Mobile**
  - Instalável na tela inicial do Android/iOS (`manifest.webmanifest` + Service Worker).
  - Atalhos rápidos (*long-press* no ícone do app ou widgets de atalho): **Nova Receita** (`/?quick=income`), **Nova Despesa** (`/?quick=expense`), **Transferência** (`/?quick=transfer`) e **Cartões** (`/cartoes`).
- **API HTTP/JSON para integrações (`/api/v1/resumo`)**
  - Endpoint somente-leitura protegido por `Authorization: Bearer <FINANCAS_API_TOKEN>` para consulta por assistentes (como o **Muse**) e automações.

---

## 🛠️ Stack

| Camada | Tecnologia |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide |
| Backend | Next.js Server Actions & Route Handlers |
| Banco & Auth | Supabase (PostgreSQL 17, Auth, Row Level Security) |
| Deploy | Vercel + Supabase Cloud |

---

## 🚀 Como rodar localmente

1. **Clone o repositório e instale as dependências:**
   ```bash
   git clone https://github.com/weberfern/FinancasPro.git
   cd FinancasPro
   npm install
   ```

2. **Configure as variáveis de ambiente:**
   Copie `.env.local.example` para `.env.local` e preencha suas chaves do Supabase:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-chave-publishable-ou-anon
   ```

3. **Aplique as migrations SQL no Supabase:**
   Execute em ordem no *SQL Editor* do Supabase:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_allow_invoice_credits.sql`

4. **Inicie o servidor:**
   ```bash
   npm run dev
   ```
   Acesse `http://localhost:3000/signup` para criar sua conta (a conta inicial e as 13 categorias padrão são criadas automaticamente via trigger).

---

## 🔌 API HTTP/JSON para o Muse (`/api/v1/*`)

Todos os endpoints exigem o header `Authorization: Bearer SEU_TOKEN`.

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/api/v1/resumo?month=12&year=2026` | Resumo mensal, saldos, cartões e últimas 30 transações |
| `GET` / `POST` | `/api/v1/contas` | Listar ou criar uma nova conta/carteira |
| `PATCH` / `DELETE` | `/api/v1/contas/:id` | Editar, ocultar do Dashboard ou arquivar uma conta |
| `GET` / `POST` | `/api/v1/transacoes` | Listar ou criar receita, despesa, transferência, fixa ou parcelada |
| `PATCH` / `DELETE` | `/api/v1/transacoes/:id` | Editar, efetivar/estornar ou excluir uma transação |
| `POST` | `/api/v1/faturas/:id/pagar` | Quitar uma fatura debitando na conta de pagamento |

Configure no servidor (`.env.local` ou variáveis da Vercel):

```env
FINANCAS_API_TOKEN=seu-token-secreto
FINANCAS_API_USER_ID=uuid-do-usuario-no-supabase-auth
SUPABASE_SERVICE_ROLE_KEY=sua-chave-service-role
```

Exemplo de chamada:

```bash
curl -H "Authorization: Bearer SEU_TOKEN" \
  "https://seu-app.vercel.app/api/v1/resumo?month=12&year=2026"
```

---

## 📄 Licença

Projeto pessoal desenvolvido por [Weber Fernandes](https://github.com/weberfern).
