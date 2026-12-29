-- Central Concurseira: contador anônimo de acessos.
-- Guarda só o total por dia. Não recebe nem grava e-mail, IP, aparelho, edital ou qualquer identificador.
-- Pode rodar de novo sem perder dados.

create table if not exists public.acessos (dia date not null, tipo text not null, n integer not null default 0, primary key (dia, tipo));
alter table public.acessos enable row level security;
revoke all on public.acessos from anon, authenticated;

-- Quem pode ver os números (a conta do responsável pelo app)
create table if not exists public.donos (user_id uuid primary key references auth.users (id) on delete cascade);
alter table public.donos enable row level security;
revoke all on public.donos from anon, authenticated;

-- Soma 1 em cada tipo recebido, no dia de São Paulo. Tipos fora da lista são ignorados.
create or replace function public.contar (t text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if t is null or cardinality(t) > 12 then return; end if;
  insert into public.acessos as a (dia, tipo, n)
  select (now() at time zone 'America/Sao_Paulo')::date, x.v, 1
    from (select distinct unnest(t) as v) x
   where x.v in ('site', 'pag', 'app', 'novo', 'prova', 'demo', 'conta', 'pronto', 'oab', 'estudou', 'volta', 'bl1', 'vd1', 'vd2', 'plano', 'assina', 'pdf')
      -- canal da primeira visita (v-) e de quem montou o plano (c-): só o nome do canal, nunca o endereço de origem
      or x.v ~ '^[vc]-(ig|gg|wa|am|tt|yt|fb|ia|rd|pr|ct|ou|di)$'
  on conflict (dia, tipo) do update set n = a.n + 1;
end $$;
revoke all on function public.contar (text[]) from public;
grant execute on function public.contar (text[]) to anon, authenticated;

-- Números para o dono. Para qualquer outra conta, devolve vazio.
create or replace function public.numeros ()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.donos d where d.user_id = auth.uid()) then return null; end if;
  return jsonb_build_object(
    'hoje', (now() at time zone 'America/Sao_Paulo')::date,
    'linhas', coalesce((select jsonb_agg(jsonb_build_array(a.dia, a.tipo, a.n) order by a.dia) from public.acessos a), '[]'::jsonb),
    'contas', (select count(*) from auth.users),
    'contasdia', coalesce((select jsonb_object_agg(x.d, x.n) from (select (u.created_at at time zone 'America/Sao_Paulo')::date as d, count(*) as n from auth.users u group by 1) x), '{}'::jsonb),
    'confirmadas', (select count(*) from auth.users u where u.email_confirmed_at is not null),
    'sincronizam', (select count(*) from public.estados e where e.atualizado > now() - interval '7 days'),
    -- contas com 28 dias ou mais: quantas ainda gravaram algo depois do 21º dia
    'semana4', (select jsonb_build_array(count(*), count(*) filter (where e.atualizado > u.created_at + interval '21 days'))
                  from auth.users u left join public.estados e on e.user_id = u.id where u.created_at < now() - interval '28 days'));
end $$;
revoke all on function public.numeros () from public, anon;
grant execute on function public.numeros () to authenticated;

-- Dono: a primeira conta criada (rodar uma vez, na instalação)
insert into public.donos (user_id) select u.id from auth.users u order by u.created_at limit 1 on conflict do nothing;
