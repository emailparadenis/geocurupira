# Deployment

Passo a passo para deploy inicial, do zero até a primeira execução do motor de alertas em produção.

> **Estado real (2026-08-24):** as seções 1 a 3 foram executadas de forma
> adaptada — em vez de projeto novo, o Guardião vive no schema dedicado
> `guardiao` do projeto existente `ordemcronologica` (`akrpeobnleeearqfgwew`,
> sa-east-1, PG 17). Migrações aplicadas via MCP; PostGIS instalado em
> `extensions`; pg_cron/pg_net/uuid-ossp já existiam. h3-pg não existe no
> PG17 do Supabase: o H3 é calculado na ingestão (`pip install h3`).
> Pendência ativa: seção 3-bis abaixo.

## 3-bis. Expor o schema `guardiao` na API REST (CONCLUÍDO em 24/08/2026 via dashboard)

Sem isso, PostgREST não enxerga o schema: a ingestão Python (headers
`Accept-Profile`/`Content-Profile: guardiao`) e a Edge Function
(`db: { schema: 'guardiao' }`) recebem 406/404. Dois caminhos equivalentes:

1. Dashboard: Settings → API → **Exposed schemas** → adicionar `guardiao`
   (mantenha `public` primeiro); em **Extra search path**, garanta
   `public, extensions`.
2. SQL (SQL Editor do dashboard):

```sql
alter role authenticator set pgrst.db_schemas = 'public, graphql_public, guardiao';
alter role authenticator set pgrst.db_extra_search_path = 'public, extensions';
notify pgrst, 'reload config';
```

O `public` permanece como schema default: as chamadas do outro app que vive
neste banco não mudam em nada.

## 1. Criar o projeto Supabase

1. Acesse https://app.supabase.com e crie um novo projeto na região South America (São Paulo)
2. Anote as credenciais em Settings → API:
   - `SUPABASE_URL`
   - `anon` public key
   - `service_role` secret key (jamais expor no frontend)
3. Em Database → Extensions, ative manualmente **antes** do primeiro
   `db push` (assim elas ficam no schema `extensions`; criadas apenas pela
   migração 0001 iriam para `public`, produzindo um banco diferente):
   - `postgis`
   - **NÃO** procure por `h3` nem `h3_postgis`: elas não existem nas builds
     PG17 do Supabase. O índice H3 resolução 8 é calculado na ingestão, pelo
     pacote Python `h3`, e gravado como texto em `foco_calor.h3_res8`. Se você
     travar aqui procurando a extensão, o problema é esta linha, não o seu
     projeto.
   - `pg_cron`
   - `pg_net`

## 2. Instalar CLI e vincular o projeto

```bash
npm install -g supabase
supabase login
supabase link --project-ref <SEU_PROJECT_REF>
```

## 3. Aplicar migrações

```bash
supabase db push
```

Verifique no dashboard que as tabelas foram criadas em `public.foco_calor`, `public.area_protegida`, `public.alerta_gerado` e demais.

## 4. Cadastrar secrets no GitHub

Repositório → Settings → Secrets and variables → Actions. Adicione:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `FUNAI_WFS_URL` (opcional, tem default)
- `FUNAI_WFS_TYPENAME` (opcional, tem default)
- `IBAMA_DATABASE_URL`: URI PostgreSQL do Supavisor em modo sessão (porta 5432), com TLS. Ver §13
- `IBAMA_DB_CA_CERT` (opcional): certificado da CA do Supabase, para `sslmode=verify-full`

Em Variables (não em Secrets), a conciliação do IBAMA lê `IBAMA_APPLY_ENABLED` e
`IBAMA_APPLY_SCHEDULE`. Sem elas, a rotina só audita. Ver §13.

## 5. Primeira carga manual

Recomenda-se rodar localmente antes de habilitar os agendamentos.

```bash
cp .env.example .env
# edite .env com as credenciais reais
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# camadas estáticas primeiro
python scripts/ingest_funai.py

# depois dados dinâmicos
python scripts/ingest_inpe.py --mes atual
python scripts/ingest_ibama.py           # auditoria: compara com o banco e desfaz (ROLLBACK)
python scripts/ingest_ibama.py --apply   # grava; em tabela vazia, o horizonte 'banco' carrega a série inteira
```

Validação após a carga:

```sql
select tipo, count(*) from guardiao.area_protegida group by tipo;
-- esperado: TI = 664 (camada nacional tis_poligonais da FUNAI; a meta
-- antiga "≈ 780" não vale para este layer)

select count(*) from foco_calor;
-- esperado: proporcional ao mês corrente

select count(*), min(data_auto), max(data_auto) from auto_infracao_ibama;
```

## 6. Publicar Edge Function

```bash
supabase functions deploy motor_alertas
```

O teste manual **não** pode ser `supabase functions invoke`: a CLI envia a
anon key, e a função passou a exigir a service_role key no bearer (a anon key
é pública, então `verify_jwt` sozinho deixaria qualquer visitante do painel
disparar o motor e a rajada de emails). Use:

```bash
curl -sS -X POST "https://<SEU_PROJECT_REF>.supabase.co/functions/v1/motor_alertas"   -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY"
```

A resposta deve conter o JSON com contagem de alertas gerados por regra.

## 7. Configurar segredos da Edge Function

```bash
supabase secrets set RESEND_API_KEY=re_xxxxxxxxxx
supabase secrets set EMAIL_REMETENTE=alertas@seudominio.org.br
```

Sem `RESEND_API_KEY` configurada, a Edge Function roda em modo simulação (log dos envios sem despachar email real). Isso é intencional para testes.

## 8. Agendar execução automática

> **Estado real (2026-08-24):** três jobs já estão ativos no pg_cron, com
> prefixo `guardiao_` (o banco compartilhado tem 9 jobs do outro app):
> `guardiao_motor_sql` (xx:05, chama `guardiao.executar_todas_regras()` por
> SQL direto — provisório, sem etapa de email), `guardiao_refresh_mv_focos`
> (xx:20) e `guardiao_refresh_mv_reincidencia` (xx:25).
>
> **Upgrade para o caminho completo (Edge Function + notificações):** NUNCA
> coloque a service key em texto plano no `cron.job` — ela ficaria legível em
> `select * from cron.job` e em qualquer dump. Use o Vault: o arquivo
> `cron_setup.sql` (gerado localmente, fora do repositório, com a chave do
> seu `.env`) faz `vault.create_secret` + troca o job provisório pelo
> definitivo via `net.http_post` lendo `vault.decrypted_secrets`. Cole-o
> inteiro no SQL Editor do dashboard e execute uma vez.

`executar_todas_regras()` **não** faz o refresh das views materializadas.
`REFRESH MATERIALIZED VIEW CONCURRENTLY` não pode rodar dentro de uma função
(o PostgreSQL aborta com *cannot be executed from a function* e derruba a
transação inteira, incluindo os INSERTs de alerta). Agende à parte, onde o
comando roda em nível superior:

```sql
select cron.schedule(
  'refresh_mv_focos_municipio',
  '20 * * * *',
  $$refresh materialized view concurrently mv_focos_municipio_30d$$
);

select cron.schedule(
  'refresh_mv_reincidencia',
  '25 * * * *',
  $$refresh materialized view concurrently mv_reincidencia_h3_30d$$
);
```

Verifique com:

```sql
select * from cron.job;
select * from cron.job_run_details order by end_time desc limit 20;
```

## 9. Ativar workflows do GitHub

Vá em Actions → habilite os workflows. Faça um `workflow_dispatch` manual em cada para validar antes do primeiro cron.

## 10. Cadastro no dados.gov.br (item 6.3 do edital)

Requisito de admissibilidade obrigatório. Sem esse cadastro, a iniciativa é reprovada na etapa de admissibilidade.

1. Acesse https://dados.gov.br e faça login com gov.br
2. Menu → Casos de uso → Adicionar
3. Preencha o formulário citando ao menos um conjunto de dados abertos do próprio portal ou de sítio oficial federal
4. Submeta para homologação dentro do prazo de inscrições do edital

Após homologação, guarde o link permanente do caso de reúso. Ele será referenciado no formulário de inscrição do concurso.

## 11. Inscrição no concurso

Preencha o formulário eletrônico disponibilizado em https://www.dados.gov.br conforme item 6.2 do edital. Anexe o link do caso de reúso homologado. A equipe pode ter até 20 pessoas (item 3.2).

## 12. Operação do cadastro público "Seja um Guardião"

Introduzido pelas migrações 0016, 0018 e 0020. Decisões em
`docs/BLOCO_A_CADASTRO.md`; suíte de verificação em
`scripts/testes/teste_bloco_a_cadastro.py` (20/20).

### 12.1 Dependência bloqueante do envio de email

O cadastro **funciona e guarda a inscrição**, mas o envio automático de alertas
**não acontece** enquanto não existirem as duas coisas abaixo. Enquanto isso, o
painel exibe aviso explícito, e nenhum texto pode sugerir o contrário.

| Pendência | Dono | Critério de desbloqueio |
| --- | --- | --- |
| `RESEND_API_KEY` no Vault e nos secrets da função | Denis | Conta no Resend, domínio `geocurupira.org` verificado (DKIM/SPF), chave gravada |
| Job de notificação chamando `enviar_digest` | Denis | Ver §8 (caminho HTTP + Vault). O sender já existe: Edge Function `enviar_digest`, deployada INERTE — simulação enquanto `envio_email_ativo=false` ou sem chave. Suíte: `teste_envio_email.py` (10/10) |
| `RESEND_WEBHOOK_SECRET` nos secrets da função | Denis | Webhook `resend_webhook` (bounce/reclamação → supressão) responde 503 até o segredo existir |

Antes de ligar o envio, faça o teste de ponta a ponta com o **próprio email do
autor**, jamais com endereço de terceiro. A coluna `notificacao.detalhe_erro`
já é sanitizada pela migração `0023`: mensagens SMTP do tipo
`550 <fulano@org.br> user unknown` são redigidas por gatilho antes de tocar o
log, e um `CHECK` recusa email em claro mesmo com o gatilho desligado.

### 12.1-bis A retenção acompanha o estado do envio, e isso é proposital

`guardiao.parametro.envio_email_ativo` vale `false` hoje. Enquanto valer:

- a inscrição pendente vive **90 dias**, não 72 horas;
- o painel lê `guardiao.vw_estado_envio` e exibe o texto que diz, com todas as
  letras, que **nenhuma mensagem saiu do sistema**.

A janela de 72 horas do double opt-in só faz sentido quando existe alguém para
enviar o convite. Antes da migração 0021 o sistema afirmava ter enviado um email
que ninguém enviava e apagava o cadastro 72 horas depois — quem confiasse era
descartado em silêncio, sem nunca ter tido a chance de confirmar.

**Ao ligar o Resend, execute na mesma janela de manutenção:**

```sql
update guardiao.parametro
   set valor = 'true', atualizado_em = now()
 where chave = 'envio_email_ativo';
```

A partir daí a retenção volta a 72 horas **para inscrições novas** — o
`expira_em` das já existentes foi gravado na inserção e não muda sozinho. Se
houver cadastros parados de antes, envie a eles o convite de confirmação antes
de encurtar qualquer prazo. Encurtar retroativamente apagaria justamente quem
esperou mais.

### 12.2 Rotinas automáticas

| Job | Horário (UTC) | O que faz |
| --- | --- | --- |
| `guardiao_expurgo_inscricoes` | 03:17 diário | Apaga cadastro pendente cujo `expira_em` já passou — **90 dias enquanto `envio_email_ativo` for `false`, 72 horas depois que ele virar `true`**; apaga registro de descadastro com mais de 90 dias; limpa o livro-caixa de tentativas e os desafios expirados |

A função devolve JSON com a contagem de cada expurgo. Para conferir o efeito de
uma execução: `select guardiao.expurgar_inscricoes();` com a service key.

### 12.3 Verificação manual de instituições

Cadastro com perfil `instituicao` e domínio fora da lista conhecida
(`gov.br`, `mp.br`, `jus.br`, `leg.br`, `mil.br`, `edu.br`) entra com
`verificacao = 'pendente_manual'`. Não há tela para isso ainda; a fila se
consulta com a service key:

```sql
select id, orgao, area_atuacao, criado_em
  from guardiao.inscricao_alerta
 where perfil = 'instituicao' and verificacao = 'pendente_manual'
   and status = 'confirmado'
 order by criado_em;
```

Elevar exige `update ... set verificacao = 'dominio_institucional'` com a
service key, e deve ser feito só após contato pelo canal oficial do órgão.
Nunca por autodeclaração de quem se cadastrou.

### 12.4 Nota operacional sobre log e PII

O PostgREST envia o corpo do cadastro como **parâmetro vinculado**, e a
configuração atual do servidor tem `log_parameter_max_length_on_error = 0`,
`log_statement = ddl` e `pgaudit.log = none`. Consequência: os `raise exception`
do gatilho registram o texto do comando, mas **não** registram o email.

Isso é configuração de servidor, não invariante do código. **Se alguém ligar
`pgaudit` ou `log_statement = all` para depurar, todos os emails cadastrados
passam a cair no log do Postgres.** Antes de qualquer depuração nesse nível,
desligue de novo ao terminar.

### 12.5 De onde vem o IP usado no rate-limit

Verificado na produção em 25/08/2026, e vale para qualquer código futuro que
precise do IP do cliente:

| Cabeçalho enviado pelo cliente | O que chega ao Postgres |
| --- | --- |
| `X-Forwarded-For: 10.0.0.7` | `10.0.0.7,191.203.3.159` — a Cloudflare **acrescenta** o IP real ao final |
| `CF-Connecting-IP: 10.0.0.9` | **HTTP 403** — a borda recusa a requisição |
| `X-Real-IP: 10.0.0.8` | descartado, não chega |

Portanto: use `cf-connecting-ip`, que o cliente não consegue forjar. Se precisar
do `x-forwarded-for`, pegue o **último** elemento, nunca o primeiro — o primeiro
é escrito por quem faz a requisição. `guardiao.fn_ip_hash()` já implementa isso.

## 13. Conciliação dos autos do IBAMA

Introduzida após a auditoria técnica de 14/12/2026. A ingestão anterior enviava
só os autos com `data_auto` nos últimos 30 dias, e correções de valor, situação
ou coordenadas em autos mais antigos nunca chegavam ao banco.

`scripts/ingest_ibama.py` baixa o ZIP inteiro do SIFISC, normaliza e deduplica
em Python (somente biblioteca padrão) e entrega um CSV temporário ao
`scripts/validar_ibama.sql`, que roda numa transação única via `psql`:

1. carrega o snapshot numa tabela temporária e compara com
   `guardiao.auto_infracao_ibama` por `seq_auto`, campo a campo;
2. seleciona os autos alterados (de qualquer idade) e os novos dentro do
   horizonte de inserção;
3. faz upsert apenas desses, preservando `ingest_at`, e confere que nada
   divergente sobrou;
4. termina em COMMIT com `--apply` ou em ROLLBACK sem ele.

Nenhum auto é excluído. Duplicatas conflitantes ficam em quarentena. Linha sem
`SEQ_AUTO_INFRACAO` é descartada. Coordenada incompleta ou inválida não tira o
auto da conciliação: ele entra sem geometria se for novo e, se já existir,
mantém a geometria gravada. Tudo aparece nas métricas do log.

Leitura do ZIP oficial em 15/12/2026 (job `fonte-real` do CI): 714.792 linhas,
7.411 sem chave (todas com `SEQ_AUTO_INFRACAO` vazio), 707.381 autos elegíveis,
2.075 deles sem coordenada utilizável, nenhuma duplicidade e nenhuma quarentena.

### 13.1 Horizonte de inserção

| `--horizonte` | Autos novos inseridos |
| --- | --- |
| `banco` (padrão) | `data_auto` igual ou posterior à menor já gravada. Em tabela vazia, todos |
| `AAAA-MM-DD` | `data_auto` igual ou posterior à data |
| `integral` | Todos |

Em 14/12/2026 a tabela tinha 16.768 autos desde 25/08/2025, contra 707.381
autos elegíveis na fonte em 15/12/2026. `integral` acrescentaria até 690.613
linhas e muda o que o mapa e os painéis exibem. Trate como decisão de produto,
separada da correção.

### 13.2 Conexão

O runner do GitHub não tem IPv6, e a conexão direta do Supabase só resolve
para IPv6 sem o add-on de IPv4. Use a URI do Supavisor em modo sessão
(Connect, Session pooler, porta 5432), nunca o modo transação (6543). O script
exige `sslmode=require`, `verify-ca` ou `verify-full`. Para `verify-full`,
grave a CA em `IBAMA_DB_CA_CERT`.

A tabela tem RLS só com política de SELECT. O papel `postgres` funciona por
ser dono da tabela. Um papel dedicado (USAGE em `guardiao` e `extensions`,
TEMP, SELECT/INSERT/UPDATE na tabela, sem DELETE) exige políticas de INSERT e
UPDATE ou `BYPASSRLS`, criadas por migração.

### 13.3 Liberação em etapas

| Etapa | Como | Efeito |
| --- | --- | --- |
| CI | `teste_ibama.yml` em todo PR que toca a conciliação | Testes unitários, integração em PostgreSQL 17 com PostGIS e leitura do ZIP oficial, sem banco de produção |
| Auditoria | Actions, Ingestão IBAMA, Run workflow, `modo=audit` | Contagens de novos, alterados e quarentena. ROLLBACK |
| Escrita manual | Variável `IBAMA_APPLY_ENABLED=true` e `modo=apply` | Primeira gravação. Rodar de novo deve gravar 0 linhas |
| Escrita diária | Variável `IBAMA_APPLY_SCHEDULE=true`, além da anterior | O agendamento das 06:00 UTC passa a gravar |

Enquanto `IBAMA_APPLY_SCHEDULE` não for `true`, a rotina agendada só audita e
nenhum auto novo entra no banco. Ligue as duas variáveis antes de levar este
workflow ao branch principal, ou o banco para de receber autos.

Validação após cada escrita:

```sql
select count(*), min(data_auto), max(data_auto), max(ingest_at)
  from guardiao.auto_infracao_ibama;
```

## Rollback

Para reverter uma migração, sempre gere uma nova migração `NNNN_rollback_XXXX.sql` com o DROP correspondente. Nunca edite migrações já aplicadas em produção.
