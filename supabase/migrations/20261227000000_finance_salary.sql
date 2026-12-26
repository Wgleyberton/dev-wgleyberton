-- Salário de referência (valor fixo, não pertence a um mês).
-- A reserva de emergência ideal passa a ser 6x esse salário, em vez de variar com as despesas de cada mês.
alter table public.finance_settings
  add column monthly_salary numeric(12, 2) check (monthly_salary >= 0);
