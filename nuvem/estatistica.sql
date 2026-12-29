-- Central Concurseira: estatística dos estudos, sem identificação.
-- O aparelho manda só totais já fechados (dia ou semana). O servidor soma no total e não guarda o envio, a conta, o e-mail, o IP nem o aparelho.
-- Por dia: só o total geral. Por semana: total, matéria, carreira e faixa de horas, cada um em uma linha separada, sem ligação entre si.
-- Recortes com menos de 10 pessoas não aparecem para ninguém. Pode rodar de novo sem perder dados.
begin;
create table if not exists public.estudos_dia (
  dia date primary key,
  gente integer not null default 0,   -- quantos resumos entraram na soma
  crono bigint not null default 0,    -- minutos do cronômetro
  mao bigint not null default 0,      -- minutos anotados à mão
  q bigint not null default 0, ac bigint not null default 0, blocos bigint not null default 0, cartoes bigint not null default 0, artigos bigint not null default 0);
create table if not exists public.estudos_semana (
  semana date not null,               -- segunda-feira
  corte text not null check (corte ~ '^(t|m-[a-z]{2,6}|c-[a-z]{2,6}|h-[1-5])$'),
  gente integer not null default 0, minutos bigint not null default 0, q bigint not null default 0, ac bigint not null default 0,
  primary key (semana, corte));
alter table public.estudos_dia enable row level security;
alter table public.estudos_semana enable row level security;
revoke all on public.estudos_dia, public.estudos_semana from anon, authenticated;

-- número entre 0 e o limite; qualquer outra coisa vira 0
create or replace function public.es_n (v jsonb, lim integer) returns integer language sql immutable set search_path = '' as
$$ select case when jsonb_typeof(v) = 'number' then least(greatest(v::numeric, 0), lim)::integer else 0 end $$;
revoke all on function public.es_n (jsonb, integer) from public, anon, authenticated;

-- p = {"d": [[dia, crono, mao, questões, acertos, blocos, cartões, artigos], ...], "s": [{"s": segunda, "c": carreira, "m": {matéria: [minutos, questões, acertos]}}, ...]}
create or replace function public.somar_estudos (p jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare h date := (now() at time zone 'America/Sao_Paulo')::date; x jsonb; k text; v jsonb; d date; n integer := 0; mi integer; ma integer; qq integer; aa integer; tm integer; tq integer; ta integer; i integer;
begin
  if p is null or jsonb_typeof(p) <> 'object' or pg_column_size(p) > 12000 then return 0; end if;
  if jsonb_typeof(p->'d') = 'array' then
    i := 0;
    for x in select * from jsonb_array_elements(p->'d') loop
      i := i + 1; exit when i > 15;
      continue when jsonb_typeof(x) <> 'array' or coalesce(x->>0, '') !~ '^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$';
      begin d := (x->>0)::date; exception when others then continue; end;
      continue when d < h - 17 or d > h - 1;
      mi := public.es_n(x->1, 1080); ma := public.es_n(x->2, 1080); qq := public.es_n(x->3, 1000); aa := least(public.es_n(x->4, 1000), qq);
      continue when mi + ma + qq + public.es_n(x->6, 3000) + public.es_n(x->7, 2000) = 0;
      insert into public.estudos_dia as t (dia, gente, crono, mao, q, ac, blocos, cartoes, artigos)
        values (d, 1, mi, least(ma, 1200 - least(mi, 1200)), qq, aa, public.es_n(x->5, 60), public.es_n(x->6, 3000), public.es_n(x->7, 2000))
      on conflict (dia) do update set gente = t.gente + 1, crono = t.crono + excluded.crono, mao = t.mao + excluded.mao, q = t.q + excluded.q, ac = t.ac + excluded.ac,
        blocos = t.blocos + excluded.blocos, cartoes = t.cartoes + excluded.cartoes, artigos = t.artigos + excluded.artigos;
      n := n + 1;
    end loop;
  end if;
  if jsonb_typeof(p->'s') = 'array' then
    i := 0;
    for x in select * from jsonb_array_elements(p->'s') loop
      i := i + 1; exit when i > 3;
      continue when jsonb_typeof(x) <> 'object' or coalesce(x->>'s', '') !~ '^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' or jsonb_typeof(x->'m') is distinct from 'object';
      begin d := (x->>'s')::date; exception when others then continue; end;
      continue when extract(isodow from d) <> 1 or d < h - 28 or d + 6 > h - 1;
      tm := 0; tq := 0; ta := 0; ma := 0;
      -- a ordem das chaves é fixa (alfabética), para dois envios simultâneos não se travarem
      for k, v in select e.key, e.value from jsonb_each(x->'m') e where e.key ~ '^[a-z]{2,6}$' and jsonb_typeof(e.value) = 'array' order by e.key limit 40 loop
        mi := least(public.es_n(v->0, 6000), 7200 - tm); qq := least(public.es_n(v->1, 5000), 7000 - tq); aa := least(public.es_n(v->2, 5000), qq);
        continue when mi + qq = 0;
        insert into public.estudos_semana as t (semana, corte, gente, minutos, q, ac) values (d, 'm-' || k, 1, mi, qq, aa)
          on conflict (semana, corte) do update set gente = t.gente + 1, minutos = t.minutos + excluded.minutos, q = t.q + excluded.q, ac = t.ac + excluded.ac;
        tm := tm + mi; tq := tq + qq; ta := ta + aa;
      end loop;
      continue when tm + tq = 0;
      for k in select unnest(array['t', 'h-' || case when tm < 300 then 1 when tm < 600 then 2 when tm < 1200 then 3 when tm < 1800 then 4 else 5 end] || case when coalesce(x->>'c', '') ~ '^[a-z]{2,6}$' then array['c-' || (x->>'c')] else '{}'::text[] end) as z order by z loop
        insert into public.estudos_semana as t (semana, corte, gente, minutos, q, ac) values (d, k, 1, tm, tq, ta)
          on conflict (semana, corte) do update set gente = t.gente + 1, minutos = t.minutos + excluded.minutos, q = t.q + excluded.q, ac = t.ac + excluded.ac;
      end loop;
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;
revoke all on function public.somar_estudos (jsonb) from public;
grant execute on function public.somar_estudos (jsonb) to anon, authenticated;

-- Leitura, só para o responsável. Dias e recortes com menos de 10 pessoas não saem daqui: entram só no total e na conta de quantos faltam.
create or replace function public.estudos_somados ()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare h date := (now() at time zone 'America/Sao_Paulo')::date; a date; b date; k constant integer := 10;
begin
  if not exists (select 1 from public.donos d where d.user_id = auth.uid()) then return null; end if;
  -- as quatro últimas semanas já fechadas
  b := h - (extract(isodow from h)::integer - 1) - 7; if h - b < 9 then b := b - 7; end if; a := b - 21;
  return jsonb_build_object('hoje', h, 'min', k, 'ini', (select min(t.dia) from public.estudos_dia t), 'de', a, 'ate', b + 6,
    'total', (select jsonb_build_object('dias', count(*), 'crono', coalesce(sum(t.crono), 0), 'mao', coalesce(sum(t.mao), 0), 'q', coalesce(sum(t.q), 0), 'ac', coalesce(sum(t.ac), 0), 'blocos', coalesce(sum(t.blocos), 0), 'cartoes', coalesce(sum(t.cartoes), 0), 'artigos', coalesce(sum(t.artigos), 0), 'gente', coalesce(sum(t.gente), 0), 'pico', coalesce(max(t.gente), 0)) from public.estudos_dia t),
    'dias', coalesce((select jsonb_agg(jsonb_build_array(t.dia, t.gente, t.crono + t.mao, t.q, t.ac) order by t.dia) from public.estudos_dia t where t.dia > h - 30 and t.gente >= k), '[]'::jsonb),
    'cortes', coalesce((select jsonb_agg(jsonb_build_array(z.corte, z.g, z.m, z.q, z.ac, z.s) order by z.m desc) from (select t.corte, max(t.gente) as g, sum(t.minutos) as m, sum(t.q) as q, sum(t.ac) as ac, sum(t.gente) as s from public.estudos_semana t where t.semana between a and b and t.gente >= k group by t.corte) z), '[]'::jsonb),
    'ocultos', (select count(distinct t.corte) from public.estudos_semana t where t.semana between a and b and t.gente < k and not exists (select 1 from public.estudos_semana y where y.corte = t.corte and y.semana between a and b and y.gente >= k)));
end $$;
revoke all on function public.estudos_somados () from public, anon;
grant execute on function public.estudos_somados () to authenticated;
commit;
select 'estatística dos estudos pronta' as resultado;
