# Guardião da Floresta

Plataforma de reúso de dados abertos federais para proteção de comunidades tradicionais e defensores ambientais, com foco na Amazônia Legal e no Cerrado. A base de focos de calor é nacional; os alertas priorizam terras indígenas.

Inscrição no 2º Concurso de Reúso de Dados Abertos da Controladoria-Geral da União (Edital CGU nº 46/2026).

## O que faz

Motor de regras espaciais que cruza, hoje, quatro camadas federais carregadas — focos de calor do INPE, terras indígenas da FUNAI, malha municipal do IBGE e autos de infração do IBAMA (esta última como camada de apoio à análise, ainda sem regra própria) — e traz regras já implementadas, aguardando apenas ingestão dos dados, para alertas DETER/PRODES e unidades de conservação do ICMBio. A arquitetura foi desenhada para cinco camadas; o painel indica explicitamente o estado de cada uma. Gera alertas dirigidos, com destinatário institucional definido (MPF, FUNAI, IBAMA), quando fogo converge sobre terras indígenas.

Números verificados em 25/08/2026, 12h UTC (queries em `docs/SPRINT4_LOG.md`;
retrato completo em `docs/ESTADO_REAL.md`):

- **246 alertas** — 109 de fogo próximo ou dentro de terra indígena (81 deles críticos,
  com fogo detectado DENTRO da TI, em 21 TIs distintas) e 137 de reincidência por célula H3.
- **143.978 focos** de calor do satélite de referência AQUA_M-T, de 01/08/2025 a
  24/08/2026 — 13 meses, todos os biomas do Brasil.
- **664 terras indígenas** da camada nacional `tis_poligonais` da FUNAI e **5.570
  municípios** do IBGE.
- **13.692 autos de infração** do IBAMA lavrados entre 25/08/2025 e 22/08/2026,
  13.572 deles georreferenciados.

Duas ressalvas de leitura que valem mais que os números:

1. **Os alertas não cobrem os 13 meses.** A regra de proximidade opera em janela de 24
   horas e a de reincidência em 30 dias; a série retroativa não é reprocessada, por
   desenho. Justapor "246 alertas" e "143.978 focos" sem dizer a janela de cada um
   induz a erro.
2. **O dado é nacional, e o bioma com mais focos é o Cerrado** (39,7%), não a Amazônia
   (34,2%). O painel abre centrado na Amazônia porque é onde há mais alertas — isso é
   enquadramento, não escopo.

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

Consulte `CLAUDE.md` seção 7 para comandos e sequência.

## Estrutura

```
supabase/migrations/   # schema PostgreSQL + PostGIS
supabase/functions/    # Edge Functions (motor de alertas)
scripts/               # pipelines de ingestão em Python
.github/workflows/     # cron jobs de ingestão
docs/                  # documentação técnica
```

## API pública

Disponível hoje (anon key + header `Accept-Profile: guardiao`):

```
GET https://akrpeobnleeearqfgwew.supabase.co/rest/v1/alerta_gerado?select=id,tipo,prioridade,gatilho,geom,uf,criado_em&order=criado_em.desc&limit=100
```

GeoJSON das últimas 24h via view `vw_alertas_geojson`; polígonos simplificados de TIs via `vw_tis_mapa`.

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
