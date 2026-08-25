-- APLICADA em 2026-08-24 no projeto Supabase `ordemcronologica`
-- (akrpeobnleeearqfgwew), schema dedicado `guardiao`, via MCP
-- (migration guardiao_0008_arquivo_alertas). Espelho do banco.
--
-- Migração 0008: arquivo de alertas (em `guardiao`)
--
-- CLAUDE.md §9: registros de alerta_gerado jamais são deletados; limpeza
-- legítima (ex.: artefatos de teste) passa por arquivamento aqui. Mesmas
-- colunas de alerta_gerado + quando/por que foi arquivado. Sem FKs: o
-- arquivo precisa sobreviver à eventual remoção dos registros de origem.

set search_path = guardiao, extensions, public;

create table if not exists alerta_gerado_arquivo (
  like alerta_gerado including defaults,
  arquivado_em     timestamptz not null default now(),
  motivo_arquivo   text not null
);

alter table alerta_gerado_arquivo enable row level security;
-- sem policy de leitura: arquivo é interno (service_role bypassa RLS)

grant all on alerta_gerado_arquivo to service_role;
