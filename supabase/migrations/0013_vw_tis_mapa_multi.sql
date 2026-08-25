-- APLICADA em 2026-08-25 (guardiao_0013_vw_tis_mapa_multi). Espelho do banco.
--
-- Parecer do Agente A (Sprint 4), ressalva 2: st_simplifypreservetopology
-- pode degradar MultiPolygon de parte única para Polygon (598 Polygon + 66
-- MultiPolygon observados). st_multi normaliza: geojson é SEMPRE MultiPolygon
-- (validado pós-migração: 664/664).

set search_path = guardiao, extensions, public;

create or replace view vw_tis_mapa
with (security_invoker = true) as
select
  id,
  nome,
  fase,
  etnia,
  area_km2,
  st_asgeojson(st_multi(st_simplifypreservetopology(geom, 0.005)), 5)::jsonb as geojson,
  st_xmin(geom) as bbox_oeste,
  st_ymin(geom) as bbox_sul,
  st_xmax(geom) as bbox_leste,
  st_ymax(geom) as bbox_norte
from area_protegida
where tipo = 'TI';

grant select on vw_tis_mapa to anon, authenticated, service_role;
