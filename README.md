# GeoCurupira, o guardião da floresta

Plataforma de reúso de dados abertos federais para proteção de comunidades tradicionais e defensores ambientais em todo o território nacional, em todos os biomas. A base de focos de calor é nacional — no período monitorado o Cerrado concentra mais focos que a Amazônia — e os alertas priorizam terras indígenas. Painel público: https://geocurupira.org

Inscrição no 2º Concurso de Reúso de Dados Abertos da Controladoria-Geral da União (Edital CGU nº 46/2026).

## O que faz

Motor de regras espaciais que cruza, hoje, quatro camadas federais carregadas — focos de calor do INPE, terras indígenas da FUNAI, malha municipal do IBGE e autos de infração do IBAMA (esta última como camada de apoio à análise, ainda sem regra própria) — e traz regras já implementadas, aguardando apenas ingestão dos dados, para alertas DETER/PRODES e unidades de conservação do ICMBio. A arquitetura foi desenhada para seis camadas; o painel indica explicitamente o estado de cada uma. Gera alertas dirigidos, com destinatário institucional definido (MPF, FUNAI, IBAMA), quando fogo converge sobre terras indígenas.

Números verificados em 31/08/2026, por consulta direta ao banco — e em deriva
proposital: a ingestão automática roda de 3 em 3 horas, então confira os
valores vivos pela API aberta abaixo, não por este parágrafo:

- **743 alertas em tempo real** — 555 de fogo próximo ou dentro de terra indígena (412
  deles críticos, com fogo detectado DENTRO da TI) e 188 de reincidência por célula H3,
  alcançando 87 TIs distintas em 14 UFs.
- **149.041 focos** de calor do satélite de referência AQUA_M-T, de 01/08/2025 a
  30/08/2026 — 13 meses, todos os biomas do Brasil.
- **664 terras indígenas** da camada nacional `tis_poligonais` da FUNAI e **5.570
  municípios** do IBGE.
- **13.692 autos de infração** do IBAMA lavrados entre 25/08/2025 e 22/08/2026,
  13.572 deles georreferenciados.

Três ressalvas de leitura que valem mais que os números:

1. **Os alertas não cobrem os 13 meses.** A regra de proximidade dispara quando o foco
   chega à base (janela de ingestão de 24 h, idade máxima de 72 h do fogo — migração
   `0035`, tolerante à latência medida do AQUA_M-T) e a de reincidência opera em 30
   dias; a série retroativa não é reprocessada como tempo real, por desenho. Justapor
   "743 alertas" e "149.041 focos" sem dizer a janela de cada um induz a erro.
2. **O dado é nacional, e o bioma com mais focos é o Cerrado** (39,6%), não a Amazônia
   (34,6%). O painel abre centrado na Amazônia porque é onde há mais alertas — isso é
   enquadramento, não escopo.
3. **A tabela `alerta_gerado` guarda duas origens.** `origem='TEMPO_REAL'` são os
   alertas emitidos pelo motor em produção; `origem='RETROSPECTIVA'` são ~14 mil
   alertas reconstruídos sobre a série histórica com a mesma regra em janela fechada,
   para leitura analítica (migrações `0030`–`0033` documentam o método). Toda
   superfície operacional — painel, API de alertas, notificações — filtra
   `TEMPO_REAL`; consulta direta à tabela deve filtrar por `origem`.

## Fontes de dados

Todas as fontes são federais, oficiais e de acesso livre.

Em uso:

- INPE, Programa Queimadas (focos de calor; o CSV mensal contém todos os satélites e a ingestão filtra para o satélite de referência AQUA_M-T, padrão de comparabilidade histórica do INPE): https://terrabrasilis.dpi.inpe.br/queimadas/portal/
- FUNAI, GeoServer (camada nacional `tis_poligonais`, 664 polígonos de terras indígenas): https://geoserver.funai.gov.br/geoserver/web/
- IBGE, malha municipal 2022 (API de Malhas v3)
- IBAMA, autos de infração — ingeridos como camada de apoio à análise, ainda sem exibição no painel e sem regra de alerta própria: https://dadosabertos.ibama.gov.br/dataset/fiscalizacao-auto-de-infracao

Planejadas (regras implementadas no motor, ingestão pendente):

- INPE, TerraBrasilis DETER/PRODES (regra DESMAT_EM_TI): https://terrabrasilis.dpi.inpe.br
- ICMBio, unidades de conservação federais (regra FOCO_EM_UC_INTEGRAL)

## Stack

- Banco: Supabase (PostgreSQL 17 + PostGIS; índice H3 resolução 8 calculado na ingestão via biblioteca `h3` Python — as builds PG17 do Supabase não oferecem h3-pg). Schema dedicado `guardiao`; API via PostgREST com header `Accept-Profile: guardiao`
- Ingestão: Python 3.11 orquestrado por GitHub Actions
- Motor de alertas: Supabase Edge Functions (Deno)
- Frontend: Lovable + React + MapLibre GL JS + Framer Motion
- Licença: MIT no código, CC-BY-SA nos dados derivados

## Instalação

```bash
git clone https://github.com/emailparadenis/geocurupira.git && cd geocurupira

# ambiente Python
python -m venv .venv
source .venv/bin/activate    # Windows (Git Bash): source .venv/Scripts/activate
pip install -r requirements.txt

# variáveis de ambiente
cp .env.example .env         # edite com as credenciais do seu projeto Supabase

# migrações (CLI do Supabase)
supabase link --project-ref <seu-project-ref>
supabase db push

# primeira carga, nesta ordem
python scripts/ingest_funai.py              # camadas estáticas primeiro
python scripts/ingest_ibge.py
python scripts/ingest_inpe.py --mes atual   # série do mês; o CSV chega ~1 dia atrasado
python scripts/ingest_inpe.py --dia hoje    # dia corrente: é o que mantém o alerta perto do fato
python scripts/ingest_ibama.py --apply    # conciliação integral, exige IBAMA_DATABASE_URL (docs/DEPLOYMENT.md §13)

# frontend (Node LTS)
cd frontend && npm install && npm run build
```

As suítes de verificação vivem em `scripts/testes/` e precisam do `.env`
carregado no ambiente.

## Operação contínua — três coisas que enganam quem replica

1. **Run verde no Actions não prova linha ingerida.** O arquivo diário do INPE
   só ganha o satélite de referência AQUA_M-T horas depois da passagem; a
   maioria das execuções de 3 em 3 horas filtra tudo e grava zero linha — e sai
   verde, porque zero não é erro. Leia a linha `Upsert concluído: N linhas` no
   log do run.
2. **O CSV mensal chega com ~1 dia de atraso.** Desde a migração `0035` a regra
   de proximidade tolera essa latência — dispara pela chegada do dado, com idade
   máxima de 72 h do fogo —, mas é o arquivo diário (`--dia hoje`), na cadência
   de 3 em 3 horas, que mantém o alerta próximo do fato.
3. **O mês corrente está sempre parcial.** Comparar o mês em curso com o mesmo
   mês fechado do ano anterior fabrica uma queda que não existe. A comparação
   correta é por janela equivalente (dia 1 ao dia N nos dois anos) — a view
   `vw_kpi_serie` já a entrega pronta.

## Estrutura

```
supabase/migrations/   # schema PostgreSQL + PostGIS
supabase/functions/    # Edge Functions (motor de alertas)
scripts/               # pipelines de ingestão em Python
.github/workflows/     # cron jobs de ingestão
docs/                  # documentação técnica
```

## API pública

Os dados derivados são servidos por PostgREST. A chave abaixo é a **anon key**,
publicável por desenho — ela já vai no bundle do painel e não abre nada que a
RLS proteja. Sem ela a API devolve 401, e uma "API pública" que ninguém
consegue chamar não é pública. Copie e cole:

```bash
ANON="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFrcnBlb2JubGVlZWFycWZnd2V3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg4OTM2NzEsImV4cCI6MjA5NDQ2OTY3MX0.kIw5Fuq0M_0CE9umOSeGPJIyNZ1-NPtgn1Ca3O3XTx4"

curl -sS "https://akrpeobnleeearqfgwew.supabase.co/rest/v1/alerta_gerado?select=id,tipo,prioridade,origem,gatilho,geom,uf,criado_em&origem=eq.TEMPO_REAL&order=criado_em.desc&limit=100" \
  -H "Accept-Profile: guardiao" -H "apikey: $ANON"
```

Outras rotas de leitura, com os mesmos dois cabeçalhos:

| Rota | O que devolve |
| --- | --- |
| `vw_alertas_geojson` | GeoJSON dos alertas das últimas 24 h |
| `vw_tis_mapa` | Polígonos das 664 TIs, simplificados no servidor |
| `vw_kpi_serie` | Uma linha: mês corrente, mesma janela do ano anterior, 12 meses |
| `mv_serie_focos_mensal` | Série mensal de focos e de focos dentro de TI |
| `vw_kpi_cobertura` | TIs na base × TIs cobertas pela regra × TIs com fogo dentro |
| `vw_ufs_alertas` | Contagem de alertas por UF |
| `vw_estado_envio` | Se o envio de email por parte do sistema já está ativo |

Tudo somente leitura. As tabelas com dado de contato — `comunidade`,
`notificacao`, `inscricao_alerta`, `desafio_pow`, `tentativa_cadastro` —
respondem **401** para esta chave. Isso é o comportamento correto, e está
verificado a cada execução de `scripts/testes/teste_bloco_a_cadastro.py`.

## Como contribuir

Este é um projeto de interesse público. Pull requests são bem-vindos, especialmente para:

- Novas fontes de dados abertos federais
- Novas regras de alerta
- Integração com sistemas de notificação de órgãos parceiros
- Traduções para línguas indígenas

## Licença

Código sob licença MIT. Dados derivados sob CC-BY-SA 4.0. As bases originais mantêm suas licenças de origem.

## Contato

Denis Moura de Oliveira Rocha, Manaus, AM.
