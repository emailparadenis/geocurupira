-- Correção achada por teste, não por leitura (Sprint 05, rodada R3 do Bloco 1).
--
-- O `revoke all ... from public` da 0028 derruba o grant que o PUBLIC dava a
-- TODO papel — inclusive ao service_role, que ficou com 403 no PostgREST.
-- No schema guardiao nada é herdado: grant é sempre explícito. A 0024 tem o
-- MESMO defeito latente em destinatarios_push_do_alerta — ela foi validada
-- pelo SQL Editor (papel postgres), nunca pelo caminho real do PostgREST.
-- Esta migração dá o grant explícito às funções do plano de envio e à push,
-- e à tabela de supressão, que nasceu sem grant nenhum.

set search_path = guardiao, extensions, public;

grant execute on function guardiao.fn_email_hash(text) to service_role;
grant execute on function guardiao.destinatarios_email_do_alerta(uuid) to service_role;
grant execute on function guardiao.fn_digest_email_pendente(int) to service_role;
grant execute on function guardiao.registrar_envio_email(text, uuid[], text, text) to service_role;

-- O defeito gêmeo da 0024: a função push também era invocável só pelo
-- papel postgres. O sender de push vai falar PostgREST como service_role.
grant execute on function guardiao.destinatarios_push_do_alerta(uuid) to service_role;

grant select, insert, update, delete on guardiao.supressao_email to service_role;
