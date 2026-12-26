-- Permite lançamentos de estorno/crédito (type = 'income') vinculados a faturas de cartão
alter table public.transactions
  drop constraint if exists chk_transaction_origin;

alter table public.transactions
  add constraint chk_transaction_origin check (
    (account_id is not null and invoice_id is null)
    or (invoice_id is not null and account_id is null and type in ('expense', 'income'))
  );
