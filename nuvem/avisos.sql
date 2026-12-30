-- Central Concurseira: notificações do site (Web Push) para quem não usa o app Android, e o aviso de dúvida nova para o responsável.
-- Rode depois de ajuda.sql. Pode rodar de novo sem perder dados. Depois publique a função nuvem/funcoes/avisar e rode: select public.aviso_prepara();
-- O servidor guarda só o endereço de envio do navegador e os horários dos próximos dias. O que dizer (matéria, meta, texto) fica no aparelho da pessoa.

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- 1. Um registro por navegador que ligou as notificações
create table if not exists public.avisos (
  id      bigint generated always as identity primary key,
  fim     text not null unique check (char_length(fim) <= 1000),
  p256    text not null check (p256 ~ '^[A-Za-z0-9_-]{80,100}$'),
  aut     text not null check (aut ~ '^[A-Za-z0-9_-]{16,40}$'),
  user_id uuid references auth.users (id) on delete cascade,
  dono    boolean not null default false,
  criado  timestamptz not null default now(),
  visto   timestamptz not null default now()
);
create index if not exists avisos_user on public.avisos (user_id) where user_id is not null;

-- 2. Horários a disparar. k: l lembrete, f fim do bloco, p fim da pausa, m dúvida nova (só o responsável), t teste
create table if not exists public.avisos_hora (
  aviso bigint not null references public.avisos (id) on delete cascade,
  em    timestamptz not null,
  k     text not null check (k in ('l','f','p','m','t')),
  primary key (aviso, em, k)
);
create index if not exists avisos_hora_em on public.avisos_hora (em);

-- 3. Chave de envio e segredo entre o banco e a função. Ninguém lê pelo app; a função cria a chave na primeira vez.
create table if not exists public.avisos_cfg (
  id      int primary key default 1 check (id = 1),
  segredo text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  url     text not null default 'https://qusztxsvuvtdfhfsyjal.supabase.co/functions/v1/avisar',
  pub     text,
  priv    jsonb,
  msg     timestamptz
);
insert into public.avisos_cfg (id) values (1) on conflict do nothing;

alter table public.avisos      enable row level security;
alter table public.avisos_hora enable row level security;
alter table public.avisos_cfg  enable row level security;
revoke all on public.avisos, public.avisos_hora, public.avisos_cfg from anon, authenticated;

-- ===== O app =====
-- Chave pública de envio (é pública por definição)
create or replace function public.aviso_chave () returns text language sql stable security definer set search_path = '' as
$$ select c.pub from public.avisos_cfg c where c.id = 1 $$;

-- Só os serviços de envio dos próprios navegadores
create or replace function public.aviso_fim_ok (p text) returns boolean language sql immutable set search_path = '' as
$$ select char_length(p) between 40 and 1000 and p ~ '^https://(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[!-~]+$' $$;

-- Liga ou atualiza este navegador e troca a agenda inteira. p_h: [[segundos, "l"], ...], até 40 itens nos próximos 8 dias.
create or replace function public.aviso_salvar (p_fim text, p_p text, p_a text, p_h jsonb default '[]'::jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare i bigint; u uuid := auth.uid();
begin
  if not public.aviso_fim_ok(coalesce(p_fim, '')) then raise exception 'navegador nao aceito'; end if;
  if jsonb_typeof(coalesce(p_h, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_h, '[]'::jsonb)) > 40 then raise exception 'agenda invalida'; end if;
  update public.avisos a set p256 = p_p, aut = p_a, user_id = u, visto = now(), dono = a.dono and u is not distinct from a.user_id where a.fim = p_fim returning a.id into i;
  if i is null then
    if (select count(*) from public.avisos a where a.criado > now() - interval '1 hour') >= 1000 then raise exception 'muitos pedidos'; end if;
    insert into public.avisos (fim, p256, aut, user_id) values (p_fim, p_p, p_a, u) on conflict (fim) do update set visto = now() returning id into i;
  end if;
  delete from public.avisos_hora h where h.aviso = i and h.k in ('l','f','p');
  insert into public.avisos_hora (aviso, em, k)
    select i, to_timestamp((x ->> 0)::bigint), x ->> 1 from jsonb_array_elements(coalesce(p_h, '[]'::jsonb)) x
     where jsonb_typeof(x) = 'array' and (x ->> 0) ~ '^[0-9]{10}$' and x ->> 1 in ('l','f','p')
       and to_timestamp((x ->> 0)::bigint) between now() - interval '1 minute' and now() + interval '8 days'
    on conflict do nothing;
  return true;
end $$;

create or replace function public.aviso_sair (p_fim text) returns boolean language plpgsql security definer set search_path = '' as $$
begin delete from public.avisos a where a.fim = p_fim; return true; end $$;

-- Aviso de teste para o próprio navegador, no máximo um a cada 10 segundos
create or replace function public.aviso_teste (p_fim text) returns boolean language plpgsql security definer set search_path = '' as $$
declare i bigint;
begin
  select a.id into i from public.avisos a where a.fim = p_fim;
  if i is null then return false; end if;
  insert into public.avisos_hora (aviso, em, k) values (i, to_timestamp(floor(extract(epoch from now()) / 10) * 10), 't') on conflict do nothing;
  perform public.aviso_dispara();
  return true;
end $$;

-- ===== O responsável =====
-- p_liga nulo só consulta. Para qualquer outra conta, devolve nulo e não muda nada.
create or replace function public.aviso_dono (p_fim text, p_liga boolean default null) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_dono() then return null; end if;
  if p_liga is not null then update public.avisos a set dono = p_liga, user_id = auth.uid() where a.fim = p_fim; end if;
  return coalesce((select a.dono from public.avisos a where a.fim = p_fim), false);
end $$;

-- Dúvida nova: avisa o responsável, no máximo uma vez por minuto. Se algo falhar aqui, a mensagem da pessoa entra do mesmo jeito.
create or replace function public.aviso_duvida () returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin
    update public.avisos_cfg c set msg = now() where c.id = 1 and (c.msg is null or c.msg < now() - interval '1 minute');
    if found then
      insert into public.avisos_hora (aviso, em, k)
        select a.id, date_trunc('second', now()), 'm' from public.avisos a join public.donos d on d.user_id = a.user_id where a.dono on conflict do nothing;
      perform public.aviso_dispara();
    end if;
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists avisos_duvida on public.mensagens;
create trigger avisos_duvida after insert on public.mensagens for each row when (new.de = 'pessoa') execute function public.aviso_duvida();

-- ===== O envio =====
-- Tira da agenda o que venceu e manda para a função. O que passou de 20 minutos não faz mais sentido e é descartado.
create or replace function public.aviso_dispara () returns int language plpgsql security definer set search_path = '' as $$
declare c record; l jsonb; n int := 0; q int;
begin
  select * into c from public.avisos_cfg x where x.id = 1;
  if c.pub is null then return 0; end if;
  loop
    with alvo as (select h.aviso, h.em, h.k from public.avisos_hora h where h.em <= now() + interval '20 seconds' order by h.em limit 300 for update skip locked),
         v as (delete from public.avisos_hora h using alvo z where h.aviso = z.aviso and h.em = z.em and h.k = z.k returning h.aviso, h.em, h.k)
    select count(*), jsonb_agg(jsonb_build_object('e', a.fim, 'p', a.p256, 'a', a.aut, 'k', v.k, 'q', extract(epoch from v.em)::bigint)) filter (where v.em > now() - interval '20 minutes')
      into q, l from v join public.avisos a on a.id = v.aviso;
    if l is not null then
      perform net.http_post(url := c.url, body := jsonb_build_object('l', l), headers := jsonb_build_object('Content-Type', 'application/json', 'x-segredo', c.segredo), timeout_milliseconds := 25000);
      n := n + jsonb_array_length(l);
    end if;
    exit when q < 300 or n > 20000;
  end loop;
  return n;
end $$;

-- Primeira vez: pede à função que crie a chave de envio
create or replace function public.aviso_prepara () returns text language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  select * into c from public.avisos_cfg x where x.id = 1;
  if c.pub is not null then return 'pronto'; end if;
  perform net.http_post(url := c.url, body := '{"a":"chave"}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-segredo', c.segredo), timeout_milliseconds := 25000);
  return 'pedido feito: espere uns segundos e confira se avisos_cfg.pub foi preenchido';
end $$;

-- Só a função usa estas três, e só com o segredo certo
create or replace function public.aviso_cofre (p_s text) returns jsonb language sql stable security definer set search_path = '' as
$$ select jsonb_build_object('pub', c.pub, 'priv', c.priv) from public.avisos_cfg c where c.id = 1 and length(p_s) = 64 and c.segredo = p_s $$;
create or replace function public.aviso_guarda (p_s text, p_pub text, p_priv jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.avisos_cfg c set pub = p_pub, priv = p_priv where c.id = 1 and c.segredo = p_s and c.pub is null;
  return found;
end $$;
create or replace function public.aviso_morto (p_s text, p_fins text[]) returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not exists (select 1 from public.avisos_cfg c where c.id = 1 and c.segredo = p_s) then return 0; end if;
  delete from public.avisos a where a.fim = any (p_fins);
  get diagnostics n = row_count; return n;
end $$;

-- Limpeza diária: navegador parado há 60 dias e registro interno da agenda
create or replace function public.aviso_limpa () returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.avisos a where a.visto < now() - interval '60 days' and not a.dono;
  delete from cron.job_run_details d where d.end_time < now() - interval '2 days';
end $$;

revoke all on function public.aviso_chave (), public.aviso_fim_ok (text), public.aviso_salvar (text, text, text, jsonb), public.aviso_sair (text), public.aviso_teste (text), public.aviso_dono (text, boolean),
  public.aviso_duvida (), public.aviso_dispara (), public.aviso_prepara (), public.aviso_limpa (), public.aviso_cofre (text), public.aviso_guarda (text, text, jsonb), public.aviso_morto (text, text[]) from public, anon, authenticated;
grant execute on function public.aviso_chave (), public.aviso_salvar (text, text, text, jsonb), public.aviso_sair (text), public.aviso_teste (text),
  public.aviso_cofre (text), public.aviso_guarda (text, text, jsonb), public.aviso_morto (text, text[]) to anon, authenticated;
grant execute on function public.aviso_dono (text, boolean) to authenticated;

select cron.schedule('avisos', '* * * * *', 'select public.aviso_dispara()');
select cron.schedule('avisos-limpa', '17 7 * * *', 'select public.aviso_limpa()');
