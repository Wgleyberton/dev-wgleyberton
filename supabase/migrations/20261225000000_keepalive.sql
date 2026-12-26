-- Keep-alive: o Supabase (plano gratuito) pausa projetos sem atividade real no banco.
-- Uma leitura anônima em tabela com RLS (que retorna []) não foi suficiente para evitar a pausa,
-- então o workflow passa a chamar esta função, que faz uma escrita de verdade (insert + limpeza).
create table public.keepalive (
  id bigint generated always as identity primary key,
  pinged_at timestamptz not null default now()
);

alter table public.keepalive enable row level security;
-- Sem policies: nenhum acesso direto via API; só pela função abaixo.
revoke all on public.keepalive from anon, authenticated;

create or replace function public.keepalive_ping()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  ts timestamptz;
begin
  insert into public.keepalive default values returning pinged_at into ts;
  delete from public.keepalive where pinged_at < now() - interval '30 days';
  return ts;
end;
$$;

revoke all on function public.keepalive_ping() from public;
grant execute on function public.keepalive_ping() to anon;
