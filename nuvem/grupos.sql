-- Central Concurseira: grupos de estudo. Rode depois de banco.sql e ajuda.sql. Pode rodar de novo sem perder dados.
-- Entra só quem tem conta e convite. O grupo vê o apelido e o resumo do estudo que o administrador ligou e a pessoa aceitou mostrar.
-- E-mail, rotina, anotações e a cópia dos estudos (estados.dados) nunca passam por aqui.
-- Dados: h horas líquidas, d dias, q questões, m meta cumprida, e avanço no edital, a percentual de acertos.

create table if not exists public.grupos (
  id     bigint generated always as identity primary key,
  codigo text not null unique,
  nome   text not null check (char_length(nome) between 2 and 40),
  adm    uuid references auth.users (id) on delete set null,
  lim    integer not null default 50 check (lim between 2 and 50),
  meta   integer check (meta between 60 and 300000),
  mostra text[] not null default '{h,d,q,m,e}' check (mostra <@ '{h,d,q,m,e,a}'::text[]),
  wa     text check (wa ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,40}$'),
  criado timestamptz not null default now()
);
create table if not exists public.grupo_gente (
  id       bigint generated always as identity primary key,
  grupo_id bigint not null references public.grupos (id) on delete cascade,
  user_id  uuid not null references auth.users (id) on delete cascade,
  apelido  text not null check (char_length(apelido) between 2 and 24),
  aceita   text[] not null default '{}' check (aceita <@ '{h,d,q,m,e,a}'::text[]),
  viu      text[] not null default '{}' check (viu <@ '{h,d,q,m,e,a}'::text[]),
  vivo     boolean not null default true,
  entrou   timestamptz not null default now(),
  unique (grupo_id, user_id)
);
create index if not exists grupo_gente_user on public.grupo_gente (user_id);
-- av: o avatar escolhido, um nome da lista de marca/avatar.js. Vale para todos os grupos da pessoa
alter table public.grupo_gente add column if not exists av text check (av ~ '^[a-z]{2,20}$');
-- quem o administrador tirou não volta pelo mesmo grupo
create table if not exists public.grupo_fora (
  grupo_id bigint not null references public.grupos (id) on delete cascade,
  user_id  uuid not null references auth.users (id) on delete cascade,
  primary key (grupo_id, user_id)
);
-- resumo de um dia, enviado pelo app de quem está em algum grupo. Fica 70 dias e some quando a pessoa sai do último grupo.
create table if not exists public.estudo_dia (
  user_id uuid not null references auth.users (id) on delete cascade,
  dia  date not null,
  min  integer not null default 0 check (min between 0 and 1440),
  man  integer not null default 0 check (man between 0 and 1440),
  q    integer not null default 0 check (q between 0 and 3000),
  ac   integer check (ac between 0 and 3000),
  arts integer not null default 0 check (arts between 0 and 5000),
  rev  integer check (rev between 0 and 99999),
  primary key (user_id, dia)
);
create table if not exists public.estudo_agora (
  user_id uuid primary key references auth.users (id) on delete cascade,
  meta integer check (meta between 0 and 10080),
  ed   integer check (ed between 0 and 100),
  ini  timestamptz,
  ate  timestamptz,
  em   timestamptz not null default now()
);
-- pausa: segundos já estudados no bloco que está em pausa; nulo quando o cronômetro corre
alter table public.estudo_agora add column if not exists pausa integer check (pausa between 0 and 43200);
create table if not exists public.grupo_desafios (
  id       bigint generated always as identity primary key,
  grupo_id bigint not null references public.grupos (id) on delete cascade,
  por      bigint references public.grupo_gente (id) on delete set null,
  tipo     text not null check (tipo in ('dias','questoes','horas','soma','arts','rev')),
  alvo     integer not null check (alvo between 1 and 10000),
  ini      date not null,
  fim      date not null check (fim >= ini),
  criado   timestamptz not null default now()
);
create index if not exists grupo_desafios_g on public.grupo_desafios (grupo_id, fim desc);
create table if not exists public.grupo_topo (
  desafio_id bigint not null references public.grupo_desafios (id) on delete cascade,
  gente_id   bigint not null references public.grupo_gente (id) on delete cascade,
  em         timestamptz not null default now(),
  primary key (desafio_id, gente_id)
);
create table if not exists public.grupo_reacoes (
  id    bigint generated always as identity primary key,
  de    bigint not null references public.grupo_gente (id) on delete cascade,
  para  bigint not null references public.grupo_gente (id) on delete cascade,
  tipo  smallint not null check (tipo between 1 and 4),
  em    timestamptz not null default now(),
  vista boolean not null default false
);
create index if not exists grupo_reacoes_para on public.grupo_reacoes (para, vista);

-- Segurança: ninguém lê nem grava estas tabelas direto. Tudo passa pelas funções abaixo.
do $$ declare t text; begin
  foreach t in array array['grupos','grupo_gente','grupo_fora','estudo_dia','estudo_agora','grupo_desafios','grupo_topo','grupo_reacoes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ===== Auxiliares: só as funções daqui chamam =====
create or replace function public.gr_hoje () returns date language sql stable set search_path = '' as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create or replace function public.gr_limpo (t text, n integer) returns text language sql immutable set search_path = '' as
$$ select left(trim(regexp_replace(regexp_replace(coalesce(t, ''), '[[:cntrl:]<>]', '', 'g'), '\s+', ' ', 'g')), n) $$;
create or replace function public.gr_dados (t jsonb) returns text[] language sql immutable set search_path = '' as
$$ select coalesce(array_agg(distinct x order by x), '{}') from jsonb_array_elements_text(case when jsonb_typeof(t) = 'array' then t else '[]'::jsonb end) x where x in ('h','d','q','m','e','a') $$;
create or replace function public.gr_codigo () returns text language plpgsql volatile set search_path = '' as $$
declare a constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; r text; b bytea;
begin
  loop
    b := decode(replace(gen_random_uuid()::text, '-', ''), 'hex'); r := '';
    for i in 0..9 loop r := r || substr(a, 1 + get_byte(b, case when i < 6 then i else i + 3 end) % 31, 1); end loop;
    exit when not exists (select 1 from public.grupos g where g.codigo = r);
  end loop;
  return r;
end $$;
-- a pessoa dentro do grupo; quem não participa não passa
create or replace function public.gr_eu (p_id bigint) returns public.grupo_gente language plpgsql stable security definer set search_path = '' as $$
declare r public.grupo_gente;
begin
  if auth.uid() is null then raise exception 'sem sessao' using errcode = '42501'; end if;
  select * into r from public.grupo_gente x where x.grupo_id = p_id and x.user_id = auth.uid();
  if r.id is null then raise exception 'voce nao esta neste grupo'; end if;
  return r;
end $$;
-- saiu alguém: o administrador passa para quem está há mais tempo, grupo vazio some, e quem não tem mais grupo deixa de ter resumo guardado
create or replace function public.gr_arruma (p_id bigint, p_user uuid default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.grupos g where g.id = p_id and not exists (select 1 from public.grupo_gente x where x.grupo_id = g.id);
  update public.grupos g set adm = (select x.user_id from public.grupo_gente x where x.grupo_id = g.id order by x.entrou, x.id limit 1)
   where g.id = p_id and not exists (select 1 from public.grupo_gente x where x.grupo_id = g.id and x.user_id = g.adm);
  if p_user is not null and not exists (select 1 from public.grupo_gente x where x.user_id = p_user) then
    delete from public.estudo_dia e where e.user_id = p_user; delete from public.estudo_agora e where e.user_id = p_user;
  end if;
end $$;

-- ===== Entrar e sair =====
create or replace function public.grupo_criar (p_nome text, p_apelido text, p_lim integer default 50, p_meta integer default null, p_mostra jsonb default '["h","d","q","m","e"]', p_acertos boolean default false)
returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); n text := public.gr_limpo(p_nome, 40); a text := public.gr_limpo(p_apelido, 24); m text[] := public.gr_dados(p_mostra); g bigint;
begin
  if u is null then raise exception 'sem sessao' using errcode = '42501'; end if;
  if char_length(n) < 2 or char_length(a) < 2 then raise exception 'escreva o nome do grupo e o seu apelido'; end if;
  if cardinality(m) = 0 then raise exception 'escolha pelo menos um dado'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text, 7));
  if (select count(*) from public.grupo_gente x where x.user_id = u) >= 5 then raise exception 'voce ja esta em 5 grupos'; end if;
  insert into public.grupos (codigo, nome, adm, lim, meta, mostra) values (public.gr_codigo(), n, u, least(50, greatest(2, coalesce(p_lim, 50))), case when p_meta between 60 and 300000 then p_meta end, m) returning id into g;
  insert into public.grupo_gente (grupo_id, user_id, apelido, aceita, viu, av) values (g, u, a, case when p_acertos then m else array_remove(m, 'a') end, m, (select x.av from public.grupo_gente x where x.user_id = u and x.av is not null limit 1));
  return g;
end $$;

-- o que o convite mostra antes de a pessoa entrar, com ou sem conta
create or replace function public.grupo_convite (p_cod text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g public.grupos;
begin
  select * into g from public.grupos x where x.codigo = upper(trim(coalesce(p_cod, '')));
  if g.id is null then return null; end if;
  return jsonb_build_object('id', case when exists (select 1 from public.grupo_gente x where x.grupo_id = g.id and x.user_id = auth.uid()) then g.id end,
    'nome', g.nome, 'lim', g.lim, 'mostra', to_jsonb(g.mostra), 'n', (select count(*) from public.grupo_gente x where x.grupo_id = g.id),
    'adm', (select x.apelido from public.grupo_gente x where x.grupo_id = g.id and x.user_id = g.adm));
end $$;

create or replace function public.grupo_entrar (p_cod text, p_apelido text, p_acertos boolean default false, p_vivo boolean default true)
returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); a text := public.gr_limpo(p_apelido, 24); g public.grupos;
begin
  if u is null then raise exception 'sem sessao' using errcode = '42501'; end if;
  select * into g from public.grupos x where x.codigo = upper(trim(coalesce(p_cod, ''))) for update;
  if g.id is null then raise exception 'convite nao encontrado'; end if;
  if exists (select 1 from public.grupo_gente x where x.grupo_id = g.id and x.user_id = u) then return g.id; end if;
  if exists (select 1 from public.grupo_fora x where x.grupo_id = g.id and x.user_id = u) then raise exception 'o administrador retirou voce deste grupo'; end if;
  if char_length(a) < 2 then raise exception 'escreva o seu apelido'; end if;
  if (select count(*) from public.grupo_gente x where x.user_id = u) >= 5 then raise exception 'voce ja esta em 5 grupos'; end if;
  if (select count(*) from public.grupo_gente x where x.grupo_id = g.id) >= g.lim then raise exception 'grupo cheio'; end if;
  if exists (select 1 from public.grupo_gente x where x.grupo_id = g.id and lower(x.apelido) = lower(a)) then raise exception 'apelido em uso'; end if;
  insert into public.grupo_gente (grupo_id, user_id, apelido, aceita, viu, vivo, av) values (g.id, u, a, case when p_acertos then g.mostra else array_remove(g.mostra, 'a') end, g.mostra, coalesce(p_vivo, true), (select x.av from public.grupo_gente x where x.user_id = u and x.av is not null limit 1));
  return g.id;
end $$;

create or replace function public.grupo_sair (p_id bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
declare e public.grupo_gente := public.gr_eu(p_id);
begin
  delete from public.grupo_gente x where x.id = e.id;
  perform public.gr_arruma(p_id, e.user_id);
  return true;
end $$;

-- o que a própria pessoa muda: apelido, avatar (em todos os grupos dela; vazio volta para a inicial), o que mostra e se aparece estudando. viu: dados sobre os quais ela já decidiu
create or replace function public.grupo_meu (p_id bigint, p_muda jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare e public.grupo_gente := public.gr_eu(p_id); a text := public.gr_limpo(p_muda->>'apelido', 24);
begin
  if p_muda ? 'apelido' then
    if char_length(a) < 2 then raise exception 'escreva o seu apelido'; end if;
    if exists (select 1 from public.grupo_gente x where x.grupo_id = p_id and x.id <> e.id and lower(x.apelido) = lower(a)) then raise exception 'apelido em uso'; end if;
  end if;
  update public.grupo_gente x set
    apelido = case when p_muda ? 'apelido' then a else x.apelido end,
    aceita = case when p_muda ? 'aceita' then public.gr_dados(p_muda->'aceita') else x.aceita end,
    viu = case when p_muda ? 'aceita' then (select g.mostra from public.grupos g where g.id = p_id) else x.viu end,
    vivo = case when jsonb_typeof(p_muda->'vivo') = 'boolean' then (p_muda->>'vivo')::boolean else x.vivo end
   where x.id = e.id;
  if p_muda ? 'av' then
    if coalesce(p_muda->>'av', '') !~ '^([a-z]{2,20})?$' then raise exception 'avatar desconhecido'; end if;
    update public.grupo_gente x set av = nullif(p_muda->>'av', '') where x.user_id = e.user_id;
  end if;
  return true;
end $$;

-- ===== O administrador =====
create or replace function public.grupo_admin (p_id bigint, p_acao text, p_muda jsonb default '{}')
returns boolean language plpgsql security definer set search_path = '' as $$
declare e public.grupo_gente := public.gr_eu(p_id); g public.grupos; v public.grupo_gente; n text; m text[];
begin
  select * into g from public.grupos x where x.id = p_id for update;
  if g.adm is distinct from e.user_id then raise exception 'so o administrador pode fazer isso'; end if;
  if p_acao in ('tirar','passar') then
    select * into v from public.grupo_gente x where x.id = (p_muda->>'p')::bigint and x.grupo_id = p_id;
    if v.id is null or v.id = e.id then raise exception 'pessoa nao encontrada'; end if;
  end if;
  if p_acao = 'tirar' then
    insert into public.grupo_fora (grupo_id, user_id) values (p_id, v.user_id) on conflict do nothing;
    delete from public.grupo_gente x where x.id = v.id; perform public.gr_arruma(p_id, v.user_id);
  elsif p_acao = 'passar' then update public.grupos x set adm = v.user_id where x.id = p_id;
  elsif p_acao = 'link' then update public.grupos x set codigo = public.gr_codigo() where x.id = p_id;
  elsif p_acao = 'apagar' then
    declare us uuid[] := array(select x.user_id from public.grupo_gente x where x.grupo_id = p_id); k uuid;
    begin delete from public.grupos x where x.id = p_id; foreach k in array us loop perform public.gr_arruma(p_id, k); end loop; end;
  elsif p_acao = 'mudar' then
    n := public.gr_limpo(p_muda->>'nome', 40); m := public.gr_dados(p_muda->'mostra');
    if p_muda ? 'nome' and char_length(n) < 2 then raise exception 'escreva o nome do grupo'; end if;
    if p_muda ? 'mostra' and cardinality(m) = 0 then raise exception 'escolha pelo menos um dado'; end if;
    if p_muda ? 'lim' and (p_muda->>'lim')::integer < (select count(*) from public.grupo_gente x where x.grupo_id = p_id) then raise exception 'o limite e menor que o numero de pessoas'; end if;
    if coalesce(p_muda->>'wa', '') <> '' and p_muda->>'wa' !~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,40}$' then raise exception 'confira o link do whatsapp'; end if;
    update public.grupos x set
      nome = case when p_muda ? 'nome' then n else x.nome end,
      lim = case when p_muda ? 'lim' then least(50, greatest(2, (p_muda->>'lim')::integer)) else x.lim end,
      meta = case when p_muda ? 'meta' then case when (p_muda->>'meta')::integer between 60 and 300000 then (p_muda->>'meta')::integer end else x.meta end,
      mostra = case when p_muda ? 'mostra' then m else x.mostra end,
      wa = case when p_muda ? 'wa' then nullif(p_muda->>'wa', '') else x.wa end
     where x.id = p_id;
    -- quem administra mostra o seu ao ligar um dado novo, e pode esconder depois; os outros respondem à pergunta. Dado desligado e ligado de novo pergunta outra vez.
    if p_muda ? 'mostra' then
      update public.grupo_gente x set viu = array(select unnest(x.viu) intersect select unnest(m)), aceita = array(select unnest(x.aceita) intersect select unnest(m)) where x.grupo_id = p_id;
      update public.grupo_gente x set viu = m, aceita = x.aceita || array(select unnest(m) except select unnest(g.mostra)) where x.id = e.id;
    end if;
  else raise exception 'acao desconhecida'; end if;
  return true;
end $$;

-- ===== Resumo do estudo =====
-- p_dias: [{d: dia, m: minutos no cronômetro, x: lançados à mão, q: questões, a: acertos (só se a pessoa mostra), r: artigos lidos, v: revisões atrasadas}]
-- p_vivo: {s: segundos já estudados, f: segundos até o fim previsto, p: em pausa} ou {} para parar. Devolve quantos grupos a pessoa tem.
create or replace function public.grupo_dados (p_dias jsonb default null, p_meta integer default null, p_ed integer default null, p_vivo jsonb default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); k integer; h date := public.gr_hoje();
begin
  if u is null then raise exception 'sem sessao' using errcode = '42501'; end if;
  select count(*) into k from public.grupo_gente x where x.user_id = u;
  if k = 0 then return 0; end if;
  if jsonb_typeof(p_dias) = 'array' and jsonb_array_length(p_dias) between 1 and 45 then
    insert into public.estudo_dia as t (user_id, dia, min, man, q, ac, arts, rev)
    select distinct on (z.d) u, z.d, least(1440, greatest(0, coalesce(z.m, 0))), least(1440, greatest(0, coalesce(z.x, 0))), least(3000, greatest(0, coalesce(z.q, 0))),
           case when z.a is not null then least(greatest(0, z.a), least(3000, greatest(0, coalesce(z.q, 0)))) end, least(5000, greatest(0, coalesce(z.r, 0))), least(99999, greatest(0, z.v))
      from jsonb_to_recordset(p_dias) as z (d date, m integer, x integer, q integer, a integer, r integer, v integer)
     where z.d between h - 45 and h + 1
    on conflict (user_id, dia) do update set min = excluded.min, man = excluded.man, q = excluded.q, ac = excluded.ac, arts = excluded.arts, rev = coalesce(excluded.rev, t.rev);
    delete from public.estudo_dia t where t.user_id = u and t.dia < h - 70;
  end if;
  insert into public.estudo_agora as t (user_id, meta, ed, ini, ate, pausa, em)
  values (u, least(10080, greatest(0, p_meta)), least(100, greatest(0, p_ed)),
          case when p_vivo ? 's' then now() - make_interval(secs => least(43200, greatest(0, (p_vivo->>'s')::numeric))::double precision) end,
          case when p_vivo ? 's' then now() + make_interval(secs => least(18000, greatest(60, (p_vivo->>'f')::numeric))::double precision) end,
          case when p_vivo ? 's' and p_vivo ? 'p' then least(43200, greatest(0, (p_vivo->>'s')::numeric))::integer end, now())
  on conflict (user_id) do update set meta = coalesce(excluded.meta, t.meta), ed = coalesce(excluded.ed, t.ed),
    ini = case when p_vivo is null then t.ini else excluded.ini end, ate = case when p_vivo is null then t.ate else excluded.ate end, pausa = case when p_vivo is null then t.pausa else excluded.pausa end, em = now();
  return k;
end $$;

-- ===== Ver =====
create or replace function public.grupos_meus ()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'sem sessao' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome, 'cod', g.codigo, 'adm', g.adm = u, 'eu', e.id, 'apelido', e.apelido,
      'mostra', to_jsonb(g.mostra), 'aceita', to_jsonb(e.aceita), 'viu', to_jsonb(e.viu), 'vivo', e.vivo, 'av', e.av, 'ver', 81,
      'n', (select count(*) from public.grupo_gente x where x.grupo_id = g.id),
      'agora', coalesce((select jsonb_agg(x.apelido order by a.ini) from public.grupo_gente x join public.estudo_agora a on a.user_id = x.user_id
                 where x.grupo_id = g.id and x.vivo and x.id <> e.id and a.ate > now() and a.pausa is null), '[]'::jsonb),
      'vivos', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', x.id, 'n', x.apelido, 'i', x.av, 's', greatest(0, coalesce(a.pausa, extract(epoch from now() - a.ini)))::integer, 'z', case when a.pausa is not null then true end)) order by (a.pausa is not null), a.ini)
                 from public.grupo_gente x join public.estudo_agora a on a.user_id = x.user_id where x.grupo_id = g.id and x.vivo and x.id <> e.id and a.ate > now()), '[]'::jsonb),
      'des', (select count(*) from public.grupo_desafios d where d.grupo_id = g.id and d.fim >= public.gr_hoje() and not exists (select 1 from public.grupo_topo t where t.desafio_id = d.id and t.gente_id = e.id)),
      're', coalesce((select jsonb_agg(jsonb_build_object('n', x.apelido, 't', r.tipo) order by r.id desc) from public.grupo_reacoes r join public.grupo_gente x on x.id = r.de
              where r.para = e.id and not r.vista and r.em > now() - interval '7 days'), '[]'::jsonb)) order by e.entrou)
    from public.grupo_gente e join public.grupos g on g.id = e.grupo_id where e.user_id = u), '[]'::jsonb);
end $$;

-- Uma semana do grupo. Cada dado só sai se o administrador ligou e a pessoa aceitou. ne: o que ela preferiu não mostrar.
-- As semanas de antes de a pessoa entrar não aparecem (j). i: avatar. Bloco em andamento: s segundos já estudados, z em pausa, v minutos (para o app antigo). Ele ainda não está em h, mas já conta na meta da semana atual. c: percentual de acertos dos últimos 30 dias, a partir de 50 questões.
create or replace function public.grupo_ver (p_id bigint, p_ini date default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare e public.grupo_gente := public.gr_eu(p_id); g public.grupos; h date := public.gr_hoje(); s date := date_trunc('week', public.gr_hoje())::date; r jsonb; o jsonb;
begin
  perform public.gr_arruma(p_id);
  select * into g from public.grupos x where x.id = p_id;
  if p_ini is not null and p_ini <= s and p_ini >= s - 56 then s := date_trunc('week', p_ini)::date; end if;
  select coalesce(jsonb_agg(jsonb_build_object('n', x.apelido, 't', k.tipo) order by k.id desc), '[]'::jsonb) into r
    from public.grupo_reacoes k join public.grupo_gente x on x.id = k.de where k.para = e.id and not k.vista and k.em > now() - interval '7 days';
  o := jsonb_build_object('ini', s, 'hoje', h, 're', r,
    'g', jsonb_build_object('id', g.id, 'nome', g.nome, 'cod', g.codigo, 'lim', g.lim, 'meta', g.meta, 'mostra', to_jsonb(g.mostra), 'wa', g.wa, 'adm', g.adm = e.user_id),
    'eu', jsonb_build_object('p', e.id, 'apelido', e.apelido, 'aceita', to_jsonb(e.aceita), 'viu', to_jsonb(e.viu), 'vivo', e.vivo, 'av', e.av),
    'ver', 81, 'gente', (select jsonb_agg(z.j order by z.entrou, z.id) from (
      select x.id, x.entrou, jsonb_strip_nulls(jsonb_build_object('p', x.id, 'n', x.apelido, 'a', case when x.user_id = g.adm then true end,
        'j', case when date_trunc('week', x.entrou at time zone 'America/Sao_Paulo')::date > s then true end,
        'h', case when 'h' = any(b.ve) then coalesce(w.min, 0) end, 'x', case when 'h' = any(b.ve) and w.man > 0 then w.man end,
        'd', case when 'd' = any(b.ve) then w.d end, 'q', case when 'q' = any(b.ve) then coalesce(w.q, 0) end,
        'm', case when 'm' = any(b.ve) and a.meta > 0 then round(100.0 * (coalesce(w.min + w.man, 0) + case when s = date_trunc('week', h)::date then coalesce(floor(l.seg / 60), 0) else 0 end) / a.meta) end,
        'e', case when 'e' = any(b.ve) then a.ed end,
        'c', case when 'a' = any(b.ve) and c.q >= 50 then round(100.0 * c.ac / c.q) end,
        'i', x.av, 's', l.seg, 'z', case when l.seg is not null and a.pausa is not null then true end,
        'v', case when a.pausa is null then floor(l.seg / 60) end,
        'ne', nullif(to_jsonb(array(select unnest(g.mostra) except select unnest(b.ve))), '[]'::jsonb))) as j
        from public.grupo_gente x
        cross join lateral (select array(select unnest(x.aceita) intersect select unnest(g.mostra)) as ve) b
        left join public.estudo_agora a on a.user_id = x.user_id
        cross join lateral (select case when x.vivo and a.ate > now() then greatest(0, coalesce(a.pausa, extract(epoch from now() - a.ini)))::integer end as seg) l
        cross join lateral (select sum(t.min)::integer as min, sum(t.man)::integer as man, count(*) filter (where t.min + t.man >= 10) as d, sum(t.q) as q from public.estudo_dia t where t.user_id = x.user_id and t.dia between s and s + 6 and t.dia >= date_trunc('week', x.entrou at time zone 'America/Sao_Paulo')::date) w
        cross join lateral (select sum(t.q) as q, sum(t.ac) as ac from public.estudo_dia t where t.user_id = x.user_id and t.dia > h - 30 and t.ac is not null) c
       where x.grupo_id = p_id) z),
    'des', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 't', d.tipo, 'alvo', d.alvo, 'ini', d.ini, 'fim', d.fim, 'por', (select x.apelido from public.grupo_gente x where x.id = d.por), 'tira', d.por = e.id or g.adm = e.user_id,
        'pr', coalesce((select jsonb_agg(jsonb_build_object('p', x.id, 'n', x.apelido, 'v', v.v) order by v.v desc, x.apelido)
          from public.grupo_topo t join public.grupo_gente x on x.id = t.gente_id
          cross join lateral (select coalesce(case d.tipo when 'dias' then count(*) filter (where k.min + k.man >= 10) when 'questoes' then sum(k.q) when 'arts' then sum(k.arts)
                    when 'rev' then max(case when k.rev = 0 then 1 else 0 end) else sum(k.min) end, 0) as v
                 from public.estudo_dia k where k.user_id = x.user_id and k.dia between d.ini and least(d.fim, h)) v
         where t.desafio_id = d.id), '[]'::jsonb)) order by (d.fim < h), d.fim, d.id)
      from public.grupo_desafios d where d.grupo_id = p_id and d.fim >= h - 7), '[]'::jsonb));
  update public.grupo_reacoes k set vista = true where k.para = e.id and not k.vista;
  delete from public.grupo_reacoes k where k.para = e.id and k.em < now() - interval '30 days';
  return o;
end $$;

-- ===== Desafios e reações =====
create or replace function public.grupo_desafio (p_id bigint, p_tipo text, p_alvo integer, p_fim date)
returns bigint language plpgsql security definer set search_path = '' as $$
declare e public.grupo_gente := public.gr_eu(p_id); h date := public.gr_hoje(); d bigint; mx integer := case p_tipo when 'dias' then p_fim - h + 1 when 'questoes' then 10000 when 'horas' then 400 when 'soma' then 5000 when 'arts' then 5000 when 'rev' then 1 end;
begin
  if mx is null or p_fim is null or p_fim < h or p_fim > h + 31 then raise exception 'confira o desafio'; end if;
  if p_alvo is null or p_alvo < 1 or p_alvo > mx then raise exception 'confira o numero do desafio'; end if;
  perform 1 from public.grupos x where x.id = p_id for update;
  if (select count(*) from public.grupo_desafios x where x.grupo_id = p_id and x.fim >= h) >= 6 then raise exception 'o grupo ja tem 6 desafios abertos'; end if;
  if (select count(*) from public.grupo_desafios x where x.por = e.id and x.criado > now() - interval '1 day') >= 4 then raise exception 'voce ja propos varios desafios hoje'; end if;
  insert into public.grupo_desafios (grupo_id, por, tipo, alvo, ini, fim) values (p_id, e.id, p_tipo, p_alvo, h, p_fim) returning id into d;
  insert into public.grupo_topo (desafio_id, gente_id) values (d, e.id);
  return d;
end $$;

create or replace function public.grupo_topo (p_desafio bigint, p_sim boolean default true)
returns boolean language plpgsql security definer set search_path = '' as $$
declare d public.grupo_desafios; e public.grupo_gente;
begin
  select * into d from public.grupo_desafios x where x.id = p_desafio;
  if d.id is null then raise exception 'desafio nao encontrado'; end if;
  e := public.gr_eu(d.grupo_id);
  if d.fim < public.gr_hoje() then raise exception 'este desafio ja terminou'; end if;
  if p_sim then insert into public.grupo_topo (desafio_id, gente_id) values (d.id, e.id) on conflict do nothing;
  else delete from public.grupo_topo x where x.desafio_id = d.id and x.gente_id = e.id; end if;
  return true;
end $$;

create or replace function public.grupo_desafio_fim (p_desafio bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
declare d public.grupo_desafios; e public.grupo_gente;
begin
  select * into d from public.grupo_desafios x where x.id = p_desafio;
  if d.id is null then return true; end if;
  e := public.gr_eu(d.grupo_id);
  if d.por is distinct from e.id and not exists (select 1 from public.grupos g where g.id = d.grupo_id and g.adm = e.user_id) then raise exception 'so quem propos ou o administrador pode encerrar'; end if;
  delete from public.grupo_desafios x where x.id = d.id;
  return true;
end $$;

-- mensagens prontas: 1 Boa!, 2 Bora estudar?, 3 Parabéns!, 4 Força!
create or replace function public.grupo_reagir (p_p bigint, p_tipo integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v public.grupo_gente; e public.grupo_gente;
begin
  select * into v from public.grupo_gente x where x.id = p_p;
  if v.id is null then raise exception 'pessoa nao encontrada'; end if;
  e := public.gr_eu(v.grupo_id);
  if e.id = v.id or p_tipo not between 1 and 4 then raise exception 'pessoa nao encontrada'; end if;
  if exists (select 1 from public.grupo_reacoes r where r.de = e.id and r.para = v.id and r.em > now() - interval '1 hour')
     or (select count(*) from public.grupo_reacoes r where r.de = e.id and r.em > now() - interval '1 day') >= 60 then raise exception 'espere um pouco para mandar outra'; end if;
  insert into public.grupo_reacoes (de, para, tipo) values (e.id, v.id, p_tipo);
  return true;
end $$;

-- ===== Denúncia e moderação =====
-- A denúncia chega no Atendimento como mensagem de quem denunciou. p_p vazio: o próprio grupo.
create or replace function public.grupo_denuncia (p_id bigint, p_p bigint default null, p_motivo integer default 1)
returns boolean language plpgsql security definer set search_path = '' as $$
declare e public.grupo_gente := public.gr_eu(p_id); g public.grupos; v public.grupo_gente;
begin
  select * into g from public.grupos x where x.id = p_id;
  select * into v from public.grupo_gente x where x.id = p_p and x.grupo_id = p_id;
  if (select count(*) from public.mensagens m where m.user_id = e.user_id and m.de = 'pessoa' and m.em > now() - interval '1 day') >= 30 then raise exception 'muitas mensagens'; end if;
  insert into public.mensagens (user_id, de, tx) values (e.user_id, 'pessoa', 'Denúncia no grupo nº ' || g.id || ', "' || g.nome || '". ' ||
    case when v.id is null then 'Sobre o grupo.' else 'Pessoa: "' || v.apelido || '", nº ' || v.id || '.' end || ' Motivo: ' ||
    case p_motivo when 2 then 'nome ou apelido ofensivo' when 3 then 'dados falsos' when 4 then 'incômodo com mensagens' else 'outro' end || '.');
  return true;
end $$;

-- Só o responsável pela Central. Para qualquer outra conta, devolve vazio. acao: ver, nome, apelido, tirar, apagar
create or replace function public.grupo_moderar (p_id bigint, p_acao text default 'ver', p_p bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.grupo_gente; us uuid[]; k uuid;
begin
  if not public.eh_dono() then return null; end if;
  select * into v from public.grupo_gente x where x.id = p_p and x.grupo_id = p_id;
  if p_acao = 'nome' then update public.grupos x set nome = 'Grupo de estudo' where x.id = p_id;
  elsif p_acao = 'apelido' and v.id is not null then update public.grupo_gente x set apelido = 'Participante ' || v.id where x.id = v.id;
  elsif p_acao = 'tirar' and v.id is not null then
    insert into public.grupo_fora (grupo_id, user_id) values (p_id, v.user_id) on conflict do nothing;
    delete from public.grupo_gente x where x.id = v.id; perform public.gr_arruma(p_id, v.user_id);
  elsif p_acao = 'apagar' then
    us := array(select x.user_id from public.grupo_gente x where x.grupo_id = p_id); delete from public.grupos x where x.id = p_id;
    foreach k in array us loop perform public.gr_arruma(p_id, k); end loop;
  end if;
  return (select jsonb_build_object('id', g.id, 'nome', g.nome, 'criado', g.criado, 'gente', (select coalesce(jsonb_agg(jsonb_build_object('p', x.id, 'n', x.apelido, 'a', x.user_id = g.adm) order by x.entrou), '[]'::jsonb) from public.grupo_gente x where x.grupo_id = g.id))
            from public.grupos g where g.id = p_id);
end $$;

revoke all on function public.gr_hoje (), public.gr_limpo (text, integer), public.gr_dados (jsonb), public.gr_codigo (), public.gr_eu (bigint), public.gr_arruma (bigint, uuid),
  public.grupo_criar (text, text, integer, integer, jsonb, boolean), public.grupo_convite (text), public.grupo_entrar (text, text, boolean, boolean), public.grupo_sair (bigint), public.grupo_meu (bigint, jsonb),
  public.grupo_admin (bigint, text, jsonb), public.grupo_dados (jsonb, integer, integer, jsonb), public.grupos_meus (), public.grupo_ver (bigint, date), public.grupo_desafio (bigint, text, integer, date),
  public.grupo_topo (bigint, boolean), public.grupo_desafio_fim (bigint), public.grupo_reagir (bigint, integer), public.grupo_denuncia (bigint, bigint, integer), public.grupo_moderar (bigint, text, bigint) from public, anon, authenticated;
grant execute on function public.grupo_criar (text, text, integer, integer, jsonb, boolean), public.grupo_entrar (text, text, boolean, boolean), public.grupo_sair (bigint), public.grupo_meu (bigint, jsonb),
  public.grupo_admin (bigint, text, jsonb), public.grupo_dados (jsonb, integer, integer, jsonb), public.grupos_meus (), public.grupo_ver (bigint, date), public.grupo_desafio (bigint, text, integer, date),
  public.grupo_topo (bigint, boolean), public.grupo_desafio_fim (bigint), public.grupo_reagir (bigint, integer), public.grupo_denuncia (bigint, bigint, integer), public.grupo_moderar (bigint, text, bigint) to authenticated;
grant execute on function public.grupo_convite (text) to anon, authenticated;
