-- Configurações financeiras por usuário (valores que não pertencem a um mês).
-- emergency_reserve_current: quanto o usuário já tem guardado na reserva de emergência (atualizado manualmente).
create table public.finance_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  emergency_reserve_current numeric(12, 2) not null default 0 check (emergency_reserve_current >= 0),
  emergency_reserve_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.finance_settings enable row level security;

create policy "finance_settings_select_own"
  on public.finance_settings for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "finance_settings_insert_own"
  on public.finance_settings for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "finance_settings_update_own"
  on public.finance_settings for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.finance_settings from anon;
grant select, insert, update on public.finance_settings to authenticated;

create trigger finance_settings_set_updated_at
  before update on public.finance_settings
  for each row execute function public.set_updated_at();

-- Totais por descrição somando todos os meses (ranking de despesas na visão consolidada).
create view public.finance_description_totals
with (security_invoker = true)
as
select
  user_id,
  kind,
  expense_group,
  description,
  sum(amount) as total,
  count(distinct month) as months
from public.finance_entries
group by user_id, kind, expense_group, description;

revoke all on public.finance_description_totals from anon;
grant select on public.finance_description_totals to authenticated;
