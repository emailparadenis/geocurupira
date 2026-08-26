# CLAUDE.md — Guardião da Floresta

Documento de handoff para retomada do projeto em Claude Code. Leia este arquivo por completo antes de tocar em qualquer código. Ele reflete o estado do repositório na data em que foi gerado e as decisões arquiteturais já tomadas.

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
   ela é 137 dos 246 alertas de hoje.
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

Atualizado em **2026-08-25, 17h30 UTC**. Retrato conferido contra o banco em
`docs/ESTADO_REAL.md`; trilha de auditoria da Sprint 4 em `docs/SPRINT4_LOG.md`
e da sessão da tarde em **`docs/SESSAO_2026-08-25_TARDE.md`** — comece por este
último se estiver retomando o trabalho.

### Onde o projeto vive

Por decisão de custo, no **schema dedicado `guardiao`** do projeto Supabase
existente `ordemcronologica` (ref `akrpeobnleeearqfgwew`, sa-east-1, PG 17.6),
em vez de um projeto próprio a US$ 10/mês. O schema está exposto na API REST, e
**toda chamada precisa do header `Accept-Profile: guardiao`** (e
`Content-Profile: guardiao` na escrita). Nada é herdado do `public`: grants e
policies são todos explícitos.

**27 migrações** (`guardiao_0001..0027`) aplicadas via MCP. Os arquivos em
`supabase/migrations/` espelham o banco byte a byte — o espelhamento é feito
baixando o texto de `supabase_migrations.schema_migrations`, não redigitando.

O repositório **agora está sob git** (init local em 25/08, sem remoto). Antes
não estava, o que deixava a alegação de replicabilidade do edital sem lastro.

### Dados carregados

| Tabela | Linhas | Observação |
| --- | --- | --- |
| `foco_calor` | **143.978** | 01/08/2025 a 24/08/2026, 13 meses, satélite de referência AQUA_M-T |
| `area_protegida` | **664** | Todas TI, camada nacional `tis_poligonais` da FUNAI |
| `municipio_ibge` | **5.570** | Malha IBGE 2022, API de Malhas v3 |
| `auto_infracao_ibama` | **13.692** | 25/08/2025 a 22/08/2026; 13.572 georreferenciados |
| `alerta_gerado` | **246** | 109 FOCO_PROXIMO_TI (81 críticos) + 137 REINCIDENCIA_H3 |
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
   reprocessada, por desenho. Justapor "246 alertas" e "143.978 focos" sem
   declarar a janela de cada um induz a erro. E **nenhum número pode ser fixado
   no código**: o total foi de 228 para 246 sozinho, durante o próprio sprint,
   quando o cron rodou depois da carga histórica.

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

O código está espelhado em `frontend/`, sincronizado com o commit **`2809c334`**
do Lovable. **Sempre confira se o espelho está atrás antes de mexer nele**: o
painel vivo anda a cada mensagem enviada ao agente, e o espelho só anda quando
alguém o sincroniza. O jeito rápido de medir a defasagem é procurar marcadores
do código novo dentro de `frontend/src` em vez de baixar os 42 arquivos.

Duas camadas base, **satélite é o padrão**: NASA GIBS e CARTO Dark Matter. O
modo claro foi implementado e **removido** em 25/08 — ver §10.1 do
`DESIGN_TOKENS.md`.

**O build autônomo deixou de ser inferência.** Em 25/08 rodou de verdade, numa
máquina que nunca tivera Node: `npm install` resolveu 321 pacotes **sem nenhum
lockfile** e `npm run build` saiu com código 0. É isto que sustenta o critério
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
    ├── SESSAO_2026-08-25_TARDE.md   # COMECE AQUI ao retomar o trabalho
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
python scripts/ingest_inpe.py --mes atual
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

Estado em 25/08/2026, 17h30 UTC. CONCLUÍDOS: itens 1, 2 e 3 (infra, cargas
IBGE/FUNAI/INPE/IBAMA, motor validado com 246 alertas reais), item 6 em
versão 2 (painel Lovable com dados reais, cadastro público, série histórica
de 13 meses, duas camadas de mapa — satélite, que é o padrão, e cartográfica
escura; o modo claro foi implementado e removido em 25/08/2026), item 9
(frontend versionado **com build verificado de fato**) e item 13 (sanitização
do `detalhe_erro`, migração 0023).

**ABERTOS, na ordem em que valem a pena:**

| # | Item | Quem destrava | Por que importa |
| --- | --- | --- | --- |
| 8 | Cadastro no **dados.gov.br** | Denis (manual) | **ELIMINATÓRIO** — sem isto a inscrição não é admitida |
| — | **Repositório público + push** | Denis (manual) | Fecha replicabilidade; o código já está pronto e compila |
| 7 | **Email** (Resend/SMTP) | Denis (chave do provedor) | Sem ele o cadastro grava e não entrega nada. A trava de PII (item 13) já está pronta |
| 14 | **Push**: falta só o envio HTTP | Código + `VAPID_SUBJECT` | Chave VAPID gerada em 26/08. Tabela `inscricao_push`, RLS, gatilho e a função `destinatarios_push_do_alerta()` prontos e testados (migrações 0024–0027). **Falta o envio HTTP**, que depende do `VAPID_SUBJECT` — o mesmo contato pendente do bloco LGPD — e de uma assinatura real de navegador para verificar de ponta a ponta |
| 10 | Rotacionar a `SUPABASE_SERVICE_ROLE_KEY` | Denis (painel Supabase) | A chave passou pela área de transferência |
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

1. **Sanidade da infraestrutura.** Rodar as migrações, ingerir FUNAI e IBGE, validar que `select count(*) from area_protegida where tipo = 'TI'` retorna próximo de 780 (número aproximado de TIs no Brasil).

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
