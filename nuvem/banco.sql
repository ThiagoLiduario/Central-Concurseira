-- Central Concurseira: banco da nuvem (Supabase).
-- Como usar: no painel do Supabase, abra SQL Editor, cole este arquivo inteiro e clique em Run. Pode rodar de novo sem perder dados.

-- 1. Cópia do app de cada pessoa (uma linha por conta, compactada)
create table if not exists public.estados (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  rev        bigint not null default 1,
  dados      text not null check (octet_length(dados) <= 3000000),
  aparelho   text check (char_length(aparelho) <= 80),
  atualizado timestamptz not null default now()
);

-- 2. Uma cópia por dia, dos últimos 14 dias, para recuperar erros
create table if not exists public.estados_hist (
  user_id uuid not null references auth.users (id) on delete cascade,
  dia     date not null default current_date,
  dados   text not null,
  primary key (user_id, dia)
);

-- 3. Assinaturas: só o servidor grava (compra validada na Play Store ou App Store). O app apenas lê a própria.
create table if not exists public.assinaturas (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  plano      text not null default 'gratis' check (plano in ('gratis','completo')),
  ate        timestamptz,
  loja       text,
  referencia text,
  atualizado timestamptz not null default now()
);

-- Segurança: cada pessoa só enxerga o que é dela; ninguém altera assinatura pelo app
alter table public.estados      enable row level security;
alter table public.estados_hist enable row level security;
alter table public.assinaturas  enable row level security;

drop policy if exists "ler o proprio estado" on public.estados;
create policy "ler o proprio estado" on public.estados for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "ler o proprio historico" on public.estados_hist;
create policy "ler o proprio historico" on public.estados_hist for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "ler a propria assinatura" on public.assinaturas;
create policy "ler a propria assinatura" on public.assinaturas for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.estados, public.estados_hist, public.assinaturas from anon, authenticated;
grant select on public.estados, public.estados_hist, public.assinaturas to authenticated;

-- Gravar: só aceita se ninguém gravou depois da versão que o aparelho conhece.
-- Se outro aparelho gravou antes, devolve ok = false e o app junta as mudanças e tenta de novo.
create or replace function public.salvar_estado (p_base bigint, p_dados text, p_aparelho text)
returns table (ok boolean, rev bigint)
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  r bigint;
begin
  if u is null then raise exception 'sem sessao' using errcode = '42501'; end if;
  if octet_length(p_dados) > 3000000 then raise exception 'dados grandes demais'; end if;

  if p_base = 0 then
    insert into public.estados as e (user_id, rev, dados, aparelho)
    values (u, 1, p_dados, left(p_aparelho, 80))
    on conflict (user_id) do nothing
    returning e.rev into r;
  else
    update public.estados as e
       set rev = e.rev + 1, dados = p_dados, aparelho = left(p_aparelho, 80), atualizado = now()
     where e.user_id = u and e.rev = p_base
    returning e.rev into r;
  end if;

  if r is null then
    return query select false, coalesce((select e.rev from public.estados e where e.user_id = u), 0::bigint);
    return;
  end if;

  insert into public.estados_hist (user_id, dia, dados) values (u, current_date, p_dados)
  on conflict (user_id, dia) do update set dados = excluded.dados;
  delete from public.estados_hist h where h.user_id = u and h.dia < current_date - 14;

  return query select true, r;
end $$;

-- Excluir a conta pelo próprio app (exigência da Play Store e da App Store). Apaga tudo em cascata.
create or replace function public.excluir_conta ()
returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'sem sessao' using errcode = '42501'; end if;
  delete from auth.users where id = u;
end $$;

revoke all on function public.salvar_estado (bigint, text, text) from public, anon;
revoke all on function public.excluir_conta () from public, anon;
grant execute on function public.salvar_estado (bigint, text, text) to authenticated;
grant execute on function public.excluir_conta () to authenticated;
