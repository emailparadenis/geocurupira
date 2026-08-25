-- APLICADA em 2026-08-25 (guardiao_0012_vw_tis_mapa). Espelho do banco.
-- SUBSTITUIDA pela 0013 (st_multi). Mantida para a trilha de migracoes.
--
-- View de TIs para o mapa: geometria simplificada no servidor
-- (st_simplifypreservetopology 0.005 grau ~ 550 m), payload total medido
-- 0,78 MB / 664 TIs. O frontend nunca carrega os multipoligonos crus.

set search_path = guardiao, extensions, public;

create or replace view vw_tis_mapa
with (security_invoker = true) as
select
  id,
  nome,
  fase,
  etnia,
  area_km2,
  st_asgeojson(st_simplifypreservetopology(geom, 0.005), 5)::jsonb as geojson,
  st_xmin(geom) as bbox_oeste,
  st_ymin(geom) as bbox_sul,
  st_xmax(geom) as bbox_leste,
  st_ymax(geom) as bbox_norte
from area_protegida
where tipo = 'TI';

grant select on vw_tis_mapa to anon, authenticated, service_role;
