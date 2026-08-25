-- APLICADA em 2026-08-24 no projeto Supabase `ordemcronologica`
-- (akrpeobnleeearqfgwew), schema dedicado `guardiao`, via MCP
-- (migrations guardiao_000N_*). Este arquivo espelha o que está no banco.
--
-- Guardião da Floresta — migração 0001: schema e extensões
--
-- O banco é compartilhado com outro app; todo objeto do Guardião vive no
-- schema `guardiao`. Extensões são infraestrutura compartilhada do banco:
-- pg_cron, pg_net, uuid-ossp e pgcrypto já estavam instaladas; PostGIS é
-- instalado no schema `extensions` (padrão Supabase).
--
-- h3/h3_postgis NÃO existem nas builds PG17 do Supabase. O cálculo H3 foi
-- movido para a ingestão (pacote Python `h3`); a coluna foco_calor.h3_res8
-- é text preenchida pelo ingest_inpe.py. Semântica de dedup/reincidência
-- inalterada (mesma célula res 8).

create schema if not exists guardiao;

create extension if not exists postgis with schema extensions;

do $$
begin
  raise notice 'PostGIS versão: %', extensions.postgis_version();
end $$;
