# Bloco 0 — Verdade sobre o estado

Consultas diretas ao banco `akrpeobnleeearqfgwew` (schema `guardiao`),
2026-08-27 03:36–03:44 UTC. Nenhuma contagem é de documentação: tudo abaixo
saiu de query executada nesta rodada.

## 0.1 Inventário

| Tabela | Linhas |
| --- | --- |
| foco_calor | 146.060 (último foco 2026-08-26 19:15 UTC) |
| area_protegida | **664** (layer nacional `tis_poligonais`; validação "≈780" corrigida em CLAUDE.md §8.1 — DEPLOYMENT §5 já estava correto) |
| municipio_ibge | 5.570 |
| alerta_gerado | 510 |
| alerta_gerado_arquivo | 1 |
| auto_infracao_ibama | 13.692 |
| alerta_desmatamento | 0 (DETER não ingerido — regra dormente) |
| inscricao_alerta / inscricao_push / notificacao / comunidade / tentativa_cadastro | 0 / 0 / 0 / 0 / 0 |

Migrações: **27 no banco (guardiao_0001..0027) = 27 arquivos em `supabase/migrations/`.**
Sem divergência.

## RLS provada por execução (não por leitura de policy)

`set local role anon` + SELECT em cada tabela sensível, dentro de função temporária:

```
comunidade:        OK — anon negado
notificacao:       OK — anon negado
inscricao_alerta:  OK — anon negado
inscricao_push:    OK — anon negado
tentativa_cadastro:OK — anon negado
```

## explain analyze — consulta de proximidade (24h × 664 TIs, 5 km)

```
Nested Loop (rows=276)
  -> Index Scan idx_foco_data on foco_calor  (rows=1151)   [janela 24h]
  -> Index Scan idx_area_geog on area_protegida             [GiST geography]
       Index Cond: geom::geography && _st_expand(f.geom::geography, 5000)
Execution Time: 4064 ms
```

Ambos os índices em uso (btree temporal + GiST geography). 4,1 s para o lote
horário completo é confortável para um job de cron.

## pg_cron — 48 h

6 jobs `guardiao_*`, todos ativos, **0 falhas em 48 h**. Último motor: 03:05 UTC.

## V4 — idempotência do motor, provada por dupla execução

`executar_todas_regras()` chamada duas vezes em sequência na mesma transação de
auditoria: execução 1 → total 0; execução 2 → total 0; `alerta_gerado` 510 → 510.
Zero duplicatas.

## 0.2 Edge Function e exposição do schema

- Schema `guardiao` exposto no PostgREST (a suíte `teste_payload_api.py` consome
  todos os endpoints com Accept-Profile e passou com 255,0 KB nesta noite).
- Edge Function `motor_alertas` versão 2, status ACTIVE, `verify_jwt: true`
  (listada via API de gestão). O caminho de produção do motor hoje é o
  `guardiao_motor_sql` (pg_cron), com o upgrade HTTP+Vault documentado em
  DEPLOYMENT §8.

## 0.3 Chave com escopo

Código pronto: `scripts/utils/supabase_client.py` prefere `SUPABASE_SECRET_KEY`
e cai para `SUPABASE_SERVICE_ROLE_KEY`; os 3 workflows exportam ambas;
`.env.example` documenta as duas. A criação da chave é BLOQUEIOS #6.

## Fatos de schema que o Bloco 1 usa

- `notificacao`: canal in (email, webhook, sms, push); status in (pendente,
  enviado, falha); `destinatario_hash` com CHECK sha256-hex ou `removido:%`;
  `detalhe_erro` com 3 travas (0023). **Não há chave única (alerta_id,
  destinatario_hash)** — a migração 0028 cria o índice único parcial que o
  aceite 1.3 exige.
- `inscricao_alerta`: status in (pendente, confirmado, descadastrado);
  abrangência = UF inteira XOR 1..10 municípios (ck_abrangencia); `token_gestao`
  é o segredo do descadastro em um clique; email em claro só até o descadastro
  (vira NULL por ck_status_coerente).
- `parametro`: envio_email_ativo=false, envio_push_ativo=false.
- Padrão de função de destinatários: `destinatarios_push_do_alerta()` (0024) —
  espelhada para email na 0028.
