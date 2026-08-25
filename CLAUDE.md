# CLAUDE.md — Guardião da Floresta

Documento de handoff para retomada do projeto em Claude Code. Leia este arquivo por completo antes de tocar em qualquer código. Ele reflete o estado do repositório na data em que foi gerado e as decisões arquiteturais já tomadas.

## 1. Contexto

Projeto de reúso de dados abertos federais para a 2ª edição do Concurso de Reúso de Dados Abertos da Controladoria-Geral da União (Edital CGU nº 46, de 19 de junho de 2026).

Autor: Denis Moura de Oliveira Rocha (SEFAZ-AM), Mestrando FGV em Gestão e Políticas Públicas.

Objetivo: gerar alertas dirigidos a comunidades tradicionais, defensores ambientais, MPF e FUNAI quando focos de calor, alertas de desmatamento e autos de infração ambiental convergem sobre terras indígenas homologadas, unidades de conservação de proteção integral e imóveis rurais com histórico de reincidência.

Diferencial em relação a painéis oficiais existentes: os portais atuais (TerraBrasilis, painéis do IBAMA) são visualização passiva. O Guardião da Floresta cruza cinco camadas federais em um motor de regras espaciais que gera alertas acionáveis com destinatário institucional definido.

## 2. Alinhamento com o rubric do edital

O rubric do edital (item 8.2) concentra 60% do peso em relevância/impacto (peso 2) e benefício social (peso 2). O projeto foi desenhado para maximizar essas duas colunas sem sacrificar as demais.

| Critério (peso) | Como o projeto responde |
| --- | --- |
| Apresentação e usabilidade (1) | Painel MapLibre GL com filtros contextuais, cards de alerta com ação institucional embutida |
| Inovação e originalidade (1) | Composição inédita de INPE, IBAMA, FUNAI, ICMBio e IBGE em motor de regras espaciais |
| Relevância e impacto (2) | Proteção de defensores ambientais e comunidades tradicionais na Amazônia Legal |
| Benefício para a sociedade (2) | Encaminhamento direto a MPF, FUNAI e associações comunitárias |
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

**INPE, TerraBrasilis (DETER e PRODES).** Alertas de desmatamento na Amazônia Legal.

- Portal: https://terrabrasilis.dpi.inpe.br
- WFS DETER: typename e endpoint estão em `scripts/ingest_deter.py` (rotina pendente, ver seção 8)

**IBGE.** Malha municipal 2022 e códigos de município. Base já usada por Denis no projeto AmazonasDashboard.

## 4. Estado atual do repositório

Atualizado em 2026-08-24. A infraestrutura de banco ESTÁ aplicada: por decisão
de custo, o projeto vive no **schema dedicado `guardiao`** do projeto Supabase
existente `ordemcronologica` (ref `akrpeobnleeearqfgwew`, sa-east-1, PG 17),
em vez de um projeto próprio (US$ 10/mês). As 8 migrações (`guardiao_0001..0008`)
foram aplicadas via MCP e os arquivos em `supabase/migrations/` espelham o banco.
O schema `guardiao` está exposto na API REST (junto com os schemas do outro app).

Cargas estáticas CONCLUÍDAS em 2026-08-24: `municipio_ibge` = 5.570 municípios
(malha IBGE 2022 via API de Malhas v3, qualidade intermediária, áreas validadas
contra valores oficiais) e `area_protegida` = 664 TIs da FUNAI (WFS paginado —
o WAF bloqueia GetFeature sem `count`; fases reais: Regularizada 494,
Homologada 17, cobertas pela regra 2). Motor validado fim-a-fim: foco sintético
na TI Yanomami gerou FOCO_PROXIMO_TI/CRITICA e a reexecução foi idempotente;
o alerta de teste está em `alerta_gerado_arquivo`. Nota: a validação antiga
"TI ≈ 780" não vale para o layer `tis_poligonais`, que serve 664 polígonos.

Prompt 3 (2026-08-24, madrugada): primeira carga INPE real — 13.590 focos
AQUA_M-T de agosto (satélite de referência; filtro `--satelites`, default
AQUA_M-T — o CSV mensal traz TODOS os satélites, 443k linhas, e GOES-19
redetecta o mesmo fogo a cada 10 min). `municipio_ibge` vem do próprio CSV
(`municipio_id`); `uf` via RPC `enriquecer_focos()` (migração 0009, que também
criou os índices GiST funcionais em `(geom::geography)` — `explain analyze`
confirma Index Scan, sem Seq Scan). Edge Function `motor_alertas` v2 publicada
(guard por claim `role=service_role` — comparar bytes da env não funciona) e
executada em produção: 119 alertas REINCIDENCIA_H3 reais no arco do
desmatamento (MT 54, PA 31, AM 20; Altamira, São Félix do Xingu, Novo
Progresso, Colniza, Apuí, Lábrea). pg_cron ativo: `guardiao_motor_sql` xx:05
(provisório, SQL direto), refreshes das MVs xx:20/xx:25. Upgrade do motor para
o caminho HTTP+Vault: `docs/DEPLOYMENT.md` §8.

IMPORTANTE — h3-pg não existe nas builds PG17 do Supabase. O cálculo H3 res 8
mora na ingestão (pacote Python `h3`, validado por roundtrip); `foco_calor.h3_res8`
é text NOT NULL. Dedup e reincidência mantêm a mesma semântica.

O que já existe neste repositório:

- Schema completo em `supabase/migrations/`, cinco migrações numeradas
- Scripts de ingestão em `scripts/`, prontos para rodar localmente ou via GitHub Actions
- Edge Function do motor de alertas em `supabase/functions/motor_alertas/`
- Workflows GitHub Actions em `.github/workflows/`, com cron configurado
- Documentação técnica em `docs/`

O que falta e é o próximo trabalho:

1. Criar o projeto no Supabase e capturar as variáveis de conexão
2. Rodar as migrações na ordem numérica
3. Configurar os secrets do GitHub Actions
4. Executar o primeiro carregamento manual das camadas estáticas (TIs, UCs, municípios IBGE)
5. Ativar os workflows agendados
6. Criar o frontend Lovable consumindo a API do PostgREST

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
    ├── ARCHITECTURE.md
    ├── DATA_SOURCES.md
    ├── DEPLOYMENT.md
    └── EDITAL_ALIGNMENT.md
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

## 8. Backlog priorizado

Estado em 25/08/2026 (Sprint 4): itens 1, 2 e 3 CONCLUÍDOS (infra + cargas
IBGE/FUNAI/INPE/IBAMA + motor validado com 228 alertas reais); item 6
CONCLUÍDO em versão 1 (painel Lovable com dados reais, projeto 71254537);
itens 4 (DETER), 5 (ICMBio), 7 (email) e 8 (dados.gov.br — ELIMINATÓRIO)
permanecem abertos. Lista original mantida como referência:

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
