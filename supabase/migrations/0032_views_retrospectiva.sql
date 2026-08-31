-- Sprint Retrospectiva/Procedência, Bloco D.
--
-- Views comuns, não materializadas: dezenas de milhares de linhas, os índices
-- de ocorrido_em e (origem, tipo) dão conta, e materializada traria o problema
-- já documentado de REFRESH CONCURRENTLY não poder rodar dentro de função.
--
-- security_invoker=on em todas, seguindo o precedente de vw_kpi_serie: a view
-- respeita os grants de quem chama, não os do dono.
--
-- NOMENCLATURA DELIBERADA: não existe coluna "razao_silencio". A distância
-- entre o que o acervo sustentava (14.483) e o que o motor emitiu (510) NÃO
-- prova omissão de ninguém — o motor entrou no ar em 25/08/2026. Por isso a
-- view expõe `motor_no_ar_desde` ao lado da razão: quem consumir o dado recebe
-- junto o fato que impede a leitura acusatória.

set search_path = guardiao, extensions, public;

-- ---------------------------------------------------------------------------
-- 1. KPI: uma linha com o retrato inteiro.
create or replace view guardiao.vw_retrospectiva_kpi
with (security_invoker = on) as
select
  count(*)::int                                                  as total,
  count(*) filter (where a.prioridade = 'CRITICA')::int          as criticas,
  count(*) filter (where a.origem = 'TEMPO_REAL')::int           as emitidos_tempo_real,
  count(*) filter (where a.origem = 'RETROSPECTIVA')::int        as reconstruidos,
  round(
    count(*)::numeric
    / nullif(count(*) filter (where a.origem = 'TEMPO_REAL'), 0),
  1)                                                             as razao_acervo_emitido,
  min(a.ocorrido_em)                                             as cobertura_ini,
  max(a.ocorrido_em)                                             as cobertura_fim,
  (select min(criado_em) from guardiao.alerta_gerado
    where origem = 'TEMPO_REAL')                                 as motor_no_ar_desde,
  count(distinct a.area_id)::int                                 as tis_atingidas,
  (select count(*) from guardiao.foco_calor)::int                as focos_avaliados
from guardiao.alerta_gerado a
where a.tipo = 'FOCO_PROXIMO_TI';

comment on view guardiao.vw_retrospectiva_kpi is
  'Retrato único da retrospectiva de FOCO_PROXIMO_TI. `razao_acervo_emitido` é '
  'total/emitidos; leia sempre junto de `motor_no_ar_desde`, que é a razão pela '
  'qual a diferença existe.';

-- ---------------------------------------------------------------------------
-- 2. Série mensal, plotada em ocorrido_em (nunca criado_em).
create or replace view guardiao.vw_retrospectiva_mensal
with (security_invoker = on) as
select
  date_trunc('month', a.ocorrido_em)                       as mes,
  a.tipo,
  count(*)::int                                            as total,
  count(*) filter (where a.prioridade = 'CRITICA')::int    as criticas,
  count(*) filter (where a.origem = 'TEMPO_REAL')::int     as emitidos_tempo_real,
  count(*) filter (where a.origem = 'RETROSPECTIVA')::int  as reconstruidos,
  count(distinct a.foco_id)::int                           as focos_distintos,
  count(distinct a.area_id)::int                           as tis_atingidas
from guardiao.alerta_gerado a
group by 1, 2;

comment on view guardiao.vw_retrospectiva_mensal is
  'Série mensal por ocorrido_em. A diferença entre `total` e '
  '`emitidos_tempo_real` é o achado visual da página de retrospectiva.';

-- ---------------------------------------------------------------------------
-- 3. Territórios atingidos. Etnia é informação, não decoração: é ela que
-- transforma um número em população afetada.
create or replace view guardiao.vw_retrospectiva_ti
with (security_invoker = on) as
select
  ap.id                                                    as area_id,
  ap.nome,
  ap.etnia,
  ap.fase,
  ap.area_km2,
  string_agg(distinct a.uf, '/' order by a.uf)             as ufs,
  count(*)::int                                            as total,
  count(*) filter (where a.prioridade = 'CRITICA')::int    as criticas,
  count(*) filter (where a.origem = 'TEMPO_REAL')::int     as emitidos_tempo_real,
  min(a.ocorrido_em)                                       as primeiro_evento,
  max(a.ocorrido_em)                                       as ultimo_evento
from guardiao.alerta_gerado a
join guardiao.area_protegida ap on ap.id = a.area_id
where a.tipo = 'FOCO_PROXIMO_TI'
group by ap.id, ap.nome, ap.etnia, ap.fase, ap.area_km2;

-- ---------------------------------------------------------------------------
-- 4. Procedência: uma linha por alerta com a cadeia de custódia inteira.
-- É o que a rota /alerta/:id renderiza como folha de evidência.
create or replace view guardiao.vw_alerta_procedencia
with (security_invoker = on) as
select
  a.id,
  a.tipo,
  a.prioridade,
  a.origem,
  a.ocorrido_em,
  a.criado_em,
  a.motor_versao,
  a.regra_params,
  a.gatilho,
  a.geom,
  a.uf,
  a.municipio_ibge,
  m.nome                as municipio_nome,
  -- Linhagem do foco: de qual satélite, de qual célula, de qual arquivo,
  -- e quando entrou na base.
  f.satelite            as foco_satelite,
  f.data_hora           as foco_data_hora,
  f.h3_res8             as foco_h3_res8,
  f.fonte_arquivo       as foco_fonte_arquivo,
  f.ingest_at           as foco_ingest_at,
  f.bioma               as foco_bioma,
  -- Linhagem da área: qual polígono, de qual fonte, de quando.
  ap.nome               as ti_nome,
  ap.etnia              as ti_etnia,
  ap.fase               as ti_fase,
  ap.fonte              as ti_fonte,
  ap.atualizado_em      as ti_atualizado_em,
  ap.codigo_fonte       as ti_codigo_fonte
from guardiao.alerta_gerado a
left join guardiao.foco_calor      f  on f.id  = a.foco_id
left join guardiao.area_protegida  ap on ap.id = a.area_id
left join guardiao.municipio_ibge  m  on m.codigo_ibge = a.municipio_ibge;

comment on view guardiao.vw_alerta_procedencia is
  'Cadeia de custódia de um alerta: qual regra sob quais limiares, sobre qual '
  'evidência, quando ocorreu e quando o sistema soube, e de qual arquivo veio o '
  'dado. Nenhuma coluna de contato entra aqui.';

-- ---------------------------------------------------------------------------
-- 5. Leitura pública. Nenhuma destas views toca comunidade, notificacao,
-- inscricao_alerta ou qualquer campo derivado de contato.
grant select on guardiao.vw_retrospectiva_kpi     to anon, authenticated;
grant select on guardiao.vw_retrospectiva_mensal  to anon, authenticated;
grant select on guardiao.vw_retrospectiva_ti      to anon, authenticated;
grant select on guardiao.vw_alerta_procedencia    to anon, authenticated;