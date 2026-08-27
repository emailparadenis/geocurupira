# Bloco 1 — Email e DNS

Executado em 2026-08-27 03:35–04:30 UTC. DNS emitido em BLOQUEIOS.md às 03:35
(dentro da janela de 15 minutos). Todo aceite abaixo tem execução real — nada
foi pontuado por leitura de diff.

## O que existe agora

| Peça | Onde | Estado |
| --- | --- | --- |
| Hash canônico do plano de envio | `fn_email_hash` (0028) | aplicado |
| Lista de supressão | `supressao_email` (0028) | aplicada, RLS, sem PII |
| Idempotência por chave de banco | `uq_notificacao_alerta_canal_dest` (0028) | aplicado |
| Destinatários por alerta | `destinatarios_email_do_alerta` (0028) | aplicado |
| Digest por janela | `fn_digest_email_pendente` (0028) | aplicado |
| Registro idempotente | `registrar_envio_email` (0028) | aplicado |
| Grants explícitos (correção) | 0029 | aplicado |
| Sender | Edge Function `enviar_digest` v1 ACTIVE, verify_jwt=true | deployado inerte (ADR-007) |
| Webhook bounce/reclamação | Edge Function `resend_webhook` v1 ACTIVE, auth por assinatura Svix | deployado, 503 sem segredo |
| Suíte | `scripts/testes/teste_envio_email.py` | **10/10** |
| Regressão | `teste_bloco_a_cadastro.py` | **20/20** |

## Aceites, um a um

- **1.1 DNS** — registros e comandos de verificação em `.sprint/BLOQUEIOS.md`
  itens 2–4 (Resend gera o DKIM na conta; DMARC pronto para colar; MX do
  contato@ pelo name.com). Fato verificado por consulta: o raiz não tem MX nem
  DMARC hoje; `notify.geocurupira.org` é da Lovable (Mailgun) e não foi tocado.
- **1.2 Identidades** — remetente `GeoCurupira <alertas@geocurupira.org>`,
  Reply-To `contato@geocurupira.org` (defaults da função, sobrescritíveis por
  env). ADR-002.
- **1.3 Idempotência** — índice único + upsert que nunca rebaixa 'enviado'.
  Provado: E5 (retorno 2), E6 (retry → retorno 0, contagem estável).
- **1.4 Digest** — janela configurável (default 75 min), UM email por
  destinatário com TODOS os alertas, ordenados CRITICA→BAIXA e por distância.
  Provado: E2 (57 alertas do AM em um registro), E3 (ordenação verificada).
- **1.5 Consentimento** — double opt-in, revogação em um clique
  (token_gestao → /descadastrar), retenção honesta 90d/72h. Já existia
  (0016/0018/0021); regressão 20/20 nesta rodada; ADR-003 explica por que o
  HMAC-48h do sprint não substituiu o desenho auditado.
- **1.6 Bounce/reclamação** — webhook com verificação Svix própria (HMAC
  constante-tempo, janela anti-replay de 5 min), 503 sem segredo (provado por
  curl), upsert de hash na supressão. Supressão respeitada provada em E8.
- **1.7 Minimização** — o digest leva id do alerta, TI, município/UF,
  distância e data; nunca coordenada exata, nunca PII de terceiro. O detalhe
  de erro do provedor não entra cru: quem escreve é a função do banco e o
  gatilho da 0023 redige.
- **1.8 Simulação** — provada EM PRODUÇÃO com as chaves reais:
  - anon → **401** (portão 1)
  - service_role → `{"status":"simulacao","motivo":"envio_email_ativo=false",
    "destinatarios":0,...}` (portões 2/3) — zero gravação, zero rede externa.

## Correção achada por teste (não por leitura)

O `revoke all from public` da 0028 derrubou o EXECUTE do service_role
(403 no PostgREST) — e revelou o MESMO defeito latente na função push da 0024,
que só tinha sido validada pelo SQL Editor. Migração 0029 corrige as duas.
É exatamente o tipo de bug que o anti-conluio do sprint existe para pegar:
pontuar lendo o diff teria dado a 0024 como boa.

## O que falta para o primeiro email real (tudo em BLOQUEIOS.md)

1. Domínio verificado no Resend (item 3) + chave no Vault/secrets (item 5).
2. Caixa contato@ (item 2) e DMARC (item 4).
3. `update guardiao.parametro set valor='true' where chave='envio_email_ativo'`
   — a MESMA chave que muda o texto do painel e encurta a retenção para 72h.
4. Job pg_cron chamando `enviar_digest` via HTTP com bearer do Vault
   (DEPLOYMENT §8) — deliberadamente NÃO agendado enquanto o envio está
   inativo: cron chamando função em simulação de hora em hora só produziria
   ruído de log.
5. Teste de ponta a ponta com o email do próprio Denis antes de qualquer
   endereço de terceiro (DEPLOYMENT §12.1).
