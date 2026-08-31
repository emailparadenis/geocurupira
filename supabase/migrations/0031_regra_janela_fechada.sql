-- Sprint Retrospectiva/Procedência, Bloco B.
--
-- `regra_foco_proximo_ti` ancorava a janela em now(), o que impede retroagir
-- com semântica correta. A regra avalia cada par (foco, área) de forma
-- INDEPENDENTE, sem estado entre execuções: uma execução com janela fechada
-- [ini, fim) produz exatamente o mesmo conjunto que as execuções horárias
-- produziriam naquele intervalo. Isso é equivalência, não aproximação — e é o
-- que sustenta a legitimidade metodológica da retrospectiva.
--
-- A assinatura antiga vira invólucro e continua sendo chamada por
-- executar_todas_regras() como regra_foco_proximo_ti(24, 5000), posicional,
-- sem nenhuma alteração no pg_cron nem na Edge Function.
--
-- REINCIDENCIA_H3 fica deliberadamente de fora: agrega focos numa janela móvel
-- de 30 dias ancorada em now() e NÃO é temporalmente decomponível — o acervo
-- foi ingerido em dois lotes de agosto/2026, então reconstruí-la produziria um
-- número que parece histórico e não é. Limitação declarada, não escondida.

set search_path = guardiao, extensions, public;

-- ---------------------------------------------------------------------------
-- 1. Versão de janela fechada, com procedência gravada na linha.
create or replace function guardiao.regra_foco_proximo_ti(
  p_ini        timestamptz,
  p_fim        timestamptz,
  raio_metros  integer default 5000,
  p_origem     text    default 'TEMPO_REAL'
) returns integer
language plpgsql
security definer
set search_path to 'guardiao', 'extensions', 'pg_temp'
as $$
declare
  qtd int;
begin
  if p_origem not in ('TEMPO_REAL', 'RETROSPECTIVA') then
    raise exception 'origem inválida: %', p_origem;
  end if;

  with novos as (
    insert into alerta_gerado (
      tipo, prioridade, gatilho, foco_id, area_id, geom, municipio_ibge, uf,
      origem, ocorrido_em, motor_versao, regra_params
    )
    select
      'FOCO_PROXIMO_TI',
      case when st_intersects(ap.geom, f.geom) then 'CRITICA' else 'ALTA' end,
      jsonb_build_object(
        'ti_nome', ap.nome,
        'ti_fase', ap.fase,
        'etnia', ap.etnia,
        'distancia_m', round(st_distance(ap.geom::geography, f.geom::geography)::numeric, 0),
        'satelite', f.satelite,
        'data_hora_foco', f.data_hora,
        -- Linhagem: hoje nulos no acervo histórico; o Bloco E os preenche.
        -- A interface declara a lacuna em vez de exibir traço mudo.
        'h3_res8', f.h3_res8,
        'foco_fonte_arquivo', f.fonte_arquivo,
        'foco_ingest_at', f.ingest_at,
        'ti_fonte', ap.fonte,
        'ti_atualizado_em', ap.atualizado_em
      ),
      f.id, ap.id, f.geom, f.municipio_ibge, f.uf,
      -- origem sempre explícita: o default da coluna protege produção, mas
      -- confiar nele marcaria linha retroativa como tempo real.
      p_origem,
      f.data_hora,
      'regra_foco_proximo_ti@v2',
      jsonb_build_object('raio_metros', raio_metros, 'janela_ini', p_ini, 'janela_fim', p_fim)
    from foco_calor f
    join area_protegida ap
      on ap.tipo = 'TI'
     and ap.fase in ('Regularizada', 'Homologada')
     and st_dwithin(ap.geom::geography, f.geom::geography, raio_metros)
    where f.data_hora >= p_ini
      and f.data_hora <  p_fim
    on conflict do nothing
    returning 1
  )
  select count(*) into qtd from novos;
  return qtd;
end;
$$;

comment on function guardiao.regra_foco_proximo_ti(timestamptz, timestamptz, integer, text) is
  'Regra de proximidade com janela FECHADA [p_ini, p_fim). Base da retrospectiva: '
  'cada par (foco, área) é avaliado sem estado entre execuções, então a janela '
  'fechada equivale às execuções horárias do mesmo intervalo.';

-- ---------------------------------------------------------------------------
-- 2. Invólucro: preserva a assinatura que executar_todas_regras() já chama.
create or replace function guardiao.regra_foco_proximo_ti(
  janela_horas integer default 3,
  raio_metros  integer default 5000
) returns integer
language sql
security definer
set search_path to 'guardiao', 'extensions', 'pg_temp'
as $$
  select guardiao.regra_foco_proximo_ti(
    now() - make_interval(hours => janela_horas),
    now(),
    raio_metros,
    'TEMPO_REAL'
  );
$$;

comment on function guardiao.regra_foco_proximo_ti(integer, integer) is
  'Invólucro de compatibilidade: janela móvel ancorada em now(), origem '
  'TEMPO_REAL. Continua sendo o caminho de produção (pg_cron/Edge Function).';

grant execute on function guardiao.regra_foco_proximo_ti(timestamptz, timestamptz, integer, text) to service_role;
grant execute on function guardiao.regra_foco_proximo_ti(integer, integer) to service_role;