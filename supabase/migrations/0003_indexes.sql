-- APLICADA em 2026-08-24 no projeto Supabase `ordemcronologica`
-- (akrpeobnleeearqfgwew), schema dedicado `guardiao`, via MCP
-- (migrations guardiao_000N_*). Este arquivo espelha o que está no banco.
--
-- Migração 0003: índices e views (em `guardiao`)
--
-- Índices GiST em todas as colunas geométricas são obrigatórios para viabilizar
-- ST_DWithin, ST_Intersects e ST_Contains em milissegundos, mesmo com milhões
-- de registros. Índices B-tree adicionais aceleram filtros temporais e de
-- prioridade nas queries do painel público.

set search_path = guardiao, extensions, public;

-- Focos de calor
create index if not exists idx_foco_geom
  on foco_calor using gist (geom);

create index if not exists idx_foco_data
  on foco_calor (data_hora desc);

create index if not exists idx_foco_h3
  on foco_calor (h3_res8);

create index if not exists idx_foco_municipio
  on foco_calor (municipio_ibge, data_hora desc);

-- Alertas de desmatamento
create index if not exists idx_desmat_geom
  on alerta_desmatamento using gist (geom);

create index if not exists idx_desmat_data
  on alerta_desmatamento (data_alerta desc);

-- Autos de infração
create index if not exists idx_auto_geom
  on auto_infracao_ibama using gist (geom)
  where geom is not null;

create index if not exists idx_auto_data
  on auto_infracao_ibama (data_auto desc);

create index if not exists idx_auto_municipio
  on auto_infracao_ibama (municipio_ibge);

create index if not exists idx_auto_autuado
  on auto_infracao_ibama (autuado_cpfcnpj)
  where autuado_cpfcnpj is not null;

-- Áreas protegidas
create index if not exists idx_area_geom
  on area_protegida using gist (geom);

create index if not exists idx_area_tipo_fase
  on area_protegida (tipo, fase);

-- Comunidades
create index if not exists idx_comunidade_geom
  on comunidade using gist (geom)
  where aceita_alertas = true;

-- Alertas gerados
create index if not exists idx_alerta_gerado_geom
  on alerta_gerado using gist (geom)
  where geom is not null;

-- Unicidade por regra. Regras 1, 2 e 4 identificam o alerta pelo par
-- (evento, área protegida); REINCIDENCIA_H3 não tem foco_id/desmat_id e é
-- deduplicada por janela de 7 dias dentro da própria função.
create unique index if not exists uq_alerta_foco_area
  on alerta_gerado (tipo, foco_id, area_id)
  where foco_id is not null;

create unique index if not exists uq_alerta_desmat_area
  on alerta_gerado (tipo, desmat_id, area_id)
  where desmat_id is not null;

-- Dedup de REINCIDENCIA_H3 por hexágono (a função filtra por gatilho->>'h3_index')
create index if not exists idx_alerta_gerado_h3
  on alerta_gerado ((gatilho->>'h3_index'), criado_em desc)
  where tipo = 'REINCIDENCIA_H3';

create index if not exists idx_alerta_gerado_criado
  on alerta_gerado (criado_em desc);

create index if not exists idx_alerta_gerado_prioridade
  on alerta_gerado (prioridade, criado_em desc);

create index if not exists idx_alerta_gerado_municipio
  on alerta_gerado (municipio_ibge, criado_em desc);

-- Notificações
create index if not exists idx_notif_alerta
  on notificacao (alerta_id);

create index if not exists idx_notif_status
  on notificacao (status, criado_em desc);

-- Municípios IBGE
create index if not exists idx_mun_geom
  on municipio_ibge using gist (geom);

create index if not exists idx_mun_uf
  on municipio_ibge (uf);

-- =========================================================================
-- Views materializadas para o painel público
-- =========================================================================

-- Ranking de municípios com mais focos nos últimos 30 dias
create materialized view if not exists mv_focos_municipio_30d as
select
  f.municipio_ibge,
  m.nome as municipio_nome,
  m.uf,
  count(*) as total_focos,
  count(distinct f.h3_res8) as hexagonos_afetados,
  max(f.data_hora) as ultimo_foco
from foco_calor f
left join municipio_ibge m on m.codigo_ibge = f.municipio_ibge
where f.data_hora > now() - interval '30 days'
  and f.municipio_ibge is not null
group by f.municipio_ibge, m.nome, m.uf;

create unique index if not exists idx_mv_focos_mun on mv_focos_municipio_30d (municipio_ibge);

-- Reincidência: hexágonos com 3+ focos em 30 dias.
-- Centroide = centro do aglomerado real de focos (st_collect), já que
-- h3_cell_to_geometry não existe sem a extensão h3-pg.
create materialized view if not exists mv_reincidencia_h3_30d as
select
  h3_res8,
  count(*) as total_focos,
  min(data_hora) as primeiro_foco,
  max(data_hora) as ultimo_foco,
  st_centroid(st_collect(geom)) as centroide
from foco_calor
where data_hora > now() - interval '30 days'
group by h3_res8
having count(*) >= 3;

create unique index if not exists idx_mv_reinc_h3 on mv_reincidencia_h3_30d (h3_res8);

-- Alertas ativos das últimas 24h em GeoJSON, para API pública
create or replace view vw_alertas_geojson as
select
  jsonb_build_object(
    'type', 'FeatureCollection',
    'features', coalesce(jsonb_agg(feature), '[]'::jsonb)
  ) as geojson
from (
  select jsonb_build_object(
    'type', 'Feature',
    'id', id,
    'geometry', st_asgeojson(geom)::jsonb,
    'properties', jsonb_build_object(
      'tipo', tipo,
      'prioridade', prioridade,
      'municipio_ibge', municipio_ibge,
      'uf', uf,
      'criado_em', criado_em,
      'gatilho', gatilho
    )
  ) as feature
  from alerta_gerado
  where criado_em > now() - interval '24 hours'
    and geom is not null
) t;
