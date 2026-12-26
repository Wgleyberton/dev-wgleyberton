-- Investimentos passam a ser uma entidade separada, sem mês: uma única lista com o saldo atual
-- de cada aplicação. Receitas e despesas continuam mês a mês.

-- Mantém só os investimentos do mês mais recente de cada usuário (o saldo mais atual);
-- as cópias de meses anteriores são removidas.
delete from public.finance_entries e
using (
  select user_id, max(month) as last_month
  from public.finance_entries
  where kind = 'investment'
  group by user_id
) latest
where e.kind = 'investment'
  and e.user_id = latest.user_id
  and e.month < latest.last_month;

alter table public.finance_entries alter column month drop default;
alter table public.finance_entries alter column month drop not null;

update public.finance_entries set month = null where kind = 'investment';

-- Receitas e despesas sempre têm mês; investimentos nunca têm
alter table public.finance_entries
  add constraint finance_entries_month_matches_kind check (
    (kind = 'investment' and month is null)
    or (kind <> 'investment' and month is not null)
  );

-- Os totais mensais deixam de incluir investimentos
drop view public.finance_monthly_totals;
create view public.finance_monthly_totals
with (security_invoker = true)
as
select
  user_id,
  month,
  coalesce(sum(amount) filter (where kind = 'income'), 0) as total_income,
  coalesce(sum(amount) filter (where expense_group = 'essential'), 0) as total_essential,
  coalesce(sum(amount) filter (where expense_group = 'non_essential'), 0) as total_non_essential
from public.finance_entries
where kind <> 'investment'
group by user_id, month;

revoke all on public.finance_monthly_totals from anon;
grant select on public.finance_monthly_totals to authenticated;
