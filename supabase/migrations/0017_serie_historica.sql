-- 0017 — Série histórica de focos (Bloco C, item 6)
--
-- Os cards de vidro do painel exibem número agregado de dado REAL. Nenhuma
-- estimativa, nenhum valor ilustrativo. Toda a agregação mora aqui, no
-- servidor, para que o cliente nunca precise baixar foco_calor.
--
-- Armadilha tratada aqui: o mês corrente está SEMPRE parcial (a última carga
-- vai até a passagem mais recente do satélite). Comparar um agosto parcial
-- com um agosto inteiro do ano anterior produziria uma queda inventada. A
-- comparação interanual usa JANELA EQUIVALENTE: dia 1 até o mesmo dia/hora
-- do ano passado.

-- ---------------------------------------------------------------------------
-- 1. Série mensal, com recorte de focos dentro de terra indígena
-- ---------------------------------------------------------------------------

drop materialized view if exists guardiao.mv_serie_focos_mensal cascade;

create materialized view guardiao.mv_serie_focos_mensal as
select
  date_trunc('month', f.data_hora)::date            as mes,
  count(distinct f.id)                              as focos,
  count(distinct f.id) filter (where a.id is not null) as focos_em_ti,
  min(f.data_hora)                                  as primeiro,
  max(f.data_hora)                                  as ultimo
from guardiao.foco_calor f
left join guardiao.area_protegida a
       on a.tipo = 'TI'
      and st_intersects(a.geom, f.geom)
group by 1;

comment on materialized view guardiao.mv_serie_focos_mensal is
  'Focos por mes e quantos caem dentro de terra indigena. Fonte: INPE, satelite de referencia AQUA_M-T. Base dos cards de serie historica.';

create unique index uq_mv_serie_focos_mensal on guardiao.mv_serie_focos_mensal (mes);

-- ---------------------------------------------------------------------------
-- 2. Série por UF (para o card acompanhar o filtro de UF do painel)
-- ---------------------------------------------------------------------------

drop materialized view if exists guardiao.mv_serie_focos_uf_mensal cascade;

create materialized view guardiao.mv_serie_focos_uf_mensal as
select
  date_trunc('month', data_hora)::date as mes,
  uf,
  count(*)                             as focos
from guardiao.foco_calor
where uf is not null
group by 1, 2;

create unique index uq_mv_serie_focos_uf_mensal
  on guardiao.mv_serie_focos_uf_mensal (mes, uf);

-- ---------------------------------------------------------------------------
-- 3. Comparação interanual honesta (janela equivalente)
-- ---------------------------------------------------------------------------

create or replace view guardiao.vw_kpi_serie as
with corte as (
  select max(data_hora) as ate from guardiao.foco_calor
),
janela as (
  select
    ate,
    date_trunc('month', ate)                        as ini_atual,
    date_trunc('month', ate) - interval '1 year'    as ini_anterior,
    ate - interval '1 year'                         as fim_anterior
  from corte
)
select
  j.ate                                             as dados_ate,
  j.ini_atual::date                                 as periodo_inicio,
  (select count(*) from guardiao.foco_calor f
    where f.data_hora >= j.ini_atual and f.data_hora <= j.ate)      as focos_periodo,
  (select count(*) from guardiao.foco_calor f
    where f.data_hora >= j.ini_anterior and f.data_hora <= j.fim_anterior) as focos_periodo_ano_anterior,
  (select count(*) from guardiao.foco_calor f
    where f.data_hora >= j.ate - interval '12 months')              as focos_12_meses,
  (select coalesce(sum(focos_em_ti), 0) from guardiao.mv_serie_focos_mensal m
    where m.mes >= (date_trunc('month', j.ate) - interval '11 months')::date) as focos_em_ti_12_meses
from janela j;

comment on view guardiao.vw_kpi_serie is
  'Uma linha. Compara o periodo corrente (parcial) com a JANELA EQUIVALENTE do ano anterior — nunca mes parcial contra mes inteiro. dados_ate diz ate quando ha dado, e o painel precisa exibir isso.';

-- ---------------------------------------------------------------------------
-- 4. Leitura pública
-- ---------------------------------------------------------------------------

grant select on guardiao.mv_serie_focos_mensal    to anon, authenticated;
grant select on guardiao.mv_serie_focos_uf_mensal to anon, authenticated;
grant select on guardiao.vw_kpi_serie             to anon, authenticated;
