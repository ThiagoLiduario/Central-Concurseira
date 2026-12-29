-- Central Concurseira, versão 81: grupos com avatar, tempo ao vivo e pausa. Rode uma vez, por cima do que já existe. Não apaga dados.
-- O que muda: duas colunas novas (avatar da pessoa e bloco em pausa) e seis funções atualizadas. O texto é o mesmo de grupos.sql.
begin;
alter table public.grupo_gente add column if not exists av text check (av ~ '^[a-z]{2,20}$');
alter table public.estudo_agora add column if not exists pausa integer check (pausa between 0 and 43200);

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
commit;
select 'grupos atualizados para a versão 81' as resultado;
