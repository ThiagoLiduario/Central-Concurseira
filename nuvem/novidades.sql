-- Central Concurseira: novidades que o responsável publica para todos (o sino). Precisa de ajuda.sql (função eh_dono).
-- Todo mundo lê; só o responsável escreve. Não guarda quem leu. Pode rodar de novo sem perder dados.
begin;
create table if not exists public.novidades (
  id bigint generated always as identity primary key,
  em timestamptz not null default now(),
  mudou timestamptz,
  tipo text not null check (tipo in ('app', 'edital', 'recado')),
  titulo text not null check (char_length(titulo) between 3 and 90),
  texto text not null default '' check (char_length(texto) <= 700),
  link text check (link is null or (char_length(link) <= 300 and link ~ '^(https://[^\s"<>]+|#[a-z0-9/-]+|\./\?prova=[a-z0-9-]+(&cargo=\d+)?)$')),
  botao text check (botao is null or char_length(botao) between 2 and 30),
  para text[] check (para is null or (cardinality(para) between 1 and 20 and array_to_string(para, ',') ~ '^[a-z]{2,6}(,[a-z]{2,6})*$')),
  ate date);
alter table public.novidades enable row level security;
revoke all on public.novidades from anon, authenticated;

-- Lista para o sino: as 30 últimas, de até 120 dias. O responsável recebe também as vencidas (f = true).
create or replace function public.novidades_lista ()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('i', x.id, 'd', x.em, 't', x.tipo, 'n', x.titulo, 'x', nullif(x.texto, ''), 'l', x.link, 'b', x.botao, 'p', x.para, 'a', x.ate, 'f', case when x.v then true end)) order by x.em desc), '[]'::jsonb)
  from (select n.*, coalesce(n.ate < (now() at time zone 'America/Sao_Paulo')::date, false) as v from public.novidades n
         where n.em > now() - interval '120 days' and (n.ate is null or n.ate >= (now() at time zone 'America/Sao_Paulo')::date or public.eh_dono())
         order by n.em desc limit 30) x $$;
revoke all on function public.novidades_lista () from public;
grant execute on function public.novidades_lista () to anon, authenticated;

create or replace function public.novidade_salvar (p jsonb, p_id bigint default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare r bigint; ti text := btrim(regexp_replace(coalesce(p->>'n', ''), '\s+', ' ', 'g')); tx text := btrim(coalesce(p->>'x', '')); li text := nullif(btrim(coalesce(p->>'l', '')), ''); bo text := nullif(btrim(coalesce(p->>'b', '')), ''); pa text[]; ta date;
begin
  if not public.eh_dono() then raise exception 'só o responsável publica novidades' using errcode = '42501'; end if;
  if jsonb_typeof(p->'p') = 'array' and jsonb_array_length(p->'p') > 0 then pa := array(select jsonb_array_elements_text(p->'p')); end if;
  ta := nullif(p->>'a', '')::date;
  if p_id is null then
    insert into public.novidades (tipo, titulo, texto, link, botao, para, ate) values (p->>'t', ti, tx, li, bo, pa, ta) returning id into r;
  else
    update public.novidades n set tipo = p->>'t', titulo = ti, texto = tx, link = li, botao = bo, para = pa, ate = ta, mudou = now() where n.id = p_id returning n.id into r;
  end if;
  return r;
end $$;
create or replace function public.novidade_apagar (p_id bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_dono() then raise exception 'só o responsável publica novidades' using errcode = '42501'; end if;
  delete from public.novidades n where n.id = p_id;
  return found;
end $$;
revoke all on function public.novidade_salvar (jsonb, bigint), public.novidade_apagar (bigint) from public, anon;
grant execute on function public.novidade_salvar (jsonb, bigint), public.novidade_apagar (bigint) to authenticated;
commit;
select 'novidades prontas' as resultado;
