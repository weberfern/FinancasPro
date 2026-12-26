-- ============================================================================
-- FinancasPro — Schema Inicial do MVP (PostgreSQL / Supabase)
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. USERS (espelho de auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text unique not null,
  currency text not null default 'BRL',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. ACCOUNTS (contas e carteiras)
-- ----------------------------------------------------------------------------
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('checking', 'savings', 'investment', 'wallet', 'purpose')),
  initial_balance numeric(14, 2) not null default 0.00,
  color text not null default '#0f766e',
  icon text not null default 'wallet',
  include_in_total boolean not null default true,
  is_archived boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_accounts_user_archived
  on public.accounts (user_id, is_archived);

-- ----------------------------------------------------------------------------
-- 3. CATEGORIES (categorias e subcategorias)
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  parent_id uuid references public.categories(id) on delete set null,
  name text not null,
  type text not null check (type in ('income', 'expense')),
  color text not null default '#64748b',
  icon text not null default 'tag',
  is_archived boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_categories_user_type
  on public.categories (user_id, type, is_archived);

create index if not exists idx_categories_parent
  on public.categories (parent_id)
  where parent_id is not null;

-- ----------------------------------------------------------------------------
-- 4. CREDIT_CARDS (cartões de crédito)
-- ----------------------------------------------------------------------------
create table if not exists public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  payment_account_id uuid not null references public.accounts(id) on delete restrict,
  name text not null,
  brand text not null default 'mastercard',
  credit_limit numeric(14, 2) not null check (credit_limit >= 0),
  closing_day smallint not null check (closing_day between 1 and 31),
  due_day smallint not null check (due_day between 1 and 31),
  color text not null default '#4f46e5',
  is_archived boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_credit_cards_user_archived
  on public.credit_cards (user_id, is_archived);

create index if not exists idx_credit_cards_payment_account
  on public.credit_cards (payment_account_id);

-- ----------------------------------------------------------------------------
-- 5. INVOICES (faturas mensais por cartão)
-- ----------------------------------------------------------------------------
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  credit_card_id uuid not null references public.credit_cards(id) on delete cascade,
  reference_month smallint not null check (reference_month between 1 and 12),
  reference_year smallint not null check (reference_year between 2000 and 2100),
  closing_date date not null,
  due_date date not null,
  status text not null default 'open' check (status in ('open', 'closed', 'paid')),
  paid_at timestamptz,
  payment_transaction_id uuid,
  created_at timestamptz not null default now(),
  unique (credit_card_id, reference_month, reference_year)
);

create index if not exists idx_invoices_user_status_due
  on public.invoices (user_id, status, due_date);

create index if not exists idx_invoices_payment_transaction
  on public.invoices (payment_transaction_id)
  where payment_transaction_id is not null;

-- ----------------------------------------------------------------------------
-- 6. TRANSACTIONS (receitas, despesas, transferências e compras no cartão)
-- ----------------------------------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  type text not null check (type in ('income', 'expense', 'transfer')),
  description text not null,
  amount numeric(14, 2) not null check (amount > 0),
  date date not null,
  is_paid boolean not null default false,
  recurrence_type text not null default 'variable' check (recurrence_type in ('fixed', 'installment', 'variable')),
  installment_group_id uuid,
  installment_current smallint,
  installment_total smallint,
  category_id uuid references public.categories(id) on delete set null,
  account_id uuid references public.accounts(id) on delete restrict,
  destination_account_id uuid references public.accounts(id) on delete restrict,
  invoice_id uuid references public.invoices(id) on delete cascade,
  is_invoice_payment boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),

  constraint chk_transaction_origin check (
    (account_id is not null and invoice_id is null)
    or (invoice_id is not null and account_id is null and type = 'expense')
  ),
  constraint chk_transaction_transfer check (
    (type <> 'transfer' and destination_account_id is null)
    or (
      type = 'transfer'
      and account_id is not null
      and destination_account_id is not null
      and account_id <> destination_account_id
    )
  ),
  constraint chk_transaction_installment check (
    recurrence_type <> 'installment'
    or (
      installment_current is not null
      and installment_total is not null
      and installment_current >= 1
      and installment_current <= installment_total
    )
  )
);

alter table public.invoices
  drop constraint if exists fk_invoices_payment_transaction;

alter table public.invoices
  add constraint fk_invoices_payment_transaction
  foreign key (payment_transaction_id)
  references public.transactions(id)
  on delete set null;

create index if not exists idx_transactions_user_date
  on public.transactions (user_id, date desc);

create index if not exists idx_transactions_user_account_paid
  on public.transactions (user_id, account_id, is_paid);

create index if not exists idx_transactions_invoice
  on public.transactions (invoice_id)
  where invoice_id is not null;

create index if not exists idx_transactions_category
  on public.transactions (category_id)
  where category_id is not null;

create index if not exists idx_transactions_dest_account
  on public.transactions (destination_account_id)
  where destination_account_id is not null;

-- ----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS) — com TO authenticated e (select auth.uid())
-- ----------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.credit_cards enable row level security;
alter table public.invoices enable row level security;
alter table public.transactions enable row level security;

-- Users
drop policy if exists "Users select own profile" on public.users;
create policy "Users select own profile" on public.users
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users update own profile" on public.users;
create policy "Users update own profile" on public.users
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Accounts
drop policy if exists "Accounts CRUD own rows" on public.accounts;
create policy "Accounts CRUD own rows" on public.accounts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Categories
drop policy if exists "Categories CRUD own rows" on public.categories;
create policy "Categories CRUD own rows" on public.categories
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Credit Cards
drop policy if exists "Credit cards CRUD own rows" on public.credit_cards;
create policy "Credit cards CRUD own rows" on public.credit_cards
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Invoices
drop policy if exists "Invoices CRUD own rows" on public.invoices;
create policy "Invoices CRUD own rows" on public.invoices
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Transactions
drop policy if exists "Transactions CRUD own rows" on public.transactions;
create policy "Transactions CRUD own rows" on public.transactions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 8. TRIGGER: Novo usuário -> cria perfil, categorias padrão e conta inicial
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email
  )
  on conflict (id) do nothing;

  insert into public.accounts (user_id, name, type, initial_balance, color, icon, include_in_total)
  values (new.id, 'Conta Corrente', 'checking', 0.00, '#0f766e', 'landmark', true);

  insert into public.categories (user_id, name, type, color, icon) values
    (new.id, 'Alimentação', 'expense', '#f97316', 'utensils'),
    (new.id, 'Moradia', 'expense', '#6366f1', 'home'),
    (new.id, 'Transporte', 'expense', '#0ea5e9', 'car'),
    (new.id, 'Combustível', 'expense', '#eab308', 'fuel'),
    (new.id, 'Saúde', 'expense', '#ef4444', 'heart-pulse'),
    (new.id, 'Lazer', 'expense', '#ec4899', 'gamepad-2'),
    (new.id, 'Assinaturas', 'expense', '#8b5cf6', 'repeat'),
    (new.id, 'Educação', 'expense', '#14b8a6', 'graduation-cap'),
    (new.id, 'Outros', 'expense', '#64748b', 'tag'),
    (new.id, 'Salário', 'income', '#10b981', 'briefcase'),
    (new.id, 'Freelance', 'income', '#06b6d4', 'laptop'),
    (new.id, 'Rendimentos', 'income', '#22c55e', 'trending-up'),
    (new.id, 'Outras Receitas', 'income', '#64748b', 'plus-circle');

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
