-- 0022 — Endurecimento a partir dos avisos de seguranca do Supabase
--
-- Rodado apos as migracoes 0016 a 0021. Dos 178 avisos do projeto inteiro,
-- 20 citam o schema `guardiao`. Cada um foi julgado, nao apenas silenciado.
--
-- ===== TRATADOS AQUI =====
--
-- security_definer_view (ERROR, 4 ocorrencias)
--   Uma view sem `security_invoker` executa com os privilegios do DONO, nao de
--   quem chama — ou seja, contorna a RLS do chamador. Tres das quatro leem
--   apenas tabelas que anon ja pode ler, entao a semantica de definer nao
--   comprava nada e so aumentava a superficie: passam a invoker.
--   A quarta (`vw_estado_envio`) PRECISA de definer, e o motivo esta comentado
--   nela: le `guardiao.parametro`, que anon nao pode ler. Expoe um unico
--   booleano de operacao, nenhum dado de pessoa, e existe justamente para o
--   painel nao afirmar que enviou email quando nao enviou.
--
-- materialized_view_in_api (WARN, 4 ocorrencias)
--   `mv_serie_focos_mensal` e `mv_serie_focos_uf_mensal` sao lidas pelo painel:
--   ficam. `mv_focos_municipio_30d` e `mv_reincidencia_h3_30d` sao insumo
--   INTERNO do motor de regras, nunca foram consumidas pelo painel, e estavam
--   publicas por heranca. Menor privilegio: revogadas.
--
-- ===== JULGADOS E MANTIDOS COMO ESTAO =====
--
-- rls_enabled_no_policy (INFO, 4 ocorrencias) — `alerta_gerado_arquivo`,
--   `desafio_pow`, `parametro`, `tentativa_cadastro`. Nao e defeito: RLS ligada
--   com ZERO policies e negacao total, que e exatamente a postura desejada
--   para essas quatro. O aviso e informativo e a intencao fica registrada aqui
--   para ninguem "corrigir" acrescentando policy.
--
-- anon/authenticated_security_definer_function_executable (WARN, 8) —
--   `novo_desafio`, `confirmar_inscricao`, `descadastrar_inscricao` e
--   `envio_email_ativo` sao, por desenho, a API publica do cadastro. Precisam
--   ser chamaveis por anon e precisam de definer para tocar tabelas fechadas.
--   Todas tem `search_path` fixado e nenhuma devolve dado de inscricao: a de
--   confirmacao devolve tres mensagens constantes, a de descadastro devolve
--   sempre a mesma, e a de desafio devolve um desafio novo e aleatorio.

-- ---------------------------------------------------------------------------
-- 1. Views que nao precisam de privilegio de dono passam a invoker
-- ---------------------------------------------------------------------------

-- Le apenas `alerta_gerado`, que tem policy de leitura publica.
alter view guardiao.vw_alertas_geojson set (security_invoker = on);

-- Le `foco_calor` (policy publica) e `mv_serie_focos_mensal` (grant a anon).
alter view guardiao.vw_kpi_serie set (security_invoker = on);

-- Le `area_protegida` e `alerta_gerado`, ambas com policy de leitura publica.
alter view guardiao.vw_kpi_cobertura set (security_invoker = on);

comment on view guardiao.vw_estado_envio is
  'UNICA view do schema que permanece com semantica de DONO (security_invoker desligado), de proposito: le guardiao.parametro, que anon nao pode ler. Expoe um unico booleano de operacao — se o sistema ja tem remetente de email — e nenhum dado de pessoa. Existe para que o painel nao afirme ter enviado um email que nao enviou.';

-- ---------------------------------------------------------------------------
-- 2. Materialized views internas saem da API publica
-- ---------------------------------------------------------------------------

-- Insumo do motor de regras, nunca consumido pelo painel.
revoke all on guardiao.mv_focos_municipio_30d  from anon, authenticated;
revoke all on guardiao.mv_reincidencia_h3_30d  from anon, authenticated;

comment on materialized view guardiao.mv_focos_municipio_30d is
  'Insumo INTERNO do motor de regras. Nao exposto na API publica (revogado na 0022): o painel nao consome, e o que nao e consumido nao precisa estar aberto.';
comment on materialized view guardiao.mv_reincidencia_h3_30d is
  'Insumo INTERNO do motor de regras. Nao exposto na API publica (revogado na 0022).';

-- As duas da serie historica continuam publicas: sao lidas pelo painel.
comment on materialized view guardiao.mv_serie_focos_uf_mensal is
  'Serie mensal de focos por UF. Publica de proposito: alimenta o card de serie historica quando ha filtro de UF ativo.';

-- ---------------------------------------------------------------------------
-- 3. Faxina final da funcao utilitaria de espelhamento (parecer B9)
-- ---------------------------------------------------------------------------

-- `guardiao.__dump_migracao` foi criada fora de migracao para baixar o texto
-- das migracoes e espelhar os arquivos do repositorio com fidelidade byte a
-- byte. Cumprida a funcao, sai: objeto de producao fora do controle de versao
-- e drift de auditoria, ainda que so service_role pudesse executa-la.
drop function if exists guardiao.__dump_migracao(text);
