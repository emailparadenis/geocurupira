# BLOQUEIOS — ação humana necessária (Sprint 05)

Emitido em 2026-08-27T03:35Z, dentro da janela de 15 minutos do Bloco 1.
Ordem de execução recomendada. Cada item tem a ação em uma linha; detalhe abaixo.

| # | Ação em uma linha | Tempo | Destrava |
| --- | --- | --- | --- |
| 1 | Criar repositório GitHub e dar push da branch | 10 min | Ingestão 3/3h, replicabilidade, sync Lovable |
| 2 | Ativar encaminhamento de email no name.com para contato@ | 5 min | Caixa humana, LGPD, DMARC, VAPID |
| 3 | Criar conta Resend, adicionar domínio, colar 3 registros DNS | 15 min | Envio de alertas (ADR-001) |
| 4 | Colar registro DMARC no DNS (pronto abaixo) | 2 min | Reputação de entrega |
| 5 | Gravar RESEND_API_KEY no Vault do Supabase (SQL pronto) | 3 min | Sender sai do modo simulação |
| 6 | Gerar sb_secret key no painel Supabase | 5 min | Bloco 0.3 (código já aceita, com fallback) |
| 7 | Cadastro do caso de reúso no dados.gov.br | 30 min | ADMISSIBILIDADE (4.1.2) — eliminatório |
| 8 | Rotacionar a service_role key legada | 5 min | Item 10 do backlog (após #6 em uso) |

---

## 1. GitHub

O `ingest_inpe.yml` roda de 3 em 3 horas **somente** no GitHub. Sem remoto, os
alertas de proximidade congelam (medido em 26/08: a regra de 24h fica sem dado).

1. Criar repositório (público fecha replicabilidade do edital; privado também
   destrava a ingestão).
2. `git remote add origin <url> && git push -u origin master sprint-05-geocurupira`
3. GitHub → Settings → Secrets → Actions: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
   (trocar por `SUPABASE_SECRET_KEY` após o item 6).
4. Depois: Lovable → GitHub → Connect (sync bidirecional do frontend, pré-requisito
   A1 do sprint para trabalho frontend em disco).

## 2. Caixa contato@geocurupira.org

O domínio raiz **não tem MX** (verificado 2026-08-27 00h UTC): `contato@` hoje não
recebe nada, e o bloco LGPD promete resposta em 15 dias.

1. Painel name.com → domínio geocurupira.org → **Email Forwarding** →
   criar `contato@geocurupira.org` → encaminhar para a caixa pessoal.
   (O name.com adiciona os MX sozinho.)
2. Conferir: `nslookup -type=MX geocurupira.org 8.8.8.8` deve listar servidores.
3. `.env` local: `VAPID_SUBJECT=mailto:contato@geocurupira.org` (1 linha).

Nota: encaminhamento só recebe. Para RESPONDER como contato@ (LGPD), usar
"Enviar como" do Gmail via SMTP do Resend, ou caixa real (Zoho gratuito).

## 3. Resend (envio de alertas — ADR-001)

O subdomínio `notify.geocurupira.org` está delegado à Lovable (Mailgun) e serve
ao email do app. Os **alertas** saem pela Edge Function com Resend, onde vivem
as travas de PII (migração 0023). Não reutilizar notify.*.

1. https://resend.com → criar conta → **Domains → Add Domain** → `geocurupira.org`
   (região us-east-1). O painel mostrará 3 registros:
   - TXT `resend._domainkey.geocurupira.org` = `p=...` (DKIM, valor único da conta)
   - MX `send.geocurupira.org` = `feedback-smtp.us-east-1.amazonses.com` prio 10
   - TXT `send.geocurupira.org` = `v=spf1 include:amazonses.com ~all`
2. Colar os 3 no DNS do name.com (host sem o sufixo do domínio, conforme o painel).
3. Aguardar "Verified" no Resend (minutos a horas).
4. Conferir:
   `nslookup -type=TXT resend._domainkey.geocurupira.org 8.8.8.8`
   `nslookup -type=TXT send.geocurupira.org 8.8.8.8`
   `nslookup -type=MX  send.geocurupira.org 8.8.8.8`

Remetente ficará `alertas@geocurupira.org`, Reply-To `contato@geocurupira.org`,
Return-Path em send.geocurupira.org (isola a reputação transacional).

## 4. DMARC — pronto para colar (após o item 2)

No DNS do name.com, registro TXT:

- Host: `_dmarc`
- Valor: `v=DMARC1; p=none; rua=mailto:contato@geocurupira.org`

Conferir: `nslookup -type=TXT _dmarc.geocurupira.org 8.8.8.8`

Começa em `p=none` (só observa). Endurecer para `quarantine` depois de 2–4
semanas de relatórios limpos.

## 5. RESEND_API_KEY no Vault (após o item 3)

Resend → API Keys → Create (permissão: Sending only). No SQL Editor do Supabase:

```sql
select vault.create_secret('<A_CHAVE>', 'resend_api_key', 'Envio de alertas GeoCurupira');
```

E como secret da Edge Function (CLI): `supabase secrets set RESEND_API_KEY=<A_CHAVE>`
— nunca em texto plano no cron.job, nunca no repositório. Enquanto não existir,
o sender opera em modo simulação (registra em `notificacao`, não envia) — e isso
é coberto por teste.

## 6. Chave com escopo (sb_secret)

Painel Supabase → Settings → API → **Secret keys** → criar chave nova (nome
`geocurupira-etl`). Atualizar `.env` local (`SUPABASE_SECRET_KEY=sb_secret_...`)
e o GitHub Secret. O código (Bloco 0.3) prefere `SUPABASE_SECRET_KEY` e cai para
`SUPABASE_SERVICE_ROLE_KEY` se ausente — nada quebra na transição.

## 7. dados.gov.br — ELIMINATÓRIO

Item 6.3 do edital. Texto de submissão pronto em `.sprint/SUBMISSAO_DADOS_GOV.md`
(Bloco 6), já com o nome GeoCurupira. Sem este cadastro a inscrição não é admitida.

## 8. Rotação da chave legada

Após o item 6 estar em uso nos dois lugares (local + GitHub), painel Supabase →
Settings → API → Reset da service_role legada (ela transitou pela área de
transferência em 25/08).
