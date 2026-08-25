-- APLICADA em 2026-08-25 (guardiao_0011_codigo_fonte_ti). Espelho do banco.
--
-- Auditoria B5: captura da chave natural (terrai_codigo) sem trocar ainda a
-- chave de conflito — trocar com 664 linhas upsertadas pela chave antiga
-- duplicaria a tabela na primeira reexecução. Troca definitiva fica para
-- depois de uma carga completa com codigo_fonte populado.

set search_path = guardiao, extensions, public;

alter table area_protegida add column if not exists codigo_fonte text;

comment on column area_protegida.codigo_fonte is
  'Chave natural na fonte de origem (FUNAI: terrai_codigo; ICMBio: cod_uc). Futura chave de dedup — ver migração 0011.';

create index if not exists idx_area_codigo_fonte
  on area_protegida (fonte, codigo_fonte)
  where codigo_fonte is not null;
