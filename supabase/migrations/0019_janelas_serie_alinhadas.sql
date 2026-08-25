-- 0019 — Correcoes do parecer de veracidade (Agente A, 2026-08-25)
--
-- A-ALTA-1 — `focos_12_meses` usava janela MOVEL (`ate - interval '12 months'`,
--            comecando em 2025-08-24 19:36) enquanto `focos_em_ti_12_meses`
--            usava janela de CALENDARIO (comecando em 2025-09-01). Os dois
--            numeros estavam individualmente certos, mas NAO eram divisiveis
--            um pelo outro: o denominador carregava 5.692 focos (25 a 31 de
--            agosto de 2025) que o numerador nao cobria. Um card do tipo
--            "6,3% dos focos do ultimo ano cairam em terra indigena" estaria
--            subestimando. Aqui as duas janelas passam a ser a MESMA, de
--            calendario, e os campos sao renomeados para dizer isso.
--
-- A-BAIXA-9— `date_trunc` sobre `timestamptz` segue o TimeZone da sessao. Hoje
--            nao muda nenhum foco de mes (AQUA_M-T so passa entre 16h e 20h
--            UTC, isto e, 13h-17h em Brasilia), mas e bug latente: se um dia
--            entrar satelite de passagem noturna, as fronteiras de mes passam
--            a divergir em silencio. Fuso fixado explicitamente.

drop view if exists guardiao.vw_kpi_serie;

create view guardiao.vw_kpi_serie as
with corte as (
  select max(data_hora) as ate from guardiao.foco_calor
),
janela as (
  select
    ate,
    date_trunc('month', ate at time zone 'America/Sao_Paulo')
      at time zone 'America/Sao_Paulo'                       as ini_mes,
    date_trunc('month', ate at time zone 'America/Sao_Paulo')
      at time zone 'America/Sao_Paulo' - interval '1 year'   as ini_mes_anterior,
    ate - interval '1 year'                                  as fim_mes_anterior,
    (date_trunc('month', ate at time zone 'America/Sao_Paulo')
      at time zone 'America/Sao_Paulo') - interval '11 months' as ini_12m
  from corte
)
select
  j.ate                     as dados_ate,
  j.ini_mes::date           as periodo_inicio,
  j.ini_12m::date           as janela_12m_inicio,
  (select count(*) from guardiao.foco_calor f
    where f.data_hora >= j.ini_mes and f.data_hora <= j.ate)   as focos_periodo,
  (select count(*) from guardiao.foco_calor f
    where f.data_hora >= j.ini_mes_anterior
      and f.data_hora <= j.fim_mes_anterior)                   as focos_periodo_ano_anterior,
  -- Mesma janela do campo de TI abaixo: agora o percentual entre os dois e
  -- legitimo. Antes nao era, e nenhum card podia divide-los.
  (select count(*) from guardiao.foco_calor f
    where f.data_hora >= j.ini_12m and f.data_hora <= j.ate)   as focos_12_meses_calendario,
  (select coalesce(sum(focos_em_ti), 0) from guardiao.mv_serie_focos_mensal m
    where m.mes >= j.ini_12m::date)                            as focos_em_ti_12_meses_calendario
from janela j;

comment on view guardiao.vw_kpi_serie is
  'Uma linha. Compara o periodo corrente (SEMPRE parcial) com a JANELA EQUIVALENTE do ano anterior — nunca mes parcial contra mes fechado. focos_12_meses_calendario e focos_em_ti_12_meses_calendario usam a MESMA janela de calendario e por isso podem virar percentual. dados_ate diz ate quando ha dado, e o painel precisa exibir isso.';

grant select on guardiao.vw_kpi_serie to anon, authenticated;
