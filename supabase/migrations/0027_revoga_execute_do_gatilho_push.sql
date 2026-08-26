-- Correção da 0024: a função de gatilho nasceu com EXECUTE para PUBLIC, que é
-- o padrão do Postgres. Como ela é SECURITY DEFINER, o PostgREST a expunha em
-- /rest/v1/rpc/trg_inscricao_push_antes para as roles anon e authenticated.
--
-- Chamada fora de um gatilho ela falharia, mas exposição de função definer não
-- se justifica por "provavelmente falha": cada chamada ainda gravaria linha no
-- livro-caixa do rate-limit, e a superfície não tem por que existir.
--
-- O projeto já trata assim a fn_ip_hash(), que tem EXECUTE negado para anon.
-- Esta migração alinha o gatilho do push ao mesmo padrão.
revoke execute on function guardiao.trg_inscricao_push_antes() from public, anon, authenticated;

-- Nota sobre guardiao.vw_estado_envio, que o advisor aponta como SECURITY
-- DEFINER: é deliberado e NÃO deve ser trocado por security_invoker. A view é
-- a janela controlada que deixa a página pública ler as flags de envio sem
-- poder ler guardiao.parametro, que está com RLS ligada, sem policy e sem
-- grant para anon. Em modo invoker a leitura falharia e o painel passaria a
-- não saber declarar que o envio está desligado.
comment on view guardiao.vw_estado_envio is
  'SECURITY DEFINER por desenho: expõe apenas as flags de envio para a anon, '
  'sem dar acesso a guardiao.parametro. Nao trocar para security_invoker.';
