# CLAUDE.md — GeoCurupira

Documento de handoff para retomada do projeto em Claude Code.

> **Nota de histórico (27/08/2026).** O produto chamou-se "Guardião da
> Floresta" até esta data e nasceu para o concurso como **GeoCurupira, o
> guardião da floresta** — nada havia sido inscrito, então não existe
> divergência a conciliar. O rebranding é de SUPERFÍCIE: schema `guardiao`,
> tabelas, funções, jobs `guardiao_*`, env vars, workflows, project ref e a
> pasta do repositório NÃO mudam (ADR-004 em `.sprint/DECISOES.md`). As
> trilhas de auditoria (`SPRINT4_LOG.md`, `SESSAO_*.md`) mantêm o nome da
> época: log não se reescreve. Leia este arquivo por completo antes de tocar em qualquer código. Ele reflete o estado do repositório na data em que foi gerado e as decisões arquiteturais já tomadas.

## 1. Contexto

Projeto de reúso de dados abertos federais para a 2ª edição do Concurso de Reúso de Dados Abertos da Controladoria-Geral da União (Edital CGU nº 46, de 19 de junho de 2026).

Autor: Denis Moura de Oliveira Rocha (SEFAZ-AM), Mestrando FGV em Gestão e Políticas Públicas.

Objetivo: gerar alertas dirigidos a comunidades tradicionais, defensores ambientais, MPF e FUNAI quando focos de calor, alertas de desmatamento e autos de infração ambiental convergem sobre terras indígenas homologadas, unidades de conservação de proteção integral e imóveis rurais com histórico de reincidência.

Cobertura: a base de focos é **nacional** e cobre todos os biomas. No período
monitorado o Cerrado concentra 39,7% dos focos e a Amazônia 34,2%. As regras de
desmatamento (DETER/PRODES) e de unidades de conservação (ICMBio) estão
implementadas no motor e **dormentes por ausência de dado ingerido**.

Diferencial em relação a painéis oficiais existentes — e o BDQueimadas do INPE
precisa ser nomeado, porque é o concorrente mais próximo e a banca vai
perguntar. O BDQueimadas já filtra foco por terra indígena e já oferece
assinatura de alerta por email. O que ele **não** faz, e este projeto faz:

1. **Classifica por severidade** — fogo dentro do limite da TI é CRÍTICA, fogo
   a até 5 km é ALTA. O portal entrega ponto no mapa, não juízo de gravidade.
2. **Detecta reincidência** — 3 ou mais focos na mesma célula H3 de 0,74 km² em
   30 dias viram alerta próprio. Nenhum painel federal produz essa leitura, e
   ela é 152 dos 510 alertas de hoje.
3. **Prepara a peça de encaminhamento** — texto pronto, com identificador do
   alerta, datum das coordenadas, critério da regra e ressalva de que foco de
   calor não prova autoria, endereçado ao canal oficial de cada órgão.
4. **Publica os dados derivados em API aberta** — o alerta classificado vira
   insumo para terceiros, não só pixel para humano olhar.

O motor cruza hoje **quatro camadas federais carregadas** (INPE, FUNAI, IBGE e
IBAMA, esta última como camada de apoio sem regra própria). A arquitetura foi
desenhada para seis; o estado de cada uma é declarado no painel e aqui.

## 2. Alinhamento com o rubric do edital

O rubric do edital (item 8.2) concentra 60% do peso em relevância/impacto (peso 2) e benefício social (peso 2). O projeto foi desenhado para maximizar essas duas colunas sem sacrificar as demais.

| Critério (peso) | Como o projeto responde |
| --- | --- |
| Apresentação e usabilidade (1) | Painel MapLibre GL com filtros contextuais, cards de alerta com ação institucional embutida |
| Inovação e originalidade (1) | Composição inédita de INPE, IBAMA, FUNAI, ICMBio e IBGE em motor de regras espaciais |
| Relevância e impacto (2) | Proteção de defensores ambientais e comunidades tradicionais em terras indígenas de todo o país, com dado nacional e todos os biomas |
| Benefício para a sociedade (2) | Alerta classificado, com destinatário institucional e texto de encaminhamento pronto para MPF, FUNAI e IBAMA; a entrega ativa por email é o estágio seguinte, declarado como pendente |
| Replicabilidade e escalabilidade (1) | Código MIT, dados derivados CC-BY-SA, API GeoJSON pública, README com passo a passo |

O item 6.3 do edital exige cadastro no Portal Brasileiro de Dados Abertos como caso de reúso. Isso é tarefa manual da semana final e está listada em `docs/DEPLOYMENT.md`.

## 3. Fontes de dados confirmadas

Todas as URLs abaixo foram verificadas por busca em agosto de 2026. Se alguma retornar 404 ou mudar de estrutura, consulte primeiro o portal público antes de assumir problema no código.

**INPE, Programa Queimadas.** Focos de calor por satélite de referência (AQUA-MODIS), CSV atualizado a cada três horas.

- Portal: https://terrabrasilis.dpi.inpe.br/queimadas/portal/
- Download mensal Brasil: https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/mensal/Brasil/focos_mensal_br_YYYYMM.csv
- Download anual Brasil: https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/anual/Brasil/focos_br_ref_YYYY.zip
- Volume anual histórico: 136.393 focos em 2025, 278.299 em 2024, 189.901 em 2023

**IBAMA, autos de infração ambiental.** CSV compactado com autos, coordenadas, enquadramento legal, valor e situação.

- Portal: https://dadosabertos.ibama.gov.br/dataset/fiscalizacao-auto-de-infracao
- Download principal: https://stibamadadosabertosprd.blob.core.windows.net/dados-abertos/dados/SIFISC/auto_infracao/auto_infracao/auto_infracao_csv.zip
- Anexos: https://dadosabertos.ibama.gov.br/dados/SIFISC/auto_infracao/anexo/anexo_csv.zip
- Enquadramento: https://dadosabertos.ibama.gov.br/dados/SIFISC/auto_infracao/enquadramento/enquadramento_csv.zip

**FUNAI, GeoServer.** Polígonos de terras indígenas por fase administrativa.

- GeoServer: https://geoserver.funai.gov.br/geoserver/web/
- Portal de metadados: https://www.gov.br/funai/pt-br/atuacao/terras-indigenas/geoprocessamento-e-mapas
- Endpoint WFS a validar: `https://geoserver.funai.gov.br/geoserver/wfs?service=WFS&version=2.0.0&request=GetFeature&typeName=Funai:tis_poligonais&outputFormat=application/json`

**INPE, TerraBrasilis (DETER e PRODES).** Alertas de desmatamento — o DETER cobre a Amazônia Legal e o Cerrado. **Não ingerido**: a regra `DESMAT_EM_TI` existe e está dormente.

- Portal: https://terrabrasilis.dpi.inpe.br
- WFS DETER: typename e endpoint estão em `scripts/ingest_deter.py` (rotina pendente, ver seção 8)

**IBGE.** Malha municipal 2022 e códigos de município. Base já usada por Denis no projeto AmazonasDashboard.

## 4. Estado atual do repositório

Atualizado em **2026-08-31, 19h30 UTC**. O projeto **está no GitHub**:
https://github.com/emailparadenis/geocurupira, público, e a ingestão de 3 em 3
horas roda sozinha desde esta data — provada por escrita real no banco, não por
dedução. Retrato conferido contra o banco em `docs/ESTADO_REAL.md`; trilhas:
Sprint 4 em `docs/SPRINT4_LOG.md`, 25/08 em `docs/SESSAO_2026-08-25_TARDE.md`,
26/08 em `docs/SESSAO_2026-08-26.md`, 27/08 (Sprint 05) em
`docs/SESSAO_2026-08-27.md` e 31/08 em **`docs/SESSAO_2026-08-31.md`** — comece
por este último se estiver retomando o trabalho. O estado operacional do sprint
(bloqueios, ADRs, scorecard, evidências) vive em **`.sprint/`**.

### Onde o projeto vive

Por decisão de custo, no **schema dedicado `guardiao`** do projeto Supabase
existente `ordemcronologica` (ref `akrpeobnleeearqfgwew`, sa-east-1, PG 17.6),
em vez de um projeto próprio a US$ 10/mês. O schema está exposto na API REST, e
**toda chamada precisa do header `Accept-Profile: guardiao`** (e
`Content-Profile: guardiao` na escrita). Nada é herdado do `public`: grants e
policies são todos explícitos.

**29 migrações** (`guardiao_0001..0029`) aplicadas via MCP. Os arquivos em
`supabase/migrations/` espelham o banco byte a byte — o espelhamento é feito
baixando o texto de `supabase_migrations.schema_migrations`, não redigitando.

O repositório **agora está sob git** (init local em 25/08, sem remoto). Antes
não estava, o que deixava a alegação de replicabilidade do edital sem lastro.

### Dados carregados

| Tabela | Linhas | Observação |
| --- | --- | --- |
| `foco_calor` | **149.041** | 01/08/2025 a 30/08/2026, 13 meses, satélite de referência AQUA_M-T |
| `area_protegida` | **664** | Todas TI, camada nacional `tis_poligonais` da FUNAI |
| `municipio_ibge` | **5.570** | Malha IBGE 2022, API de Malhas v3 |
| `auto_infracao_ibama` | **13.692** | 25/08/2025 a 22/08/2026; 13.572 georreferenciados |
| `alerta_gerado` | **14.635** | **510 em tempo real** (358 FOCO_PROXIMO_TI, 269 críticos + 152 REINCIDENCIA_H3, em 50 TIs) e 14.125 com `origem='RETROSPECTIVA'`. Toda superfície operacional filtra `origem='TEMPO_REAL'` (migração 0033) |
| `alerta_desmatamento` | 0 | DETER/PRODES não ingerido — regra existe e está dormente |

### Três armadilhas que já custaram caro e vão morder de novo

1. **O dado é NACIONAL, não amazônico.** Com 13 meses de série, o bioma com
   mais focos é o **Cerrado (39,7%)**, não a Amazônia (34,2%). As 664 TIs são a
   camada nacional da FUNAI. Nenhum rótulo pode dizer "Amazônia Legal" para
   descrever o conjunto de dados. O mapa abre centrado na Amazônia por
   concentração de alertas — isso é enquadramento, não escopo.

2. **O mês corrente está sempre parcial.** Comparar agosto/2026 (dia 1 ao 24,
   13.590 focos) com o agosto/2025 fechado (18.106) mostraria uma **queda de
   25% que não existe**. A comparação correta é por janela equivalente — 1 a 24
   nos dois anos — e dá **alta de 9,5%** (13.590 contra 12.414). `vw_kpi_serie`
   já faz isso; o painel só precisa não esconder que o mês é parcial.

3. **Os alertas não cobrem a série histórica.** A regra de proximidade opera em
   janela de 24 horas e a de reincidência em 30 dias; a série retroativa nunca é
   reprocessada, por desenho. Justapor "510 alertas" e "146.060 focos" sem
   declarar a janela de cada um induz a erro. E **nenhum número pode ser fixado
   no código**: o total saltou de 246 para 510 numa única tarde, quando a
   ingestão do arquivo diário alimentou a janela de 24 h pela primeira vez.

5. **O arquivo diário só ganha o AQUA_M-T horas depois da passagem.** Medido em
   31/08/2026 19h20 UTC: o diário do próprio dia trazia 11.895 focos e
   **nenhum** do satélite de referência — só GOES-19, NOAA-21, NPP-375D e
   outros. A ingestão filtrou 11.895 → 0, gravou nada e **saiu em verde**. Não é
   defeito: o AQUA_M-T é um satélite só, com duas passagens diárias, e a maioria
   das 8 execuções diárias vai mesmo encontrar zero linha. Mas quem olhar só o
   ✅ do Actions vai concluir que a ingestão funciona quando ela pode não ter
   ingerido nada — **leia a linha `Upsert concluído: N linhas` no log**.

4. **O CSV mensal do INPE chega com cerca de um dia de atraso.** Medido em
   26/08/2026 23h10 UTC: o registro mais recente do arquivo mensal era de 25/08
   20h12. Como a `FOCO_PROXIMO_TI` só olha 24 horas, carga feita apenas pelo
   mensal entra **velha demais para a própria janela** e devolve zero alerta de
   proximidade — foi exatamente o que aconteceu na primeira carga de 26/08. O
   dado do dia corrente vem do arquivo **diário**, que é o que `--dia` baixa.
   Consequência operacional: a cadência de 3 em 3 horas do GitHub Actions não é
   luxo, é o que mantém a regra viva.

### h3-pg não existe nas builds PG17 do Supabase

O cálculo H3 resolução 8 mora na ingestão (pacote Python `h3`, ordem lat/lng
validada por roundtrip); `foco_calor.h3_res8` é `text not null`. O centroide de
reincidência usa `st_centroid(st_collect(geom))` dos próprios focos. Dedup e
reincidência mantêm a mesma semântica.

### Cadastro público "Seja um Guardião" (migrações 0016, 0018, 0020)

Três perfis (cidadão, liderança, instituição), double opt-in, granularidade
geográfica no município — **a tabela não tem, e não pode ganhar, coluna de
geometria**, e há teste que verifica a ausência a cada execução. Escrita só pela
anon key, com três trancas independentes: policy RLS com `with check`, grant de
INSERT **por coluna** e gatilho que reescreve todo campo de controle no
servidor. Captcha por prova de trabalho sha256 dentro do Postgres, sem terceiro
e sem secret novo. Decisões em `docs/BLOCO_A_CADASTRO.md`, texto de
consentimento em `docs/TEXTO_LGPD_CADASTRO.md`.

Auditoria independente derrubou duas propriedades declaradas e ambas foram
corrigidas na 0018: a cota de rate-limit era consumida de forma diferente por
email novo e por email já inscrito (oráculo de pertencimento), e uma corrida
deliberada devolvia 409/23505, que só aparece para email inexistente. Detalhe e
evidência em `docs/SPRINT4_LOG.md`.

**Verificado em produção e que vale para qualquer código futuro que leia IP:**
a Cloudflare **acrescenta** o IP real ao final do `x-forwarded-for` em vez de
substituir a cadeia. Pegar o primeiro elemento é pegar o que o atacante
escreveu. Use `cf-connecting-ip` (forjá-lo devolve 403 na própria borda) e, como
reserva, o **último** elemento do XFF.

### Automação

pg_cron ativo: `guardiao_motor_sql` (xx:05, SQL direto — provisório),
refreshes das MVs em xx:20, xx:25, xx:35 e xx:40, e
`guardiao_expurgo_inscricoes` às 03:17. Upgrade do motor para o caminho
HTTP+Vault: `docs/DEPLOYMENT.md` §8.

### Frontend

Projeto Lovable `71254537-1b5e-476d-8822-60f35e18f661`, React + MapLibre GL JS,
consumindo o PostgREST só com a anon key. Os invariantes do projeto estão
gravados no *project knowledge* do Lovable, para não se perderem entre sessões.

O código está espelhado em `frontend/`, sincronizado com o commit **`c8b688f7`**
do Lovable. **Sempre confira se o espelho está atrás antes de mexer nele**: o
painel vivo anda a cada mensagem enviada ao agente, e o espelho só anda quando
alguém o sincroniza.

O jeito barato e seguro de sincronizar, usado em 26/08: pedir o diff acumulado
entre o commit do espelho e o commit vivo (`get_diff` com `base_sha`), extrair
dele a lista de arquivos alterados e **aplicar os hunks por script**, em vez de
retranscrever arquivo por arquivo. Aplicação por script é byte-exata por
construção — foi transcrição manual que produziu o NBSP indevido da sessão
anterior. Onde o contexto do hunk não casar, aquele arquivo já divergia da base
e precisa ser baixado inteiro: em 26/08 foram três (`HeaderGlass.tsx`,
`__root.tsx`, `index.tsx`) de catorze.

Duas camadas base, **satélite é o padrão**: NASA GIBS e CARTO Dark Matter. O
modo claro foi implementado e **removido** em 25/08 — ver §10.1 do
`DESIGN_TOKENS.md`.

**O build autônomo deixou de ser inferência.** Em 25/08 rodou de verdade, numa
máquina que nunca tivera Node: `npm install` resolveu 321 pacotes **sem nenhum
lockfile** e `npm run build` saiu com código 0. Repetido em 26/08 depois da
ressincronização do espelho, também com código 0. É isto que sustenta o critério
de replicabilidade do edital. O que falta é **externo**: criar o repositório
público e dar push.

## 5. Decisões arquiteturais registradas

**PostGIS com SRID 4674 (SIRGAS 2000).** Padrão do IBGE e da FUNAI. Toda geometria armazenada e indexada nesse SRID. Cálculos de distância usam cast para `geography`, que faz projeção interna para grande círculo.

**H3 para deduplicação e reincidência.** Resolução 8 (aproximadamente 0,74 km² por hexágono) resolve o problema de focos de satélite retornando coordenadas ligeiramente diferentes para o mesmo incêndio em passagens distintas. A célula é calculada na ingestão pelo pacote Python `h3` (as builds PG17 do Supabase não oferecem a extensão h3-pg) e gravada como text em `foco_calor.h3_res8`; o centroide usado em alertas de reincidência é o centro real do aglomerado de focos (`st_centroid(st_collect(geom))`).

**GitHub Actions como orquestrador de ETL.** Padrão já validado por Denis no projeto `Dados_Abertos_AM`. Sem necessidade de servidor dedicado. Custos zero até o limite gratuito.

**Supabase Edge Functions em Deno para o motor de alertas.** Roda no mesmo cluster do banco, latência mínima. Alternativa (pg_cron chamando SQL puro) fica documentada em `docs/ARCHITECTURE.md` como plano B se as Edge Functions apresentarem cold-start problemático.

**MapLibre GL JS em vez de Mapbox no frontend.** Reforça critério de replicabilidade do edital (item 8.2, peso 1). Sem licenciamento oneroso.

**Row Level Security ativa em `comunidade` e `notificacao`.** Dados de contato de defensores ambientais não podem vazar. Ver `supabase/migrations/0005_rls_policies.sql`.

## 6. Estrutura do repositório

```
guardiao-floresta/
├── CLAUDE.md                     # este arquivo
├── README.md                     # documentação pública
├── LICENSE                       # MIT
├── .env.example                  # variáveis de ambiente
├── .gitignore
├── requirements.txt              # dependências Python
├── supabase/
│   ├── migrations/
│   │   ├── 0001_extensions.sql
│   │   ├── 0002_schema.sql
│   │   ├── 0003_indexes.sql
│   │   ├── 0004_regras_alerta.sql
│   │   ├── 0005_rls_policies.sql
│   │   └── 0006_helpers.sql
│   ├── config.toml
│   └── functions/
│       └── motor_alertas/
│           └── index.ts
├── scripts/
│   ├── ingest_inpe.py
│   ├── ingest_ibama.py
│   ├── ingest_funai.py
│   └── utils/
│       ├── __init__.py
│       ├── supabase_client.py
│       └── geo.py
├── .github/
│   └── workflows/
│       ├── ingest_inpe.yml
│       ├── ingest_ibama.yml
│       └── ingest_funai.yml
└── docs/
    ├── SESSAO_2026-08-31.md          # COMECE AQUI ao retomar o trabalho
    ├── SESSAO_2026-08-27.md          # sessão anterior
    ├── SESSAO_2026-08-26.md          # sessão anterior
    ├── SESSAO_2026-08-25_TARDE.md   # sessão anterior
    ├── ESTADO_REAL.md               # documentação × banco, conferido
    ├── SPRINT4_LOG.md               # trilha de auditoria da Sprint 4
    ├── ARCHITECTURE.md
    ├── DATA_SOURCES.md
    ├── DEPLOYMENT.md
    ├── DESIGN_TOKENS.md             # design system; §10.1 e §11 são histórico
    ├── EDITAL_ALIGNMENT.md
    ├── BLOCO_A_CADASTRO.md
    └── TEXTO_LGPD_CADASTRO.md
```

## 7. Comandos essenciais

Setup inicial:

```bash
# clonar
git clone <seu-repo> guardiao-floresta && cd guardiao-floresta

# ambiente Python
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# variáveis de ambiente
cp .env.example .env
# edite .env com as credenciais do seu projeto Supabase

# CLI do Supabase (se ainda não instalou)
npm install -g supabase
supabase login
supabase link --project-ref <seu-project-ref>
```

Aplicar migrações:

```bash
supabase db push
```

Executar ingestão manual (primeira carga):

```bash
python scripts/ingest_funai.py       # camadas estáticas primeiro
python scripts/ingest_inpe.py --mes atual   # série do mês; chega ~1 dia atrasada
python scripts/ingest_inpe.py --dia hoje    # dia corrente: é este que alimenta a janela de 24 h
python scripts/ingest_ibama.py --full
```

Publicar Edge Function:

```bash
supabase functions deploy motor_alertas
supabase functions invoke motor_alertas  # teste manual
```

Agendar Edge Function via pg_cron: ver `docs/DEPLOYMENT.md` seção 8 — os
jobs `guardiao_*` já estão ativos; o upgrade para o caminho HTTP usa o Vault
(nunca a service key em texto plano no `cron.job`).

Rodar as suítes de teste (precisam do `.env` carregado):

```bash
# Git Bash no Windows: o .env tem BOM, e sourcear direto quebra a 1ª linha
set -a; . <(sed '1s/^\xEF\xBB\xBF//' .env); set +a

python scripts/testes/teste_bloco_a_cadastro.py   # 20 casos do cadastro público
python scripts/testes/teste_envio_email.py        # 10 casos do plano de envio (0028/0029)
python scripts/testes/teste_links_fontes.py       # 24 links de fonte, 2 user-agents
python scripts/testes/teste_payload_api.py        # orçamento de 700 KB no 1º load
```

Build do frontend (verificado em 25/08/2026, Node 24.19.0 LTS + npm 11.17.0):

```bash
cd frontend && npm install && npm run build
```

**Node no Windows**, se a máquina não tiver: `winget install OpenJS.NodeJS.LTS`.
Não é preciso editar PATH — o instalador acrescenta `C:\Program Files\nodejs\`
ao PATH da máquina, e o Git Bash converte sozinho para `/c/Program Files/nodejs`.
É preciso, sim, **fechar o VS Code inteiro e reabrir**: abrir só uma aba nova de
terminal não resolve, porque as abas herdam o ambiente que o VS Code capturou
quando foi aberto.

## 8. Backlog priorizado

Estado em 26/08/2026, 23h30 UTC. CONCLUÍDOS: itens 1, 2 e 3 (infra, cargas
IBGE/FUNAI/INPE/IBAMA, motor validado com 510 alertas reais), item 6 em
versão 2 (painel Lovable com dados reais, cadastro público, série histórica
de 13 meses, duas camadas de mapa — satélite, que é o padrão, e cartográfica
escura; o modo claro foi implementado e removido em 25/08/2026), item 9
(frontend versionado **com build verificado de fato**) e item 13 (sanitização
do `detalhe_erro`, migração 0023).

**ABERTOS, na ordem em que valem a pena:**

| # | Item | Quem destrava | Por que importa |
| --- | --- | --- | --- |
| 8 | Cadastro no **dados.gov.br** | Denis (manual) | **ELIMINATÓRIO** — sem isto a inscrição não é admitida |
| — | ~~Repositório público + push~~ — **CONCLUÍDO 31/08** | — | https://github.com/emailparadenis/geocurupira, público. Replicabilidade fechada e a ingestão de 3 em 3 horas **rodando**: 2.981 focos entraram pelo Actions nesta data. Falta o Lovable → GitHub → Connect |
| 15 | ~~Domínio próprio e endereço de contato~~ — **email concluído 31/08**, falta só `VAPID_SUBJECT` | Denis (manual, 1 linha no `.env`) | `contato@geocurupira.org` já recebe (testado por email real). Achado importante: o domínio é gerenciado pela conta do **Lovable** no name.com — editor do projeto → Settings → Domains → geocurupira.org → Manage domain → DNS records — não por uma conta name.com pessoal; o painel não tem o recurso nativo "Email Forwarding", por isso o encaminhamento foi feito com **ImprovMX** (MX + SPF colados nesse mesmo painel). Falta só acrescentar `VAPID_SUBJECT=mailto:contato@geocurupira.org` ao `.env` local (edição manual: fora do escopo desta sessão). Os próximos registros de DNS (Resend/SPF/DKIM, item 3 do `.sprint/BLOQUEIOS.md`) vão pelo mesmo painel do Lovable, não pelo name.com direto |
| 16 | ~~Publicar o painel~~ — **CONCLUÍDO 27/08** | Denis (manual) | `is_published: true` desde a republicação de 27/08 (commit `e45b0fc5`, correção do mapa OpenFreeMap incluída); painel público em geocurupira.org, não mais só a URL de preview |
| 7 | **Email** (Resend/SMTP) | Denis (chave do provedor) | O pipeline INTEIRO existe desde 27/08 (migrações 0028–0029, Edge Functions `enviar_digest` e `resend_webhook`, suíte 10/10): digest por destinatário, idempotência de banco, supressão por bounce, simulação sem chave. Falta só o que é externo: domínio no Resend + chave (`.sprint/BLOQUEIOS.md`) |
| 14 | **Push**: falta o cliente e o envio | Código + `VAPID_SUBJECT` | Chave VAPID gerada em 26/08. Tabela `inscricao_push`, RLS, gatilho e a função `destinatarios_push_do_alerta()` prontos e testados (migrações 0024–0027). Faltam **três** peças, não uma: service worker e `pushManager.subscribe()` no painel, o POST que grava a assinatura, e o envio HTTP. Hoje o `NotificacoesAparelho.tsx` só pede permissão, e o comentário no topo dele ainda afirma que a chave e a tabela não existem — deixou de ser verdade em 26/08 |
| 10 | Rotacionar a `SUPABASE_SERVICE_ROLE_KEY` — **exige inventário antes** | Denis | A chave passou pela área de transferência. O Actions já não depende dela (usa a `geocurupira_etl` com escopo), mas o banco e o `.env` são compartilhados com o `ordemcronologica`: resetar sem levantar os consumidores derruba o vizinho. Ver `.sprint/BLOQUEIOS.md` §8 |
| 4 | DETER/PRODES | Código | Regra `DESMAT_EM_TI` existe e está dormente |
| 5 | ICMBio (UCs) | Código | Regra `FOCO_EM_UC_INTEGRAL` existe e está dormente |
| 11 | Sal do `email_hash` para o Vault | Código (migração) | Hash de PII com sal público num repositório MIT |
| 12 | Endurecer `pg_net` | Decisão do Denis | Banco compartilhado com o `ordemcronologica` |

Os itens 4 e 5 **não foram começados de propósito**: a §9 deste documento manda
não ampliar escopo antes da versão mínima inscrita, e o edital premia execução.

Acrescentados ao backlog nesta rodada:

9.  ~~Versionar o frontend neste repositório~~ — **CONCLUÍDO em 25/08/2026**,
    e o build passou a ser **verificado por execução, não por dedução**. Na
    tarde de 25/08, com Node 24.19.0 instalado do zero, `npm install` resolveu
    321 pacotes **sem nenhum lockfile presente** — situação idêntica à de quem
    clona hoje — e `npm run build` saiu com código 0, gerando cliente e SSR
    completos. `@lovable.dev/vite-tanstack-config` segue no npm público sob MIT
    (2.16.0). **O que resta neste critério é ação externa: criar o repositório
    público e dar push.**
10. **Rotacionar a `SUPABASE_SERVICE_ROLE_KEY`** (dono: Denis). A chave
    transitou pela área de transferência.
11. **Mover o sal do `email_hash` para o Vault.** Hoje é literal numa migração
    de um repositório MIT. O risco foi muito reduzido pela 0018 — o hash é
    destruído no descadastro — mas segue sendo hash de PII com sal público.
12. **Endurecer o `pg_net`** no banco compartilhado: `net.http_post` está com
    EXECUTE para PUBLIC (default do Supabase). **Não** foi mexido de propósito,
    porque o banco é compartilhado com a aplicação `ordemcronologica` e a
    mudança poderia derrubá-la. Decisão do Denis.
13. ~~**Sanitizar `notificacao.detalhe_erro`**~~ — **CONCLUÍDO em 25/08/2026**,
    migração `0023`. Três travas independentes: gatilho `BEFORE INSERT OR
    UPDATE` que redige o endereço preservando código e motivo da falha, `CHECK`
    que recusa email em claro mesmo com o gatilho desligado, e limite de 300
    caracteres. O `destinatario_hash` ganhou `CHECK` de formato (sha256 em hex
    ou `removido:<id>`), porque era a outra porta pela qual um email chegaria
    em claro à mesma tabela. A trava entrou **antes** do código que escreveria:
    `registrarNotificacao()` hoje nem preenche a coluna. Verificado com 10 casos
    adversariais — SMTP clássico, maiúsculas, JSON do provedor, `%40`, endereço
    sem TLD, dois emails na mesma mensagem — e com a inserção real recusada
    quando o hash vem em claro.

Lista original mantida como referência:

1. **Sanidade da infraestrutura.** Rodar as migrações, ingerir FUNAI e IBGE, validar que `select count(*) from area_protegida where tipo = 'TI'` retorna **664** (total do layer `tis_poligonais` da FUNAI; a estimativa antiga de ≈780 não vale para este layer).

2. **Primeira carga INPE.** Rodar `scripts/ingest_inpe.py --mes atual`. Confirmar que os índices GiST estão sendo usados via `explain analyze` em uma consulta de proximidade.

3. **Validação do motor de alertas.** Rodar a Edge Function manualmente após a carga INPE. Verificar em `select * from alerta_gerado order by criado_em desc limit 20` que os alertas fazem sentido geograficamente.

4. **Adicionar DETER/PRODES.** Criar `scripts/ingest_deter.py`. O endpoint WFS do TerraBrasilis é instável, prever retry exponencial.

5. **ICMBio unidades de conservação.** Baixar shapefile de UCs federais em https://dados.gov.br e importar. Estender `area_protegida` com `tipo = 'UC_INTEGRAL'` e `tipo = 'UC_USO_SUSTENTAVEL'`.

6. **Frontend Lovable.** Iniciar projeto novo consumindo PostgREST. Priorizar mapa, filtros e cards de alerta. Framer Motion para transições dos cards.

7. **Notificação por email.** Integrar Resend ou provedor SMTP na Edge Function. Testar com endereço próprio antes de expor cadastro público.

8. **Cadastro no dados.gov.br.** Submeter como caso de reúso conforme item 6.3 do edital.

## 9. Coisas para NÃO fazer

- Não commitar `.env` nem arquivos com service_role key. Verifique `.gitignore` antes do primeiro push.
- Não use o service_role key no frontend. Ele bypassa RLS e comprometeria dados de defensores.
- Não deletar registros de `alerta_gerado`. Existe valor histórico para análise de recorrência. Se precisar limpar, arquive em uma tabela `alerta_gerado_arquivo`.
- Não altere o SRID das geometrias sem migração explícita. Reprojeção parcial vai corromper consultas espaciais silenciosamente.
- Não amplie o escopo antes de ter a versão mínima funcional inscrita no concurso. O edital premia execução, não ambição.

## 10. Referências normativas

- Edital CGU nº 46, de 19 de junho de 2026, publicado no DOU Seção 3, nº 115, terça-feira, 23 de junho de 2026
- Lei nº 14.600/2023 (Lei Orgânica da CGU)
- Lei nº 12.527/2011 (Lei de Acesso à Informação)
- Decreto nº 8.777/2016 (Política de Dados Abertos do Executivo Federal)
