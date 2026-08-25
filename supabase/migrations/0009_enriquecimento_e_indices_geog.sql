-- APLICADA em 2026-08-25 (guardiao_0009_enriquecimento_e_indices_geog).
-- Espelho do banco (lacuna de espelhamento corrigida na Sprint 4).
--
-- 1) enriquecer_focos(): preenche municipio_ibge (join espacial, fallback)
--    e uf (backfill pelo cache IBGE). Chamada pelo ingest_inpe.py via RPC.
-- 2) Índices GiST funcionais sobre (geom::geography): sem eles o st_dwithin
--    em geography das regras era varredura sequencial (achado b4).

set search_path = guardiao, extensions, public;

create or replace function guardiao.enriquecer_focos()
returns jsonb
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $$
declare
  q_mun int;
  q_uf  int;
begin
  update foco_calor f
  set municipio_ibge = m.codigo_ibge
  from municipio_ibge m
  where f.municipio_ibge is null
    and st_contains(m.geom, f.geom);
  get diagnostics q_mun = row_count;

  update foco_calor f
  set uf = m.uf
  from municipio_ibge m
  where f.uf is null
    and f.municipio_ibge = m.codigo_ibge;
  get diagnostics q_uf = row_count;

  return jsonb_build_object('municipio_preenchido', q_mun, 'uf_preenchida', q_uf);
end;
$$;

revoke execute on function guardiao.enriquecer_focos() from public;
grant execute on function guardiao.enriquecer_focos() to service_role;

create index if not exists idx_area_geog
  on area_protegida using gist ((geom::geography));

create index if not exists idx_foco_geog
  on foco_calor using gist ((geom::geography));

create index if not exists idx_comunidade_geog
  on comunidade using gist ((geom::geography))
  where aceita_alertas = true;
