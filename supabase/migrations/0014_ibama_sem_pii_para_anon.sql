-- APLICADA em 2026-08-25 (guardiao_0014_ibama_sem_pii_para_anon). Espelho.
--
-- Parecer do Agente B (Sprint 4), recomendação R1: o painel não exibe
-- autuado_nome/autuado_cpfcnpj por política própria; defesa em profundidade
-- via SELECT por lista de colunas para anon/authenticated.

set search_path = guardiao, extensions, public;

revoke select on auto_infracao_ibama from anon, authenticated;

grant select (
  seq_auto, cd_auto, data_auto, valor_auto, tipo_auto, tipo_multa,
  municipio_ibge, municipio_nome, uf, situacao, bioma, geom, ingest_at
) on auto_infracao_ibama to anon, authenticated;
