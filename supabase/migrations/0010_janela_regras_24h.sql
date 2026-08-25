-- APLICADA em 2026-08-25 (guardiao_0010_janela_regras_24h). Espelho do banco.
--
-- Auditoria B1 da Sprint 4: com janela de 3h sobre data_hora, a regra 2
-- produziu 0 alertas mesmo com 1.092 pares foco×TI ≤5 km em 7 dias. Causa:
-- o AQUA_M-T tem 2 passagens/dia e a ingestão roda a cada 3h — entre
-- passagens a janela de 3h está estruturalmente vazia (medido: 3h=0,
-- 24h=109, 48h=286 pares). Janela das regras de foco: 3h → 24h. Reprocessar
-- é idempotente (uq_alerta_foco_area + on conflict do nothing).
-- Resultado da primeira execução pós-migração: 109 FOCO_PROXIMO_TI
-- (81 CRITICA dentro de TI, 28 ALTA a 120–4.974 m).

set search_path = guardiao, extensions, public;

create or replace function guardiao.executar_todas_regras()
returns jsonb
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $$
declare
  r1 int; r2 int; r3 int; r4 int;
  inicio timestamptz := clock_timestamp();
begin
  r1 := regra_foco_em_uc_integral(24);
  r2 := regra_foco_proximo_ti(24, 5000);
  r3 := regra_reincidencia_h3();
  r4 := regra_desmat_em_ti(7);

  return jsonb_build_object(
    'foco_em_uc_integral', r1,
    'foco_proximo_ti', r2,
    'reincidencia_h3', r3,
    'desmat_em_ti', r4,
    'total', r1 + r2 + r3 + r4,
    'duracao_ms', round(extract(epoch from clock_timestamp() - inicio)::numeric * 1000, 1)
  );
end;
$$;

revoke execute on function guardiao.executar_todas_regras() from public;
grant execute on function guardiao.executar_todas_regras() to service_role;
