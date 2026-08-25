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
   - `h3` e `h3_postgis`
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
python scripts/ingest_ibama.py --delta 90d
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

## Rollback

Para reverter uma migração, sempre gere uma nova migração `NNNN_rollback_XXXX.sql` com o DROP correspondente. Nunca edite migrações já aplicadas em produção.
