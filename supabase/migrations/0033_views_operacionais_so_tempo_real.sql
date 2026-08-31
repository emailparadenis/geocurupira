-- Sprint Retrospectiva/Procedência — correção de regressão detectada em teste.
--
-- O backfill do Bloco C gravou 14.125 alertas reconstruídos com criado_em de
-- hoje. As views operacionais, criadas quando só existia TEMPO_REAL, filtram
-- por criado_em e passaram a servir dado retroativo como se fosse corrente:
--
--   vw_alertas_geojson  — a API pública aberta passou a devolver 14 mil
--                         alertas nas "últimas 24 horas". É o pior caso: essa
--                         é a entrega de dado aberto que o edital valoriza.
--   vw_kpi_cobertura    — contadores de TIs com alerta e totais inflados.
--   vw_ufs_alertas      — contagem por UF do filtro do painel inflada.
--
-- Correção: a superfície OPERACIONAL enxerga apenas origem='TEMPO_REAL'. O
-- volume reconstruído vive nas views vw_retrospectiva_* (0032), onde está
-- devidamente enquadrado e rotulado. Nada é apagado; muda só o recorte.
--
-- Definições preservadas byte a byte, com a adição de um único predicado.

set search_path = guardiao, extensions, public;

create or replace view guardiao.vw_alertas_geojson
with (security_invoker = on) as
 SELECT jsonb_build_object('type', 'FeatureCollection', 'features', COALESCE(jsonb_agg(feature), '[]'::jsonb)) AS geojson
   FROM ( SELECT jsonb_build_object('type', 'Feature', 'id', alerta_gerado.id, 'geometry', st_asgeojson(alerta_gerado.geom)::jsonb, 'properties', jsonb_build_object('tipo', alerta_gerado.tipo, 'prioridade', alerta_gerado.prioridade, 'municipio_ibge', alerta_gerado.municipio_ibge, 'uf', alerta_gerado.uf, 'criado_em', alerta_gerado.criado_em, 'gatilho', alerta_gerado.gatilho)) AS feature
           FROM guardiao.alerta_gerado
          WHERE alerta_gerado.criado_em > (now() - '24:00:00'::interval)
            AND alerta_gerado.origem = 'TEMPO_REAL'
            AND alerta_gerado.geom IS NOT NULL) t;

create or replace view guardiao.vw_kpi_cobertura
with (security_invoker = on) as
 SELECT ( SELECT count(*) AS count
           FROM guardiao.area_protegida
          WHERE area_protegida.tipo = 'TI'::text) AS tis_na_base,
    ( SELECT count(*) AS count
           FROM guardiao.area_protegida
          WHERE area_protegida.tipo = 'TI'::text AND (area_protegida.fase = ANY (ARRAY['Regularizada'::text, 'Homologada'::text]))) AS tis_cobertas_pela_regra,
    ( SELECT count(DISTINCT alerta_gerado.gatilho ->> 'ti_nome'::text) AS count
           FROM guardiao.alerta_gerado
          WHERE alerta_gerado.tipo = 'FOCO_PROXIMO_TI'::text AND alerta_gerado.origem = 'TEMPO_REAL'::text) AS tis_com_alerta,
    ( SELECT count(DISTINCT alerta_gerado.gatilho ->> 'ti_nome'::text) AS count
           FROM guardiao.alerta_gerado
          WHERE alerta_gerado.tipo = 'FOCO_PROXIMO_TI'::text AND alerta_gerado.prioridade = 'CRITICA'::text AND alerta_gerado.origem = 'TEMPO_REAL'::text) AS tis_com_fogo_dentro,
    ( SELECT count(*) AS count
           FROM guardiao.alerta_gerado
          WHERE alerta_gerado.tipo = 'FOCO_PROXIMO_TI'::text AND alerta_gerado.origem = 'TEMPO_REAL'::text) AS alertas_ti,
    ( SELECT count(*) AS count
           FROM guardiao.alerta_gerado
          WHERE alerta_gerado.tipo = 'REINCIDENCIA_H3'::text AND alerta_gerado.origem = 'TEMPO_REAL'::text) AS alertas_reincidencia,
    ( SELECT count(*) AS count
           FROM guardiao.alerta_gerado
          WHERE alerta_gerado.origem = 'TEMPO_REAL'::text) AS alertas_total;

create or replace view guardiao.vw_ufs_alertas
with (security_invoker = true) as
 SELECT uf,
    count(*) AS alertas
   FROM guardiao.alerta_gerado
  WHERE uf IS NOT NULL
    AND origem = 'TEMPO_REAL'
  GROUP BY uf
  ORDER BY uf;

comment on view guardiao.vw_alertas_geojson is
  'API pública de alertas das últimas 24h. Recorte OPERACIONAL: só origem '
  'TEMPO_REAL. O acervo reconstruído está em vw_retrospectiva_*.';