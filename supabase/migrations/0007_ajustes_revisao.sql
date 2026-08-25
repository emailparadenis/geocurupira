-- APLICADA em 2026-08-24 no projeto Supabase `ordemcronologica`
-- (akrpeobnleeearqfgwew), schema dedicado `guardiao`, via MCP
-- (migration guardiao_0007_ajustes_revisao). Espelho do banco.
--
-- Migração 0007: ajustes pós-revisão (em `guardiao`)
--
-- 1) area_protegida: a unique (tipo, nome, fase) com NULLS DISTINCT (default)
--    permitia que TI com fase nula fosse reinserida a cada execução do
--    ingest_funai. PG17 suporta NULLS NOT DISTINCT, que fecha isso sem
--    sentinela na ingestão.
-- 2) notificacao: garante no banco que um par (alerta, comunidade) só tem um
--    envio bem-sucedido — invocações repetidas do motor na mesma hora não
--    duplicam email (a Edge Function também checa antes de enviar).

set search_path = guardiao, extensions, public;

alter table area_protegida drop constraint area_protegida_dedup;
alter table area_protegida
  add constraint area_protegida_dedup unique nulls not distinct (tipo, nome, fase);

create unique index if not exists uq_notif_alerta_comunidade
  on notificacao (alerta_id, comunidade_id)
  where status = 'enviado';
