-- Janela tolerante à latência na regra de proximidade, 31/08/2026.
-- Decisão do autor, registrada em docs/SESSAO_2026-08-31.md §8.1.
--
-- O problema, medido e não teorizado: o AQUA_M-T entra no arquivo do INPE
-- horas depois da passagem, e a janela móvel de 24 h ancorada em data_hora
-- perde PARA SEMPRE qualquer foco que chegue atrasado demais. Na lacuna de
-- ingestão de 27-30/08/2026, 370 pares foco×TI a até 5 km ficaram
-- estruturalmente inalcançáveis — perda do tamanho do acervo inteiro de
-- alertas de proximidade (358) gerado até então.
--
-- A mudança: a versão de PRODUÇÃO (o invólucro de 2 argumentos que o
-- executar_todas_regras() chama) passa a disparar pela CHEGADA do dado —
-- f.ingest_at dentro da janela — com idade máxima declarada de 72 h para o
-- fogo (f.data_hora). Para o destinatário, fogo de 30 h perto de TI ainda é
-- acionável; alerta nenhum não é. A honestidade fica na linha: ocorrido_em
-- segue sendo o instante do fogo, criado_em o da detecção pela base, e o
-- gatilho carrega data_hora_foco e foco_ingest_at lado a lado.
--
-- A versão de janela FECHADA (4 argumentos, 0031) NÃO muda: ela é a base da
-- legitimidade metodológica da retrospectiva e continua ancorada em
-- data_hora, como deve ser para reconstrução histórica.
--
-- Dedup inalterado: o índice único de (tipo, foco_id, area_id) garante que
-- um foco já alertado não alerta de novo, mesmo permanecendo 24 h na janela
-- de ingestão.

set search_path = guardiao, extensions, public;

create or replace function guardiao.regra_foco_proximo_ti(
  janela_horas integer default 3,
  raio_metros  integer default 5000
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
      'FOCO_PROXIMO_TI',
      case when st_intersects(ap.geom, f.geom) then 'CRITICA' else 'ALTA' end,
      jsonb_build_object(
        'ti_nome', ap.nome,
        'ti_fase', ap.fase,
        'etnia', ap.etnia,
        'distancia_m', round(st_distance(ap.geom::geography, f.geom::geography)::numeric, 0),
        'satelite', f.satelite,
        'data_hora_foco', f.data_hora,
        'h3_res8', f.h3_res8,
        'foco_fonte_arquivo', f.fonte_arquivo,
        'foco_ingest_at', f.ingest_at,
        'ti_fonte', ap.fonte,
        'ti_atualizado_em', ap.atualizado_em
      ),
      f.id, ap.id, f.geom, f.municipio_ibge, f.uf,
      'TEMPO_REAL',
      f.data_hora,
      'regra_foco_proximo_ti@v3',
      jsonb_build_object(
        'raio_metros', raio_metros,
        'ancora', 'ingest_at',
        'janela_ingestao_horas', janela_horas,
        'idade_max_horas', 72
      )
    from foco_calor f
    join area_protegida ap
      on ap.tipo = 'TI'
     and ap.fase in ('Regularizada', 'Homologada')
     and st_dwithin(ap.geom::geography, f.geom::geography, raio_metros)
    where f.ingest_at > now() - make_interval(hours => janela_horas)
      and f.data_hora > now() - interval '72 hours'
    on conflict do nothing
    returning 1
  )
  select count(*) into qtd from novos;
  return qtd;
end;
$$;

comment on function guardiao.regra_foco_proximo_ti(integer, integer) is
  'Caminho de produção (pg_cron/Edge Function), origem TEMPO_REAL. @v3 (0035): '
  'dispara pela CHEGADA do dado — ingest_at na janela — com idade máxima de '
  '72 h para o fogo, tolerante à latência medida do AQUA_M-T. A versão de '
  'janela fechada (4 args, 0031) segue ancorada em data_hora para a '
  'retrospectiva.';
