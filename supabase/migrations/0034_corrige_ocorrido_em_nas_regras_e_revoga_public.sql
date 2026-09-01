-- Migração corretiva de incidente, 31/08/2026.
--
-- A 0030 tornou alerta_gerado.ocorrido_em NOT NULL e a 0031 ensinou apenas
-- regra_foco_proximo_ti a preenchê-lo. As outras três funções de regra
-- continuaram inserindo sem a coluna. O defeito ficou latente de 27 a 30/08
-- porque não havia foco novo entrando; a ingestão de 2.981 focos em 31/08
-- 19:42 UTC criou o primeiro candidato de reincidência (célula 8880011535fffff,
-- MA) e o guardiao_motor_sql passou a falhar em TODA execução horária a partir
-- de 31/08 20:05 UTC — com rollback total de executar_todas_regras(), inclusive
-- dos alertas de proximidade válidos da mesma transação.
--
-- Duas correções na mesma migração, porque nasceram do mesmo par 0030/0031:
--
-- 1. As três funções que faltavam passam a gravar procedência completa
--    (origem, ocorrido_em, motor_versao, regra_params), no padrão da @v2 de
--    regra_foco_proximo_ti. O ocorrido_em de cada uma é o instante do evento
--    no mundo: data_hora do foco (UC integral), max(data_hora) do aglomerado
--    (reincidência), data_alerta do DETER (desmatamento).
--
-- 2. O overload regra_foco_proximo_ti(timestamptz, timestamptz, integer, text)
--    nasceu na 0031 com o EXECUTE default de CREATE FUNCTION — PUBLIC. É
--    SECURITY DEFINER e INSERE em alerta_gerado: qualquer portador da anon key
--    podia fabricar alerta via /rest/v1/rpc/ com janela e origem arbitrárias
--    (achado do advisor anon_security_definer_function_executable, 31/08). O
--    revoke fecha a porta; o grant a service_role da 0031 permanece.

set search_path = guardiao, extensions, public;

-- ---------------------------------------------------------------------------
-- 1. Reincidência: 3+ focos na mesma célula H3 res8 em 30 dias, supressão de
--    7 dias por célula. Mesma semântica da 0004; muda só a procedência.
create or replace function guardiao.regra_reincidencia_h3() returns integer
language plpgsql
security definer
set search_path to 'guardiao', 'extensions', 'pg_temp'
as $$
declare
  qtd int;
begin
  with candidatos as (
    select
      f.h3_res8,
      count(*) as total_focos,
      max(f.data_hora) as ultimo,
      st_centroid(st_collect(f.geom)) as centroide,
      mode() within group (order by f.municipio_ibge) as municipio_ibge,
      mode() within group (order by f.uf) as uf
    from foco_calor f
    where f.data_hora > now() - interval '30 days'
    group by f.h3_res8
    having count(*) >= 3
  ),
  novos as (
    insert into alerta_gerado (
      tipo, prioridade, gatilho, geom, municipio_ibge, uf,
      origem, ocorrido_em, motor_versao, regra_params
    )
    select
      'REINCIDENCIA_H3',
      'ALTA',
      jsonb_build_object(
        'h3_index', c.h3_res8,
        'total_focos_30d', c.total_focos,
        'ultimo_foco', c.ultimo
      ),
      c.centroide, c.municipio_ibge, c.uf,
      -- origem sempre explícita: o default da coluna protege produção, mas
      -- confiar nele marcaria linha retroativa como tempo real.
      'TEMPO_REAL',
      c.ultimo,
      'regra_reincidencia_h3@v2',
      jsonb_build_object('janela_dias', 30, 'minimo_focos', 3, 'supressao_dias', 7)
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

comment on function guardiao.regra_reincidencia_h3() is
  'Reincidência: 3+ focos na mesma célula H3 res8 em 30 dias, supressão de 7 '
  'dias por célula. @v2 grava procedência (0034): ocorrido_em = max(data_hora) '
  'do aglomerado.';

-- ---------------------------------------------------------------------------
-- 2. UC integral: dormente (não há UC ingerida), mas era uma bomba armada
--    para o dia da ingestão do ICMBio — inseriria sem ocorrido_em e derrubaria
--    o motor de novo, do mesmo jeito.
create or replace function guardiao.regra_foco_em_uc_integral(
  janela_horas integer default 3
) returns integer
language plpgsql
security definer
set search_path to 'guardiao', 'extensions', 'pg_temp'
as $$
declare
  qtd int;
begin
  with novos as (
    insert into alerta_gerado (
      tipo, prioridade, gatilho, foco_id, area_id, geom, municipio_ibge, uf,
      origem, ocorrido_em, motor_versao, regra_params
    )
    select
      'FOCO_EM_UC_INTEGRAL',
      'CRITICA',
      jsonb_build_object(
        'uc_nome', ap.nome,
        'uc_categoria', ap.categoria,
        'satelite', f.satelite,
        'data_hora_foco', f.data_hora
      ),
      f.id, ap.id, f.geom, f.municipio_ibge, f.uf,
      'TEMPO_REAL',
      f.data_hora,
      'regra_foco_em_uc_integral@v2',
      jsonb_build_object('janela_horas', janela_horas)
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

comment on function guardiao.regra_foco_em_uc_integral(integer) is
  'Foco dentro de UC de proteção integral. Dormente até a ingestão do ICMBio. '
  '@v2 grava procedência (0034): ocorrido_em = data_hora do foco.';

-- ---------------------------------------------------------------------------
-- 3. Desmatamento em TI: dormente (DETER não ingerido), mesma bomba armada.
create or replace function guardiao.regra_desmat_em_ti(
  janela_dias integer default 7
) returns integer
language plpgsql
security definer
set search_path to 'guardiao', 'extensions', 'pg_temp'
as $$
declare
  qtd int;
begin
  with sobreposicao as (
    select
      d.id as desmat_id, d.origem, d.area_ha, d.data_alerta, d.municipio_ibge, d.uf,
      ap.id as area_id, ap.nome as ti_nome, ap.fase as ti_fase, ap.etnia,
      st_intersection(d.geom, ap.geom) as recorte
    from alerta_desmatamento d
    join area_protegida ap
      on ap.tipo = 'TI'
     and ap.fase in ('Regularizada', 'Homologada')
     and st_intersects(d.geom, ap.geom)
    where d.data_alerta > current_date - janela_dias
  ),
  novos as (
    insert into alerta_gerado (
      tipo, prioridade, gatilho, desmat_id, area_id, geom, municipio_ibge, uf,
      origem, ocorrido_em, motor_versao, regra_params
    )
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
      s.desmat_id, s.area_id, st_centroid(s.recorte), s.municipio_ibge, s.uf,
      'TEMPO_REAL',
      s.data_alerta,
      'regra_desmat_em_ti@v2',
      jsonb_build_object('janela_dias', janela_dias)
    from sobreposicao s
    where not st_isempty(s.recorte)
      and st_dimension(s.recorte) = 2
    on conflict do nothing
    returning 1
  )
  select count(*) into qtd from novos;
  return qtd;
end;
$$;

comment on function guardiao.regra_desmat_em_ti(integer) is
  'Sobreposição DETER × TI. Dormente até a ingestão do TerraBrasilis. '
  '@v2 grava procedência (0034): ocorrido_em = data_alerta do DETER.';

-- ---------------------------------------------------------------------------
-- 4. Fecha o EXECUTE público do overload da 0031. anon e authenticated nunca
--    tiveram grant explícito; o revoke deles é cinto e suspensório.
revoke execute on function guardiao.regra_foco_proximo_ti(timestamptz, timestamptz, integer, text)
  from public, anon, authenticated;
