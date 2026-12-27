-- Central Concurseira: ajuda do suporte (conversa dentro do app e ajuste das configurações pelo e-mail da conta).
-- Rode depois de banco.sql e contador.sql. Pode rodar de novo sem perder dados.
-- O responsável vê e muda só as configurações do plano (prova, data, horas e horários). A cópia dos estudos (estados.dados) nunca é lida aqui.

-- 1. Resumo das configurações, enviado pelo app da própria pessoa
alter table public.estados add column if not exists resumo jsonb;

-- 2. Um registro por consulta (no máximo uma por dia) e um por ajuste. Some junto com a conta.
create table if not exists public.ajustes (
  id      bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  por     uuid references auth.users (id) on delete set null,
  em      timestamptz not null default now(),
  muda    jsonb not null default '{}'::jsonb check (octet_length(muda::text) <= 4000),
  estado  text not null default 'espera' check (estado in ('consulta','espera','aplicado','desfeito','cancelado')),
  visto   timestamptz
);
create index if not exists ajustes_user on public.ajustes (user_id, id desc);

-- 3. Conversas de ajuda. Quem tem conta conversa no app (user_id). Quem não tem deixa o e-mail e recebe a resposta por lá.
create table if not exists public.mensagens (
  id      bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  email   text check (char_length(email) <= 200),
  de      text not null check (de in ('pessoa','suporte')),
  tx      text not null check (char_length(tx) between 1 and 2000),
  ctx     jsonb check (octet_length(ctx::text) <= 600),
  em      timestamptz not null default now(),
  lida    timestamptz,
  check ((user_id is null) <> (email is null))
);
create index if not exists mensagens_user on public.mensagens (user_id, id desc);
create index if not exists mensagens_email on public.mensagens (email, id desc) where email is not null;

-- Segurança: ninguém lê nem grava estas tabelas direto. Tudo passa pelas funções abaixo.
alter table public.ajustes   enable row level security;
alter table public.mensagens enable row level security;
revoke all on public.ajustes, public.mensagens from anon, authenticated;

create or replace function public.eh_dono () returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.donos d where d.user_id = auth.uid()) $$;

-- ===== A pessoa =====
-- Manda o resumo das próprias configurações, avisa o que fez com um ajuste e recebe o que estiver esperando.
-- aj: ajuste esperando. msg: respostas do suporte não lidas. sup: só para o responsável, mensagens a responder.
create or replace function public.meu_ajuste (p_resumo jsonb default null, p_id bigint default null, p_estado text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'sem sessao' using errcode = '42501'; end if;
  if p_resumo is not null and jsonb_typeof(p_resumo) = 'object' and octet_length(p_resumo::text) <= 4000 then
    update public.estados e set resumo = p_resumo where e.user_id = u;
  end if;
  if p_id is not null and p_estado in ('aplicado','desfeito') then
    update public.ajustes a set estado = p_estado, visto = now()
     where a.id = p_id and a.user_id = u and a.estado in ('espera','aplicado');
  end if;
  return jsonb_build_object(
    'aj', (select jsonb_build_object('id', a.id, 'muda', a.muda, 'em', a.em) from public.ajustes a where a.user_id = u and a.estado = 'espera' order by a.id desc limit 1),
    'msg', (select count(*) from public.mensagens m where m.user_id = u and m.de = 'suporte' and m.lida is null),
    'sup', case when public.eh_dono() then (select count(*) from public.mensagens m where m.de = 'pessoa' and m.lida is null) end);
end $$;

-- Escreve (se vier texto) e devolve a conversa. Até 30 mensagens por dia em cada conta.
create or replace function public.minha_conversa (p_tx text default null, p_ctx jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); t text := left(trim(coalesce(p_tx, '')), 2000);
begin
  if u is null then raise exception 'sem sessao' using errcode = '42501'; end if;
  if t <> '' then
    if (select count(*) from public.mensagens m where m.user_id = u and m.de = 'pessoa' and m.em > now() - interval '1 day') >= 30 then raise exception 'muitas mensagens'; end if;
    insert into public.mensagens (user_id, de, tx, ctx) values (u, 'pessoa', t, case when octet_length(p_ctx::text) <= 600 then p_ctx end);
  end if;
  update public.mensagens m set lida = now() where m.user_id = u and m.de = 'suporte' and m.lida is null;
  return coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'de', z.de, 'tx', z.tx, 'em', z.em) order by z.id)
    from (select * from public.mensagens m where m.user_id = u order by m.id desc limit 80) z), '[]'::jsonb);
end $$;

-- Sem conta: deixa o e-mail e a mensagem. Até 5 por dia em cada e-mail e 200 no total. Some depois de 180 dias.
create or replace function public.pedir_ajuda (p_email text, p_tx text, p_ctx jsonb default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare e text := lower(trim(coalesce(p_email, ''))); t text := left(trim(coalesce(p_tx, '')), 2000);
begin
  if e !~ '^[^\s@<>"]{1,80}@[^\s@<>"]{1,80}\.[a-z]{2,20}$' or t = '' then raise exception 'confira o e-mail e a mensagem'; end if;
  delete from public.mensagens m where m.user_id is null and m.em < now() - interval '180 days';
  if (select count(*) from public.mensagens m where m.email = e and m.em > now() - interval '1 day') >= 5
     or (select count(*) from public.mensagens m where m.user_id is null and m.em > now() - interval '1 day') >= 200 then raise exception 'muitas mensagens'; end if;
  insert into public.mensagens (email, de, tx, ctx) values (e, 'pessoa', t, case when octet_length(p_ctx::text) <= 600 then p_ctx end);
  return true;
end $$;

-- ===== O responsável. Para qualquer outra conta, devolve vazio. =====
-- Lista de conversas, com as que esperam resposta primeiro
create or replace function public.ajuda_lista ()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_dono() then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('email', z.e, 'conta', z.conta, 'novas', z.novas, 'em', z.em, 'de', z.de, 'tx', left(z.tx, 140)) order by (z.novas > 0) desc, z.em desc)
    from (select distinct on (k.e) k.e, k.conta, k.em, k.de, k.tx, count(*) filter (where k.de = 'pessoa' and k.lida is null) over (partition by k.e) as novas
            from (select m.id, coalesce(m.email, lower(u.email)) as e, m.user_id is not null as conta, m.em, m.de, m.tx, m.lida from public.mensagens m left join auth.users u on u.id = m.user_id) k
           order by k.e, k.id desc) z
   limit 100), '[]'::jsonb);
end $$;

-- Procura uma conta pelo e-mail: situação, configurações, ajustes e conversa. Marca as mensagens como lidas.
create or replace function public.ajuda_ver (p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare eu uuid := auth.uid(); v text := lower(trim(coalesce(p_email, ''))); u record; e record; c jsonb;
begin
  if not public.eh_dono() then return null; end if;
  select x.id, x.created_at, x.email_confirmed_at into u from auth.users x where lower(x.email) = v limit 1;
  update public.mensagens m set lida = now() where (m.email = v or m.user_id = u.id) and m.de = 'pessoa' and m.lida is null;
  c := coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'de', z.de, 'tx', z.tx, 'em', z.em, 'ctx', z.ctx, 'conta', z.user_id is not null) order by z.id)
         from (select * from public.mensagens m where m.email = v or m.user_id = u.id order by m.id desc limit 80) z), '[]'::jsonb);
  if u.id is null then return jsonb_build_object('tem', false, 'msgs', c); end if;
  if not exists (select 1 from public.ajustes a where a.user_id = u.id and a.estado = 'consulta'
                    and (a.em at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date) then
    insert into public.ajustes (user_id, por, estado) values (u.id, eu, 'consulta');
  end if;
  select s.resumo, s.atualizado, s.aparelho into e from public.estados s where s.user_id = u.id;
  return jsonb_build_object('tem', true, 'conf', u.email_confirmed_at is not null, 'criada', u.created_at, 'msgs', c,
    'copia', e.atualizado is not null, 'sinc', e.atualizado, 'aparelho', split_part(coalesce(e.aparelho, ''), ' ·', 1), 'resumo', e.resumo,
    'espera', (select jsonb_build_object('id', a.id, 'muda', a.muda, 'em', a.em) from public.ajustes a where a.user_id = u.id and a.estado = 'espera' order by a.id desc limit 1),
    'ult', coalesce((select jsonb_agg(jsonb_build_object('em', z.em, 'muda', z.muda, 'estado', z.estado) order by z.id desc)
             from (select * from public.ajustes a where a.user_id = u.id and a.estado not in ('consulta','espera') order by a.id desc limit 5) z), '[]'::jsonb));
end $$;

-- Responde na conversa de quem tem conta
create or replace function public.ajuda_responder (p_email text, p_tx text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid; t text := left(trim(coalesce(p_tx, '')), 2000);
begin
  if not public.eh_dono() then return null; end if;
  select x.id into v from auth.users x where lower(x.email) = lower(trim(coalesce(p_email, ''))) limit 1;
  if v is null or t = '' then raise exception 'conta nao encontrada ou texto vazio'; end if;
  insert into public.mensagens (user_id, de, tx) values (v, 'suporte', t);
  return public.ajuda_ver(p_email);
end $$;

-- Manda um ajuste (ou cancela o que está esperando, com p_muda vazio). O app da pessoa confere cada valor antes de usar.
create or replace function public.ajuda_mudar (p_email text, p_muda jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not public.eh_dono() then return null; end if;
  select x.id into v from auth.users x where lower(x.email) = lower(trim(coalesce(p_email, ''))) and x.email_confirmed_at is not null limit 1;
  if v is null then raise exception 'conta nao encontrada ou sem confirmar'; end if;
  if p_muda is not null and (jsonb_typeof(p_muda) <> 'object' or p_muda = '{}'::jsonb
     or (p_muda - array['prova','data','horas','trab','turno','modo','acorda','dorme']) <> '{}'::jsonb) then
    raise exception 'ajuste invalido';
  end if;
  update public.ajustes a set estado = 'cancelado', visto = now() where a.user_id = v and a.estado = 'espera';
  if p_muda is not null then insert into public.ajustes (user_id, por, muda) values (v, auth.uid(), p_muda); end if;
  return public.ajuda_ver(p_email);
end $$;

revoke all on function public.eh_dono (), public.meu_ajuste (jsonb, bigint, text), public.minha_conversa (text, jsonb), public.pedir_ajuda (text, text, jsonb),
  public.ajuda_lista (), public.ajuda_ver (text), public.ajuda_responder (text, text), public.ajuda_mudar (text, jsonb) from public, anon, authenticated;
grant execute on function public.meu_ajuste (jsonb, bigint, text), public.minha_conversa (text, jsonb),
  public.ajuda_lista (), public.ajuda_ver (text), public.ajuda_responder (text, text), public.ajuda_mudar (text, jsonb) to authenticated;
grant execute on function public.pedir_ajuda (text, text, jsonb) to anon, authenticated;
