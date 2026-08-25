# Arquitetura

## Visão em camadas

```
+-----------------------------------------------------------+
| Frontend público (Lovable + React + MapLibre + Framer)    |
+-----------------------------------------------------------+
                        ↓ REST / GeoJSON
+-----------------------------------------------------------+
| PostgREST (Supabase)                                      |
| exposição automática das tabelas + views + RLS            |
+-----------------------------------------------------------+
                        ↓
+-----------------------------------------------------------+
| PostgreSQL + PostGIS + h3-pg + pg_cron + pg_net           |
| tabelas, índices GiST, views materializadas, funções SQL  |
+-----------------------------------------------------------+
       ↑                            ↑
       | RPC                        | HTTP invoke
       |                            |
+-------------------+       +---------------------+
| Motor de alertas  |       | Edge Function       |
| (funções SQL)     | ←→→→→→| motor_alertas       |
+-------------------+       | (Deno, agenda pg_cron)|
                            +---------------------+
       ↑
       | upsert em lote via REST
       |
+-----------------------------------------------------------+
| GitHub Actions — pipelines Python                         |
| ingest_inpe, ingest_ibama, ingest_funai, ingest_ibge       |
+-----------------------------------------------------------+
       ↑
       | HTTP GET / WFS
       |
+-----------------------------------------------------------+
| Fontes federais: INPE, IBAMA, FUNAI, ICMBio, IBGE         |
+-----------------------------------------------------------+
```

## Justificativa das escolhas

### PostGIS com SRID 4674

O SIRGAS 2000 é o padrão nacional adotado pelo IBGE e pela FUNAI. Manter tudo no mesmo SRID evita reprojeções silenciosas que corrompem consultas espaciais. Distâncias métricas usam cast para `geography`, que aplica o cálculo de grande círculo internamente.

### Deduplicação por H3 resolução 8

Focos de calor detectados por diferentes satélites (AQUA, TERRA, NOAA, VIIRS) frequentemente retornam coordenadas ligeiramente distintas para o mesmo incêndio. Deduplicar por coordenada crua é fútil. H3 resolução 8 cria hexágonos de aproximadamente 0,74 km², granularidade adequada para o problema. As builds PG17 do Supabase não oferecem a extensão h3-pg: a célula é calculada NA INGESTÃO pela biblioteca `h3` do Python (ordem lat/lng validada por roundtrip) e gravada como `text not null` em `foco_calor.h3_res8`; centroides de reincidência usam `st_centroid(st_collect(geom))` dos próprios focos.

### Motor de regras em SQL, orquestração em Edge Function

Cada regra é uma função PL/pgSQL. A vantagem é dupla: performance (o motor roda dentro do banco, sem round-trip de rede) e legibilidade (regras são leitura direta de SQL, sem ORM intermediário). A Edge Function em Deno serve como orquestrador, chamando `executar_todas_regras()` e depois processando notificações por email.

Alternativa avaliada e rejeitada: motor inteiro em Python rodando em Cloud Function. Descartada por latência adicional (todo dado teria que sair e voltar) e por afastar a lógica de negócio da fonte de verdade.

### Idempotência das regras

Garantida por índices UNIQUE parciais em `alerta_gerado` (`uq_alerta_foco_area`, `uq_alerta_desmat_area`) combinados com `on conflict do nothing`. Se a Edge Function rodar duas vezes na mesma hora (retry manual, falha de rede), nenhum alerta duplicado é criado.

O `not exists` sozinho não bastava e foi mantido apenas onde não há chave natural (`REINCIDENCIA_H3`, deduplicada por janela de 7 dias). O motivo: quando N áreas protegidas casam com o mesmo foco na mesma execução — UCs sobrepostas, ou o mesmo polígono duplicado por uma ingestão anterior — as N linhas avaliam o `not exists` contra a mesma snapshot, todas passam, e nenhuma vê as outras. A restrição precisa estar no banco, não na consulta.

### Views materializadas com REFRESH CONCURRENTLY

`mv_focos_municipio_30d` e `mv_reincidencia_h3_30d` alimentam o dashboard. O REFRESH CONCURRENTLY exige índice UNIQUE em cada view, já criado no schema. Custo aceito: o refresh é mais lento, mas as queries do painel público nunca ficam bloqueadas.

O refresh **não** pode morar dentro de `executar_todas_regras()`. O PostgreSQL chama `PreventInTransactionBlock()` nesse comando e o corpo de uma função é sempre um bloco de transação, então a chamada aborta com *REFRESH MATERIALIZED VIEW CONCURRENTLY cannot be executed from a function* — derrubando por rollback todos os alertas inseridos antes dela. Os dois refreshes são jobs próprios no pg_cron, defasados do motor. Ver `DEPLOYMENT.md` §8.

### Row Level Security separando público de sensível

Dados agregados (focos, autos, TIs, alertas) são de interesse público e ficam abertos via anon key. Dados de contato de comunidades e defensores exigem autenticação e escopo por `auth.uid()`. O service_role key, usado pelos scripts de ingestão, bypassa RLS e nunca deve chegar ao frontend.

## Plano B para Edge Functions

Se as Edge Functions apresentarem cold-start problemático em produção, substituir por `pg_cron` chamando diretamente `executar_todas_regras()`:

```sql
select cron.schedule(
  'motor_alertas_hourly',
  '0 * * * *',
  $$select executar_todas_regras();$$
);
```

Nesse cenário, as notificações por email ficariam a cargo de um pequeno job Python separado que consulta `alerta_gerado` a cada hora.

## Anti-patterns evitados

**ORM entre ingestão e banco.** Todo insert é REST direto no PostgREST em lotes de 500 linhas. Isso é ordens de grandeza mais rápido que ORM row-by-row.

**Reprojeção implícita.** Toda geometria é armazenada em 4674. Nenhuma conversão silenciosa acontece na leitura ou escrita.

**Estado no cliente para paginação de mapa.** O frontend usa clustering nativo do MapLibre. Nenhuma tentativa de manter índice espacial no navegador.

**Notificação sem hash.** O campo `destinatario_hash` guarda SHA-256 do email para auditoria sem expor PII no log.

## Basemaps do painel (decisão da Sprint 4)

Satélite: NASA GIBS (MODIS true color, mosaico diário, domínio público,
atribuição "NASA EOSDIS GIBS"). Cartográfico escuro: CARTO Dark Matter com
atribuição OSM+CARTO — gratuito para uso não comercial; como é dependência
de terceiro revogável, o plano B de replicabilidade é basemap
auto-hospedável (OpenFreeMap ou Protomaps). Mapbox/Google vedados por
licenciamento. Glyphs de fonte do mapa auto-hospedados no próprio painel.

## Scripts de ingestão que existem, e o que falta

O diagrama acima lista apenas o que está no repositório. Para não repetir o
erro de desenhar caixa vazia:

| Script | Estado | Alimenta |
| --- | --- | --- |
| `scripts/ingest_inpe.py` | existe e roda | `foco_calor` |
| `scripts/ingest_funai.py` | existe e roda | `area_protegida` (TIs) |
| `scripts/ingest_ibge.py` | existe e roda | `municipio_ibge` |
| `scripts/ingest_ibama.py` | existe e roda | `auto_infracao_ibama` |
| `ingest_deter.py` | **NÃO EXISTE** | alimentaria `alerta_desmatamento`; a regra `DESMAT_EM_TI` está pronta e dormente |
| `ingest_icmbio.py` | **NÃO EXISTE** | alimentaria `area_protegida` com UCs; a regra `FOCO_EM_UC_INTEGRAL` está pronta e dormente |
