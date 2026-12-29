-- Central Concurseira: assinatura. NÃO RODE ANTES DE DECIDIR COBRAR (lista em PUBLICAR.md, seção "Assinatura").
-- Rode depois de banco.sql. Pode rodar de novo sem perder dados.
-- Sem a linha em plano_config, meu_plano() responde "livre" e nada muda para ninguém.

-- 1. O que já existia em banco.sql ganha origem e início
alter table public.assinaturas add column if not exists inicio timestamptz not null default now();

-- 2. Quando a cobrança começa e quantos dias completos cada conta nova ganha
create table if not exists public.plano_config (
  id     boolean primary key default true check (id),
  inicio date not null,
  teste  integer not null default 30 check (teste between 0 and 365)
);

-- 3. Cupons (testadores, prêmios, parcerias). dias nulo = para sempre
create table if not exists public.cupons (
  codigo   text primary key check (codigo = upper(codigo) and char_length(codigo) between 4 and 24),
  dias     integer check (dias between 1 and 3650),
  usos     integer not null default 1 check (usos >= 0),
  validade date,
  nota     text
);
create table if not exists public.cupons_usados (
  codigo  text not null references public.cupons (codigo) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  em      timestamptz not null default now(),
  primary key (codigo, user_id)
);
create table if not exists public.cupons_tentativas (
  user_id uuid not null references auth.users (id) on delete cascade,
  dia     date not null default current_date,
  n       integer not null default 0,
  primary key (user_id, dia)
);

-- 4. Pagamentos: um registro por aviso da loja, para nunca somar o mesmo pagamento duas vezes.
-- Guarda valor, data e o número do pagamento. Cartão e chave Pix ficam só com a empresa de pagamento.
create table if not exists public.pagamentos (
  loja      text not null check (loja in ('web','play')),
  numero    text not null check (char_length(numero) between 1 and 200),
  user_id   uuid references auth.users (id) on delete set null,
  tipo      text not null check (tipo in ('ano','tri','mes')),
  dias      integer not null check (dias between 1 and 3650),
  valor     numeric(10,2) not null check (valor >= 0),
  situacao  text not null default 'pago' check (situacao in ('pago','devolvido')),
  pago_em   timestamptz not null default now(),
  devolvido_em timestamptz,
  primary key (loja, numero)
);
-- quem já tinha rodado a versão sem o mensal
alter table public.pagamentos drop constraint if exists pagamentos_tipo_check;
alter table public.pagamentos add constraint pagamentos_tipo_check check (tipo in ('ano','tri','mes'));
create index if not exists pagamentos_user on public.pagamentos (user_id, pago_em desc);

-- Segurança: ninguém lê nem grava estas tabelas pelo app. Tudo passa pelas funções abaixo.
alter table public.plano_config      enable row level security;
alter table public.cupons            enable row level security;
alter table public.cupons_usados     enable row level security;
alter table public.cupons_tentativas enable row level security;
alter table public.pagamentos        enable row level security;
revoke all on public.plano_config, public.cupons, public.cupons_usados, public.cupons_tentativas, public.pagamentos from anon, authenticated;

-- Soma dias ao plano de uma pessoa. Quem tem plano para sempre continua com ele, e os dias que faltam nunca se perdem.
create or replace function public.somar_dias (p_user uuid, p_dias integer, p_loja text, p_ref text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare r timestamptz;
begin
  insert into public.assinaturas as a (user_id, plano, ate, loja, referencia, inicio, atualizado)
  values (p_user, 'completo', case when p_dias is null then null else now() + make_interval(days => p_dias) end, p_loja, p_ref, now(), now())
  on conflict (user_id) do update set
    ate = case
            when p_dias is null then null
            when a.plano = 'completo' and a.ate is null then null
            else greatest(case when a.plano = 'completo' then a.ate end, now()) + make_interval(days => p_dias)
          end,
    plano = 'completo', loja = excluded.loja, referencia = excluded.referencia, atualizado = now()
  returning a.ate into r;
  return r;
end $$;
revoke all on function public.somar_dias (uuid, integer, text, text) from public, anon, authenticated;

-- O plano de quem pergunta. teste = último dia do mês completo.
create or replace function public.meu_plano ()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); a public.assinaturas; c public.plano_config; cr timestamptz;
begin
  if u is null then return null; end if;
  select * into a from public.assinaturas s where s.user_id = u;
  select * into c from public.plano_config limit 1;
  select x.created_at into cr from auth.users x where x.id = u;
  return jsonb_build_object(
    'plano', case when a.plano = 'completo' and (a.ate is null or a.ate > now()) then 'completo' when c.inicio is null then 'livre' else 'gratis' end,
    'ate', case when a.plano = 'completo' and a.ate > now() then a.ate end,
    'loja', a.loja,
    'tipo', (select g.tipo from public.pagamentos g where g.user_id = u and g.situacao = 'pago' order by g.pago_em desc limit 1),
    'teste', case when c.inicio is not null then greatest((cr at time zone 'America/Sao_Paulo')::date, c.inicio) + c.teste end);
end $$;
revoke all on function public.meu_plano () from public, anon;
grant execute on function public.meu_plano () to authenticated;

-- Cupom: até 10 tentativas por dia em cada conta
create or replace function public.usar_cupom (p_codigo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); c public.cupons; k integer; d timestamptz;
begin
  if u is null then raise exception 'sem sessao' using errcode = '42501'; end if;
  insert into public.cupons_tentativas as t (user_id, dia, n) values (u, current_date, 1)
  on conflict (user_id, dia) do update set n = t.n + 1 returning t.n into k;
  if k > 10 then return jsonb_build_object('ok', false, 'espera', true); end if;
  select * into c from public.cupons x where x.codigo = upper(trim(coalesce(p_codigo, ''))) for update;
  if not found then return jsonb_build_object('ok', false); end if;
  if exists (select 1 from public.cupons_usados y where y.codigo = c.codigo and y.user_id = u) then return jsonb_build_object('ok', false, 'ja', true); end if;
  if c.usos < 1 or (c.validade is not null and c.validade < current_date) then return jsonb_build_object('ok', false); end if;
  insert into public.cupons_usados (codigo, user_id) values (c.codigo, u);
  update public.cupons set usos = usos - 1 where codigo = c.codigo;
  d := public.somar_dias(u, c.dias, 'cupom', c.codigo);
  return jsonb_build_object('ok', true, 'ate', d);
end $$;
revoke all on function public.usar_cupom (text) from public, anon;
grant execute on function public.usar_cupom (text) to authenticated;

-- Só o servidor de pagamento chama as três funções abaixo (chave secreta).
create or replace function public.registrar_pagamento (p_loja text, p_numero text, p_user uuid, p_tipo text, p_dias integer, p_valor numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare d timestamptz;
begin
  insert into public.pagamentos (loja, numero, user_id, tipo, dias, valor) values (p_loja, p_numero, p_user, p_tipo, p_dias, p_valor)
  on conflict (loja, numero) do nothing;
  if not found then return jsonb_build_object('ok', true, 'repetido', true); end if;
  d := public.somar_dias(p_user, p_dias, p_loja, p_numero);
  return jsonb_build_object('ok', true, 'ate', d);
end $$;

-- Devolução ou estorno: tira do plano só os dias daquele pagamento
create or replace function public.registrar_devolucao (p_loja text, p_numero text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.pagamentos;
begin
  update public.pagamentos x set situacao = 'devolvido', devolvido_em = now()
   where x.loja = p_loja and x.numero = p_numero and x.situacao = 'pago' returning * into p;
  if not found then return jsonb_build_object('ok', true, 'repetido', true); end if;
  update public.assinaturas a
     set ate = a.ate - make_interval(days => p.dias),
         plano = case when a.ate - make_interval(days => p.dias) > now() then 'completo' else 'gratis' end, atualizado = now()
   where a.user_id = p.user_id and a.ate is not null;
  return jsonb_build_object('ok', true);
end $$;

-- Último pagamento do site feito há até 7 dias, para a pessoa desistir sozinha (art. 49 do CDC)
create or replace function public.pagamento_devolvivel (p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select x.numero from public.pagamentos x
   where x.user_id = p_user and x.loja = 'web' and x.situacao = 'pago' and x.pago_em > now() - interval '7 days'
   order by x.pago_em desc limit 1
$$;
revoke all on function public.registrar_pagamento (text, text, uuid, text, integer, numeric) from public, anon, authenticated;
revoke all on function public.registrar_devolucao (text, text) from public, anon, authenticated;
revoke all on function public.pagamento_devolvivel (uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.registrar_pagamento (text, text, uuid, text, integer, numeric) to service_role;
    grant execute on function public.registrar_devolucao (text, text) to service_role;
    grant execute on function public.pagamento_devolvivel (uuid) to service_role;
  end if;
end $$;

-- 5. O contador anônimo passa a aceitar "plano" (viu a oferta) e "assina" (tocou em pagar)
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

-- PARA LIGAR (só no dia): troque a data e tire os dois traços.
-- insert into public.plano_config (inicio, teste) values ('2027-03-01', 30) on conflict (id) do update set inicio = excluded.inicio, teste = excluded.teste;

-- CUPONS DE QUEM CHEGOU PRIMEIRO (exemplos; troque os códigos antes de usar)
-- insert into public.cupons (codigo, dias, usos, nota) values ('TESTADOR-TROQUE', null, 30, 'Testadores: completo para sempre');
-- insert into public.cupons (codigo, dias, usos, nota) values ('PREMIO-TROQUE', 365, 1, 'Prêmio de um ano');
