-- Lançamentos separados mês a mês.
-- month guarda sempre o primeiro dia do mês de referência (ex.: 2026-12-01).
-- Os lançamentos que já existiam passam a pertencer ao mês em que a migration roda.
alter table public.finance_entries
  add column month date not null default date_trunc('month', now())::date;

alter table public.finance_entries
  add constraint finance_entries_month_first_day check (extract(day from month) = 1);

drop index if exists public.finance_entries_user_kind_idx;
create index finance_entries_user_month_idx on public.finance_entries (user_id, month, kind, position);

-- Totais por mês para o histórico (respeita a RLS de quem consulta).
create view public.finance_monthly_totals
with (security_invoker = true)
as
select
  user_id,
  month,
  coalesce(sum(amount) filter (where kind = 'income'), 0) as total_income,
  coalesce(sum(amount) filter (where expense_group = 'essential'), 0) as total_essential,
  coalesce(sum(amount) filter (where expense_group = 'non_essential'), 0) as total_non_essential,
  coalesce(sum(amount) filter (where kind = 'investment'), 0) as total_investments
from public.finance_entries
group by user_id, month;

revoke all on public.finance_monthly_totals from anon;
grant select on public.finance_monthly_totals to authenticated;
