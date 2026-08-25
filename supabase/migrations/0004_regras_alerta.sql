-- APLICADA em 2026-08-24 no projeto Supabase `ordemcronologica`
-- (akrpeobnleeearqfgwew), schema dedicado `guardiao`, via MCP
-- (migrations guardiao_000N_*). Este arquivo espelha o que está no banco.
--
-- Migração 0004: motor de regras de alerta (em `guardiao`)
--
-- Cada função implementa uma regra. Todas retornam o número de alertas gerados.
-- A Edge Function motor_alertas chama estas funções em sequência a cada hora.
--
-- Idempotência: garantida por índices UNIQUE parciais em alerta_gerado
-- (ver 0003) combinados com `on conflict do nothing`. O `not exists` sozinho
-- não bastava: quando N áreas protegidas casam com o mesmo evento na mesma
-- execução, todas as N linhas passam pelo teste na mesma snapshot.
--
-- Segurança: todas são SECURITY DEFINER, portanto (a) fixam search_path para
-- impedir sequestro de resolução de nomes e (b) têm EXECUTE revogado de
-- PUBLIC no fim do arquivo (o schema guardiao dá usage a anon na 0005) —
-- sem isso a anon key, pública por definição, poderia escrever em
-- alerta_gerado via /rest/v1/rpc/.

set search_path = guardiao, extensions, public;

-- =========================================================================
-- Regra 1: FOCO_EM_UC_INTEGRAL
-- Foco de calor dentro de Unidade de Conservação de Proteção Integral → CRITICA
-- =========================================================================
create or replace function regra_foco_em_uc_integral(janela_horas int default 3)
returns int
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $$
declare
  qtd int;
begin
  with novos as (
    insert into alerta_gerado (tipo, prioridade, gatilho, foco_id, area_id, geom, municipio_ibge, uf)
    select
      'FOCO_EM_UC_INTEGRAL',
      'CRITICA',
      jsonb_build_object(
        'uc_nome', ap.nome,
        'uc_categoria', ap.categoria,
        'satelite', f.satelite,
        'data_hora_foco', f.data_hora
      ),
      f.id,
      ap.id,
      f.geom,
      f.municipio_ibge,
      f.uf
    from foco_calor f
    join area_protegida ap
      on ap.tipo = 'UC_INTEGRAL'
     and st_intersects(ap.geom, f.geom)
    where f.data_hora > now() - make_interval(hours => janela_horas)
    on conflict do nothing
    returning 1
  )
  select count(*) into qtd from novos;

  return qtd;
end;
$$;

-- =========================================================================
-- Regra 2: FOCO_PROXIMO_TI
-- Foco a menos de 5 km de Terra Indígena Regularizada ou Homologada → ALTA
-- =========================================================================
create or replace function regra_foco_proximo_ti(
  janela_horas int default 3,
  raio_metros int default 5000
)
returns int
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $$
declare
  qtd int;
begin
  with novos as (
    insert into alerta_gerado (tipo, prioridade, gatilho, foco_id, area_id, geom, municipio_ibge, uf)
    select
      'FOCO_PROXIMO_TI',
      case
        when st_intersects(ap.geom, f.geom) then 'CRITICA'
        else 'ALTA'
      end,
      jsonb_build_object(
        'ti_nome', ap.nome,
        'ti_fase', ap.fase,
        'etnia', ap.etnia,
        'distancia_m', round(st_distance(ap.geom::geography, f.geom::geography)::numeric, 0),
        'satelite', f.satelite,
        'data_hora_foco', f.data_hora
      ),
      f.id,
      ap.id,
      f.geom,
      f.municipio_ibge,
      f.uf
    from foco_calor f
    join area_protegida ap
      on ap.tipo = 'TI'
     and ap.fase in ('Regularizada', 'Homologada')
     and st_dwithin(ap.geom::geography, f.geom::geography, raio_metros)
    where f.data_hora > now() - make_interval(hours => janela_horas)
    on conflict do nothing
    returning 1
  )
  select count(*) into qtd from novos;

  return qtd;
end;
$$;

-- =========================================================================
-- Regra 3: REINCIDENCIA_H3
-- Hexágono H3 res 8 com 3+ focos em 30 dias → ALTA
-- Um alerta por hexágono por semana (evita spam).
-- =========================================================================
create or replace function regra_reincidencia_h3()
returns int
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $$
declare
  qtd int;
begin
  with candidatos as (
    select
      f.h3_res8,
      count(*) as total_focos,
      max(f.data_hora) as ultimo,
      -- Centroide = centro do aglomerado real de focos (st_collect);
      -- a extensão h3-pg não existe neste banco e o cálculo H3 mora na
      -- ingestão (h3_res8 é text).
      st_centroid(st_collect(f.geom)) as centroide,
      mode() within group (order by f.municipio_ibge) as municipio_ibge,
      mode() within group (order by f.uf) as uf
    from foco_calor f
    where f.data_hora > now() - interval '30 days'
    group by f.h3_res8
    having count(*) >= 3
  ),
  novos as (
    insert into alerta_gerado (tipo, prioridade, gatilho, geom, municipio_ibge, uf)
    select
      'REINCIDENCIA_H3',
      'ALTA',
      jsonb_build_object(
        'h3_index', c.h3_res8,
        'total_focos_30d', c.total_focos,
        'ultimo_foco', c.ultimo
      ),
      c.centroide,
      c.municipio_ibge,
      c.uf
    from candidatos c
    where not exists (
      select 1 from alerta_gerado ag
      where ag.tipo = 'REINCIDENCIA_H3'
        and (ag.gatilho->>'h3_index') = c.h3_res8
        and ag.criado_em > now() - interval '7 days'
    )
    returning 1
  )
  select count(*) into qtd from novos;

  return qtd;
end;
$$;

-- =========================================================================
-- Regra 4: DESMAT_EM_TI
-- Polígono DETER sobreposto a Terra Indígena → CRITICA
-- =========================================================================
create or replace function regra_desmat_em_ti(janela_dias int default 7)
returns int
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $$
declare
  qtd int;
begin
  with sobreposicao as (
    select
      d.id            as desmat_id,
      d.origem,
      d.area_ha,
      d.data_alerta,
      d.municipio_ibge,
      d.uf,
      ap.id           as area_id,
      ap.nome         as ti_nome,
      ap.fase         as ti_fase,
      ap.etnia,
      st_intersection(d.geom, ap.geom) as recorte
    from alerta_desmatamento d
    join area_protegida ap
      on ap.tipo = 'TI'
     -- mesmo recorte de fase da regra 2: Homologada e Regularizada são as
     -- fases de maior proteção jurídica (ver docs/DATA_SOURCES.md §3)
     and ap.fase in ('Regularizada', 'Homologada')
     and st_intersects(d.geom, ap.geom)
    where d.data_alerta > current_date - janela_dias
  ),
  novos as (
    insert into alerta_gerado (tipo, prioridade, gatilho, desmat_id, area_id, geom, municipio_ibge, uf)
    select
      'DESMAT_EM_TI',
      'CRITICA',
      jsonb_build_object(
        'ti_nome', s.ti_nome,
        'ti_fase', s.ti_fase,
        'etnia', s.etnia,
        'origem_alerta', s.origem,
        'area_ha', s.area_ha,
        'data_alerta', s.data_alerta
      ),
      s.desmat_id,
      s.area_id,
      st_centroid(s.recorte),
      s.municipio_ibge,
      s.uf
    from sobreposicao s
    -- interseção que é só toque de fronteira produz geometria vazia ou
    -- degenerada; st_centroid devolveria POINT EMPTY, que quebra o GeoJSON
    where not st_isempty(s.recorte)
      and st_dimension(s.recorte) = 2
    on conflict do nothing
    returning 1
  )
  select count(*) into qtd from novos;

  return qtd;
end;
$$;

-- =========================================================================
-- Orquestrador — chamado pela Edge Function
-- =========================================================================
-- NÃO faz REFRESH MATERIALIZED VIEW CONCURRENTLY: o PostgreSQL executa
-- PreventInTransactionBlock() nesse comando, e o corpo de uma função é sempre
-- um bloco de transação, então a chamada abortava com
--   ERROR: REFRESH MATERIALIZED VIEW CONCURRENTLY cannot be executed from a function
-- levando a transação inteira (e os quatro INSERTs) a rollback.
-- O refresh das MVs é agendado separadamente no pg_cron, onde o comando roda
-- em nível superior. Ver docs/DEPLOYMENT.md §8.
create or replace function executar_todas_regras()
returns jsonb
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $$
declare
  r1 int; r2 int; r3 int; r4 int;
  inicio timestamptz := clock_timestamp();
begin
  r1 := regra_foco_em_uc_integral(3);
  r2 := regra_foco_proximo_ti(3, 5000);
  r3 := regra_reincidencia_h3();
  r4 := regra_desmat_em_ti(7);

  return jsonb_build_object(
    'foco_em_uc_integral', r1,
    'foco_proximo_ti', r2,
    'reincidencia_h3', r3,
    'desmat_em_ti', r4,
    'total', r1 + r2 + r3 + r4,
    -- extract(milliseconds from ...) devolve só o campo de segundos × 1000
    -- e satura em 60000; epoch é o valor total do intervalo.
    'duracao_ms', round(extract(epoch from clock_timestamp() - inicio)::numeric * 1000, 1)
  );
end;
$$;

-- =========================================================================
-- Restrição de execução
-- =========================================================================
-- O PostgreSQL concede EXECUTE a PUBLIC por padrão. Combinado com o
-- `grant usage on schema public to anon` da migração 0005, isso exporia
-- estas funções SECURITY DEFINER como RPC do PostgREST a qualquer portador
-- da anon key, que é pública por definição.
revoke execute on function regra_foco_em_uc_integral(int) from public;
revoke execute on function regra_foco_proximo_ti(int, int) from public;
revoke execute on function regra_reincidencia_h3() from public;
revoke execute on function regra_desmat_em_ti(int) from public;
revoke execute on function executar_todas_regras() from public;

grant execute on function executar_todas_regras() to service_role;
