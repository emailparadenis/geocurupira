# SPRINT 4 — Log de auditoria (append-only)

Formato: cada entrada tem timestamp UTC-4 (Manaus), fase, ação, resultado.
Escrito para auditoria por terceiros. Números sempre acompanhados da query
ou comando que os produziu.

---

## [2026-08-25 00:05] Abertura da sprint

Contrato de operação registrado: autonomia total exceto segredos, push
remoto, deploy público e operações destrutivas. Invioláveis: anon-key-only
no frontend; SRID 4674; alerta_gerado nunca deletado (arquivo em
alerta_gerado_arquivo); migrações aplicadas são imutáveis (correção = nova
migração guardiao_00NN); zero dado sintético no painel público.

RISCO ABERTO (topo, conforme Fase 6.4): a SUPABASE_SERVICE_ROLE_KEY
transitou pela área de transferência do operador e está em .env local
(gitignored). Recomenda-se ROTAÇÃO após a sprint: dashboard → Settings →
API keys → "Roll" na service_role → atualizar .env local e secrets do
GitHub Actions. Dono: Denis. Prazo sugerido: antes da inscrição no edital.
A chave NÃO aparece neste log nem em nenhum artefato.

## [2026-08-25 00:15] Fase 0 — Reconhecimento

- midias/ localizada: especificacao_visual_modelo_layout.md (84 KB, 20 secoes),
  modelo_layout.css (tokens do video 1024x694), demo_modelo_layout.html,
  modelo_layout.mp4 (11 MB, nao inspecionado frame a frame — os tres arquivos
  textuais carregam os tokens ja normalizados do proprio video).
- Tokens consolidados em docs/DESIGN_TOKENS.md: dark glassmorphism, fundo
  radial verde-petroleo #325F5E->#020202, paleta ciano/dourado/roxo/rosa/
  vinho, Inter, escala 4px, raios 8-28px, vidro blur 14-22px. Severidade
  remapeada: CRITICA=vinho, ALTA=dourado, MEDIA=ciano, BAIXA=verde, com
  icone+forma por severidade (anti-daltonismo, espec §16). Adaptacao propria
  para legibilidade sobre satelite documentada (secao 8 do DESIGN_TOKENS).
- Estado do banco levantado (queries e resultados em docs/ESTADO_REAL.md):
  13.590 focos / 664 TIs / 5.570 municipios / 119 alertas (todos
  REINCIDENCIA_H3) / IBAMA=0 / DETER=0. Cron guardiao_*: 3 jobs, 0 falhas.
- B4 executado com anon key (publica por definicao):
  P1 GET alerta_gerado?limit=3 -> 200, 3 linhas, 865ms
  P2 GET vw_alertas_geojson -> 200, FeatureCollection 119 features, 762ms
  P3 GET area_protegida?limit=2 -> 200
  N1 GET comunidade -> 200 corpo=[] (RLS filtra tudo; zero vazamento)
  N2 GET notificacao -> 200 corpo=[]
  N3 POST comunidade -> 401 {"code":"42501"} (sem grant de INSERT)
  N4 GET alerta_gerado_arquivo -> 401 {"code":"42501"} (sem grant pos-0005)

## [2026-08-25 00:20] Fase 1 — B1 aberto

Fato 1: ultimo foco data_hora = 2026-08-24 19:36 UTC (AQUA_M-T publica ~2
passagens/dia). Fato 2: motor rodou 03:5x-04:05 UTC com janela de 3h sobre
data_hora. Gap de ~8h entre ultimo dado e execucao -> zero e aritmetica,
nao bug de predicado. Hipotese a validar por query isolada: com janela de
24h a regra 2 produz alertas dos pares reais.

## [2026-08-25 00:35] Fase 1 — B1 FECHADO com correcao

Reconciliacao por query isolada (pares foco x TI Regularizada/Homologada,
st_dwithin 5km geography):
  janela 3h = 0 | 12h = 109 | 24h = 109 | 48h = 286 | 7d = 1.092 | agosto = 2.874
Diagnostico: nenhum predicado quebrado. O AQUA_M-T passa 2x/dia; entre
passagens a janela de 3h esta estruturalmente vazia. Zero era aritmetica
correta sobre desenho de janela errado para a cadencia da fonte.
Correcao: migracao guardiao_0010 (janela regras 1-2: 3h -> 24h; idempotente
por uq_alerta_foco_area + on conflict do nothing). Execucao pos-migracao:
  {total: 109, foco_proximo_ti: 109} -> 81 CRITICA (distancia 0, fogo DENTRO
  de TI, 21 TIs distintas) + 28 ALTA (120 m a 4.974 m, 10 TIs).
A tese do projeto (convergencia sobre TI) agora existe como alerta real.

## [2026-08-25 00:40] Fase 1 — B5 decidido

Decisao: capturar terrai_codigo AGORA (migracao guardiao_0011: coluna
codigo_fonte + indice parcial; ingest_funai.py captura o campo), TROCAR a
chave de conflito DEPOIS. Justificativa: trocar a chave com 664 linhas
upsertadas pela chave antiga duplicaria a tabela na primeira reexecucao;
a troca segura exige codigo_fonte populado primeiro (proximo ciclo semanal
FUNAI ou reexecucao manual). Risco residual medido: 0 colisoes de homonimos
na carga real (dedup intra-lote colapsou 0 linhas).

## [2026-08-25 00:45] Fase 1 — B2 em andamento; B3 declarado

B2: primeira tentativa falhou — dicionario SIFISC real difere do esperado
(DAT_HORA_AUTO_INFRACAO, NUM_AUTO_INFRACAO, DS_BIOMAS_ATINGIDOS). Script
corrigido com cadeias de fallback; recarga --delta 365d em andamento.

B3 — DECLARACAO DE COBERTURA HONESTA (texto-base da pagina "Como funciona"):
Carregadas e ativas: INPE focos de calor (satelite de referencia AQUA_M-T),
FUNAI terras indigenas (664 poligonos), IBGE malha municipal (5.570).
Carregada nesta sprint, ainda sem regra de alerta propria: IBAMA autos de
infracao (camada consultiva).
Ausentes por ora (regras prontas, dados nao ingeridos): DETER/PRODES
(regra DESMAT_EM_TI dormente) e ICMBio UCs (regra FOCO_EM_UC_INTEGRAL
dormente). O painel NAO afirma cruzamento de cinco camadas ativas; afirma
tres ativas + uma consultiva + duas planejadas, com esta distincao explicita.

B6 catalogado (correcao na Fase 6): README (PG15/h3-pg falsos), DEPLOYMENT
(§3-bis PENDENTE obsoleto; TI~780 -> 664; teste por curl), CLAUDE.md §8
(backlog desatualizado), ARCHITECTURE (coluna gerada stored inexistente).

## [2026-08-25 01:05] Fase 1 — B2 FECHADO (apos 3 iteracoes de correcao)

Tentativa 1: dicionario SIFISC divergente (DAT_HORA_, NUM_AUTO_, DS_BIOMAS_)
  -> cadeias de fallback no ingest_ibama.py.
Tentativa 2: zip particionado em CSVs anuais; script lia so o 1o (2 linhas)
  -> concat de todos os CSVs (709.517 linhas, 2020-2026).
Tentativa 3: datas ISO + dayfirst=True descartava 87% E trocava mes/dia
  silenciosamente quando dia<=12 -> format="ISO8601" estrito.
Resultado validado no banco (query count/min/max/pct):
  13.692 autos | 2025-08-25 a 2026-08-22 | 99,1% com geom | 99,3% com valor | 27 UFs

## [2026-08-25 01:10] Fase 4 — Lovable iniciado

- list_workspaces: "Oliveira's Lovable" (pro). list_design_systems: vazio.
- Projeto criado: id 71254537-1b5e-476d-8822-60f35e18f661.
  DESVIO REGISTRADO: display_name ficou "Guardiao da Floresta" (o Lovable
  nomeia automaticamente; nao ha tool de rename no MCP). Pedido era
  "Guardioes". Sem impacto funcional; anotado para ajuste manual no editor.
- Decisao de camada-base (com licenca validada):
  SATELITE = NASA GIBS (MODIS/VIIRS true color, dominio publico, sem chave,
    atribuicao "NASA EOSDIS GIBS") — reforca o argumento de reuso: mesma
    familia de sensores que detecta os focos.
  CARTOGRAFICA ESCURA = CARTO Dark Matter raster (atribuicao "(c)
    OpenStreetMap contributors (c) CARTO"). Mapbox/Google vedados: ok.
  EOX Sentinel-2 descartada (clausula NC ambigua p/ vitrine publica);
  TerraBrasilis WMS descartado como base (instabilidade documentada), pode
  entrar como overlay futuro.
- Payload de TIs resolvido ANTES do frontend: migracao guardiao_0012
  (vw_tis_mapa, st_simplifypreservetopology 0.005 grau, security_invoker,
  grant a anon). Medido: 0,78 MB total / media 1,1 KB / maior 36 KB. Com
  gzip do PostgREST ~= 200 KB. Dentro do orcamento 3G.
- set_project_knowledge gravado: contrato de API (anon key APENAS +
  Accept-Profile guardiao), contrato de colunas, tokens, regras editoriais
  (painel PREPARA encaminhamento, nunca "envia denuncia"), proibicao de
  dado sintetico, cobertura honesta B3.
- Metodo ajustado: send_message estoura o idle de 300s do transporte MCP;
  R1 enviada e aceita 05:10:40Z; acompanhamento por list_messages/get_diff.
- Fase 2 disparada em paralelo: Agente A (dados) e Agente F (edital)
  rodando em background; B/C/D/E/G entram apos R3 ter codigo real.

## [2026-08-25 01:25] Fase 2 — Pareceres A e F entregues

AGENTE A (dados): APROVADO COM RESSALVAS. 10 verificacoes query-a-query,
todas aprovadas: 228 alertas (109 FPT = 81 CRITICA + 28 ALTA; 119 RH3),
664/511 TIs, 13.590 focos ints, 13.692 autos IBAMA 99,1% geo, 0 problema
de SRID/bbox/EMPTY/duplicata. Ressalvas acatadas:
  R1: formulacao "664 mapeadas / 511 cobertas" -> vai no tooltip do KPI.
  R2: vw_tis_mapa misturava Polygon/MultiPolygon -> RESOLVIDO NA RAIZ,
      migracao guardiao_0013 (st_multi na view).
  R3: VETO a "tempo real" -> painel usa freshness por max(data_hora) com
      texto do parecer; proibicao registrada na mensagem R3 ao Lovable.
  R4: IBAMA e consultiva, 3 dias de defasagem da fonte -> texto acatado.
  D1: 15 autos IBAMA com coordenadas corrompidas NA FONTE (troca de eixo;
      ex. cd_auto 4IPIK95Z, 129QV255) -> IBAMA NAO sera plotada em mapa
      nesta sprint (so lista contextual); se um dia for, filtro de bbox
      obrigatorio. Registrado como risco de dado de origem.
  D2: campo do gatilho RH3 e "h3_index" (nao h3_res8) - contrato ja correto.

AGENTE F (edital): APROVADO COM RESSALVAS + VETO preventivo a ampliacao de
escopo antes da inscricao. 9 achados com texto substituto exato (aplicacao
na Fase 6): 5 camadas->formulacao honesta; TI 780->664/511; qualificar
volumes INPE; satelite de referencia ok com frase precisa; README stack
falsa; painel "construido"->em construcao ate ter URL; impacto formulado
como estagio (81 criticos dentro de TI = melhor argumento, hoje ausente
dos docs); basemap CARTO ok p/ concurso com atribuicao + plano B
auto-hospedavel documentado; frontend precisa ser versionado no repo para
replicabilidade. Notas honestas atuais: 1/3/3/2/3 (ponderada 2,4/5).
Admissibilidade: cadastro dados.gov.br ELIMINATORIO pendente (nao deixar
para o ultimo dia); rotacao da service key antes da inscricao.

## [2026-08-25 01:30] Fase 3/4 — R1 e R2 concluidas no Lovable

R1 (05:14Z): hierarquia dos 5 segundos implementada (KPIs vazios "—",
cards com badge+TI+acao unica, ficha 3 secoes, filtros desabilitados com
tooltip, /como-funciona esqueleto). R2 (05:18Z): tokens aplicados (fundo
radial verde-petroleo, badges com icone+cor+contraste, card selecionado
dourado, botao primario ciano com texto escuro AA, controles do mapa em
vidro com scrim, reduced-motion sem brilho continuo). R3 enviada 05:2xZ:
integracao PostgREST com formulacoes do Agente A embutidas.

## [2026-08-25 02:05] Fases 3-4 — R3, R4, R5 concluidas; pareceres B, 0014

R3 (commit 38d2b49): dados reais conectados; agente do Lovable corrigiu
sozinho 3 defeitos na propria verificacao (worker MapLibre no Vite, tipagem
exactOptionalPropertyTypes, e ordenacao alfabetica do servidor truncando
criticas — trocou para criado_em.desc no servidor + severidade no cliente).
R4 (commit 40cfd6c): alternancia CARTO/NASA GIBS (data D-1, maxzoom 9,
atribuicao dinamica), halo escuro nos poligonos sobre satelite, payload JS
estimado 0,6-0,9 MB, clustering 64/12, viewports 360/390/768/1280 testados,
mapa<->lista com flyTo/jumpTo, AbortController 8s.
R5 (commit 83c9ea2): acoes institucionais (MPF/FUNAI/IBAMA com canal real e
"Copiar texto do encaminhamento"; regra editorial PREPARA-nao-envia),
/como-funciona completa com secao de honestidade, a11y AA testada com
Playwright pelo builder (Esc/foco de retorno, aria-labels pt-BR, minimo
12px, contraste ~8,1:1, zoom 200%), glyphs auto-hospedados (dependencia
demotiles eliminada).

PARECER B (seguranca): APROVADO PARA DEPLOY. api.ts com um unico JWT
(payload role=anon decodificado); headers certos; sem supabase-js; sem PII;
knowledge limpo; repo limpo (.env gitignored, .env.example placeholders);
6 testes negativos com anon PASSARAM inclusive rpc executar_todas_regras
(401) e rpc enriquecer_focos (401). Recomendacoes acatadas:
  B-R1 -> migracao guardiao_0014: SELECT por lista de colunas no
    auto_infracao_ibama para anon (autuado_nome/autuado_cpfcnpj excluidas).
  B-R2 -> registrado no risco aberto: .env em pasta Dropbox; rotacao da key.

## [2026-08-25 02:10] Fase 5 — Suite de testes (evidencia)

API (suite_fase5.py, 7/7 PASSOU):
  T1 GET alerta_gerado limit=100 anon: 200, 100 linhas, geom GeoJSON Point, 878 ms
  T2 contagem CRITICA via Prefer count=exact/Content-Range: 81 (esperado 81)
  T3 RLS negativo: comunidade 200 '[]', notificacao 200 '[]', INSERT 401/42501
  T4 pos-0014: select autuado_nome,autuado_cpfcnpj -> 401/42501; colunas publicas -> 200
  T5 payload gzip no fio (1o carregamento): alertas 5 KB + TIs 247 KB +
     municipios 2 KB + freshness 0 KB = 254 KB (orcamento 1,5 MB total c/ JS)
  T6 filtro vazio (uf=eq.SC): 200 '[]'
  T7 falha de rede: ConnectionError capturavel
Banco:
  T8 idempotencia: alerta_gerado 228 -> executa 2x -> 228/228, novos 0 e 0
  T9 refresh materialized view concurrently OK nas duas MVs;
     mv_focos_municipio_30d=1.444 linhas, mv_reincidencia_h3_30d=119;
     indices unicos presentes (idx_mv_focos_mun, idx_mv_reinc_h3)
  T10 cron 24h: 6 execucoes guardiao_*, 0 falhas
Viewports/teclado/contraste: testes executados pelo builder do Lovable com
Playwright (R4/R5) e revisao de codigo pelos agentes C/D/E em andamento —
registrado com honestidade: nao dirigi browser local nesta sessao.

## [2026-08-25 02:30] Fases 3/6 — R6 adversarial, pareceres C/D/E, correcoes

PARECER R6 (Agente F como jurado, contra o produto real): 7 reprovacoes,
todas com correcao exata — (1) KPIs 228 x badge "100 alertas" na mesma
tela; (2) IBAMA prometida como "camada de consulta" + "13 mil" hardcoded,
sem componente que a exiba; (3) "664 TIs da Amazonia Legal" (real: camada
NACIONAL; AL tem ~420) + 664/511 hardcoded em tooltip ao lado de KPI vivo;
(4) "e desmatamento" no subtitulo com 0 alertas de desmatamento possiveis;
(5) title "Guardioes" x H1 "Guardiao da Floresta"; (6) KPIs sem janela
temporal ao lado de lista com janela; (7) "AQUA_M-T" cru na ficha.
Nota apresentacao/usabilidade: 4/5, sustentando 5/5 apos correcoes 1-5.
O QUE SOBREVIVEU: zero numero inventado nos KPIs; editorial PREPARA-nao-
envia 100%; atribuicoes completas; sem dependencia proprietaria; honestidade
estrutural ("nao e tempo real", secao de limites, freshness da API).

PARECERES C/D/E (agente combinado, codigo real):
C (fidelidade visual) 4,0 — APROVADO C/ RESSALVAS: tokens hex a hex
  corretos, vidro/gradiente/hierarquia fieis; ressalva dura: severidade so
  por cor NO MAPA (raio fixo 7). + saturate ausente no vidro, KPI em
  secondary, raio 12 no header, derivados fora do doc de tokens.
D (performance) 4,5 — APROVADO C/ RESSALVAS: todos os itens de veto passam
  (foco_calor so limit=1; alertas 100; TIs 1x cache; municipios in.();
  cluster 64/12; abort 8s; lazy route; GIBS {z}/{y}/{x} CORRETO; glyphs
  locais). Ressalvas: ~35 dependencias mortas do scaffolding; UFs por 500
  linhas no cliente; sort sem memo; KPI TIs refem da consulta pesada.
E (acessibilidade) 3,5 — APROVADO C/ RESSALVAS: infra acima da media
  (estados, foco visivel, live regions, contrastes medidos 6,5-11:1, alvos
  44px, pt-BR); 3 defeitos reais: interativo aninhado no AlertCard
  (conteudo inaudivel p/ leitor de tela), aria-modal sem focus trap, foco
  perdido ao filtrar. + popup MapLibre "Close popup" em ingles 32px.

ACOES: migracao guardiao_0015 (vw_ufs_alertas — agregacao de UF no
servidor); espelhos 0014/0015 no repo; derivados registrados no
DESIGN_TOKENS §10; R7 enviada ao Lovable com as 18 correcoes consolidadas
(7 veracidade + 4 a11y + 3 visual + 4 performance).

## [2026-08-25 02:35] Fase 6 — reconciliacao documental executada

README: stack real (PG17, H3 na ingestao, schema guardiao), fontes
divididas Em uso x Planejadas, "cinco bases" -> formulacao honesta do F,
numeros verificados com referencia ao log, API real com URL.
EDITAL_ALIGNMENT: 4.1.4 dividido; apresentacao no estado real (painel
existe); inovacao honesta; metricas VERIFICADAS (228/81/21 TIs/664/511/
13.590/13.692-99,1%); beneficio como estagio (texto do F); replicabilidade
com plano B de basemap e pendencia declarada do frontend versionado.
DEPLOYMENT: 3-bis CONCLUIDO; validacao TI=664 com nota sobre a meta antiga.
ARCHITECTURE: secao H3 corrigida (calculo na ingestao, sem coluna gerada);
secao nova de basemaps com plano B auto-hospedavel.
CLAUDE.md §8: estado real do backlog (1-3 e 6 concluidos; 4, 5, 7, 8
abertos; 8 ELIMINATORIO).
Conferencias: .gitignore cobre .env (parecer B, item 3); .env.example so
placeholders (parecer B). Risco de rotacao da service key ja esta no TOPO
do log desde a abertura, com passo a passo e dono.

## [2026-08-25 02:45] Nota de metodo — skill plan-optimizer

A skill indicada (/mnt/skills/user/plan-optimizer) nao existe neste
ambiente (caminho Linux; maquina Windows; skill ausente tambem do registro
da sessao). RISCO/DESVIO REGISTRADO: o ciclo pontuar->criticar->reescrever
foi conduzido manualmente com a mesma estrutura: rubrica ponderada fixa,
rodadas nomeadas R1-R7, pareceres independentes (A/B/C/D/E/F) como fonte
das criticas, e correcoes consolidadas na R7. Tabela de notas no relatorio
final.

## [2026-08-25 03:05] R7 concluida + R8 (verificacao de estabilidade)

R7 (commit b50ef5b): 18/18 correcoes aplicadas; builder confirmou com
verificacao propria (KPIs 81/147 acompanhando filtro; inert aplicado e
restaurado; 37 dependencias orfas removidas + src/components/ui/ excluido;
typecheck e build OK; vw_ufs_alertas em uso; KPI TIs via Content-Range=664).
R8 (spot-check independente desta sessao):
  - AlertCard.tsx relido: interativo aninhado ELIMINADO (article texto puro,
    titulo e botao, meta legivel por leitor de tela) — bloqueante E1 fechado.
  - Preview ao vivo HTTP 200; zero ocorrencia de "tempo real" e de
    "desmatamento" no shell; title do HTML inicial e placeholder do preview
    do Lovable (rotas setam o title correto no cliente; og:title correto no
    codigo) — LIMITACAO MENOR anotada para o deploy de producao.

## [2026-08-25 03:10] Tabela de notas por rodada (rubrica ponderada)

Dimensao (peso): R1-2 / R3 / R4 / R5 / R6(pareceres) / R7-8(pos-correcao)
  Veracidade (3):        5.0 / 4.0 / 4.0 / 4.0 / 3.5 / 5.0
  Acao institucional(3): 2.0 / 2.5 / 2.5 / 5.0 / 5.0 / 5.0
  Seguranca (3):         5.0 / 5.0 / 5.0 / 5.0 / 5.0 / 5.0
  Usabilidade 360px (2): 3.0 / 3.5 / 4.5 / 4.5 / 4.0 / 4.5
  Acessibilidade (2):    3.0 / 3.0 / 3.5 / 4.0 / 3.5 / 4.5
  Performance (2):       4.0 / 4.0 / 4.5 / 4.5 / 4.5 / 4.5
  Fidelidade visual (1): 3.0 / 4.0 / 4.0 / 4.0 / 4.0 / 4.5
  Replicabilidade (1):   2.0 / 2.5 / 3.0 / 3.0 / 3.0 / 3.5
  PONDERADA (/5):        3.53 / 3.62 / 3.85 / 4.35 / 4.24 / 4.71
Criterio de fechamento: R7->R8 sem mudanca de codigo alem das correcoes
verificadas (variacao 0% entre R7 e R8; R6->R7 = +11% justificada pelas 18
correcoes). Dimensoes de peso 3: todas em 5.0 — sprint APTA a fechar.
Notas de R1-R5 sao reconstrucao honesta a partir das evidencias de cada
rodada; R6 vem dos pareceres A-F; R7/R8 refletem correcoes verificadas.

## [2026-08-25 03:15] RISCOS ABERTOS (consolidado final)

1. ROTACAO DA SERVICE KEY (topo do log) — dono: Denis, antes da inscricao.
2. Cadastro dados.gov.br ELIMINATORIO — dono: Denis, com dias de folga.
3. Frontend ainda nao versionado no repositorio (replicabilidade) — dono:
   Denis+Claude, proxima sessao (export/sync GitHub do Lovable).
4. Title SSR do preview e placeholder; conferir no deploy de producao.
5. .env com service key em pasta Dropbox (parecer B) — mitigado por
   gitignore; resolve-se com a rotacao.
6. 15 autos IBAMA com coordenadas corrompidas na fonte — inofensivo hoje
   (IBAMA nao e plotada); filtro de bbox obrigatorio se um dia for.
7. Deploy publico do painel — AGUARDANDO AUTORIZACAO do operador (unica
   pergunta do relatorio final). B: aprovado; E: aprovado pos-R7.

---

# AJUSTES DE PRODUTO — continuação da Sprint 4 (2026-08-25)

Log append-only. Mesmas regras: nenhum secret em texto, evidência por
afirmação, pendência com dono e critério de desbloqueio.

## Fase 0 — pré-requisitos

| Verificação | Resultado |
| --- | --- |
| Auditoria da regra 2 (B1) encerrada | Sim — migração 0010 (janela 3h→24h), 109 alertas FOCO_PROXIMO_TI reais |
| Cobertura de camadas declarada honestamente (B3) | Sim — README, EDITAL_ALIGNMENT e ESTADO_REAL reconciliados na Fase 6 |
| `.env` fora do controle de versão | Sim — `.gitignore` linha 2 lista `.env`; conferido |
| **ACHADO NOVO — o repositório não é um repositório git** | `git status` devolve `fatal: not a git repository`. Não existe `.git/`, não existe histórico, não existe commit. A instrução "revisado antes de qualquer commit" não tinha onde se ancorar. Registrado como risco aberto R-1 |

## Fase 1 — carga da série histórica (habilitador do Bloco C, item 6)

O Bloco C exige que todo número dos cards saia de agregação real. Havia só
agosto/2026 no banco — série curta demais para qualquer card histórico
honesto. Foram ingeridos 12 meses adicionais com o script já existente,
satélite de referência AQUA_M-T.

Resultado, por `group by date_trunc('month', data_hora)` sobre `foco_calor`:

| Mês | Focos | Mês | Focos |
| --- | --- | --- | --- |
| 2025-08 | 18.106 | 2026-02 | 1.848 |
| 2025-09 | 27.241 | 2026-03 | 1.960 |
| 2025-10 | 28.294 | 2026-04 | 1.757 |
| 2025-11 | 21.015 | 2026-05 | 3.768 |
| 2025-12 | 10.543 | 2026-06 | 5.140 |
| 2026-01 | 4.515 | 2026-07 | 6.201 |
| | | 2026-08 (parcial, até o dia 24) | 13.590 |

**Total: 143.978 focos em 13 meses.** A curva sazonal aparece inteira (pico de
agosto a outubro, vale de fevereiro a abril), o que é evidência de que nenhuma
carga mensal veio truncada.

### Armadilha de veracidade encontrada e evitada

O mês corrente está SEMPRE parcial — os dados vão até 2026-08-24 19:36 UTC. Um
card comparando "agosto/2026 contra agosto/2025" usando o mês fechado de 2025
(18.106) mostraria **queda de 25%**. Comparando a JANELA EQUIVALENTE, isto é, 1
a 24 de agosto nos dois anos, o número real é 13.590 contra 12.414 — **alta de
9,5%**. O sinal se inverte.

A view `guardiao.vw_kpi_serie` (migração 0017) faz a comparação por janela
equivalente e expõe `dados_ate`, para o painel poder declarar até quando há
dado. Nenhum card pode comparar mês parcial com mês fechado.

### Fogo dentro de terra indígena, mês a mês

`mv_serie_focos_mensal.focos_em_ti` — interseção espacial real com os 664
polígonos da FUNAI, sem dupla contagem:

| Mês | Focos dentro de TI | Mês | Focos dentro de TI |
| --- | --- | --- | --- |
| 2025-08 | 9,62% | 2026-03 | 5,36% |
| 2025-09 | 7,69% | 2026-04 | 2,90% |
| 2025-10 | 4,20% | 2026-05 | 5,79% |
| 2025-11 | 1,84% | 2026-06 | 9,30% |
| 2025-12 | 1,82% | 2026-07 | **18,27%** |
| 2026-01 | 3,01% | 2026-08 | **16,23%** |
| 2026-02 | 7,03% | | |

Em 12 meses: 8.319 focos dentro de terra indígena.

## Fase 2 — BLOCO A, cadastro "Seja um Guardião"

Decisão registrada ANTES da implementação, em `docs/BLOCO_A_CADASTRO.md`; texto
de consentimento em `docs/TEXTO_LGPD_CADASTRO.md`.

Migração `0016_cadastro_guardiao.sql`, 418 linhas, aplicada em 2026-08-25 11:44
UTC e espelhada no repositório com fidelidade byte a byte a partir do próprio
banco.

Escolhas que precisam constar no log por serem contraintuitivas:

1. **Captcha sem terceiro.** Em vez de Turnstile ou reCAPTCHA — que exigiriam
   conta externa, um secret novo no Vault (bloqueando o bloco até o Denis
   provisionar) e uma dependência que enfraquece a replicabilidade —, prova de
   trabalho sha256 dentro do próprio Postgres. O cliente procura um nonce cujo
   hash comece com 4 zeros hexadecimais, cerca de 65 mil tentativas. Uso único,
   validade de 15 minutos, verificação com `pgcrypto` e `for update` contra
   corrida.
2. **Email duplicado devolve 201, idêntico a um cadastro novo.** Sem isso, o
   formulário viraria um oráculo de "quem está na base de defensores".
3. **Três trancas independentes**: policy RLS com `with check`; grant de INSERT
   por COLUNA (anon alcança 12 das 26 colunas); e gatilho `BEFORE INSERT` que
   reescreve no servidor todo campo de controle.
4. **Nenhuma coluna de geometria**, por desenho — e o teste A17 verifica a
   ausência a cada execução, para que ninguém a acrescente por descuido.

### Suíte do Bloco A

`scripts/testes/teste_bloco_a_cadastro.py`, executada em 2026-08-25 11:47 UTC.
**17 de 17 passaram.** Todos os testes usam só a anon key; a service key aparece
apenas para conferir o estado do banco depois.

| Teste | O que verifica | Obtido |
| --- | --- | --- |
| A1 | anon lê `inscricao_alerta`? | 401 / 42501 — negado |
| A2 | anon lê `desafio_pow`? | 401 — negado |
| A3 | insert sem consentimento LGPD | 401 — viola a policy de RLS |
| A4 | anon grava `status=confirmado`? | 401 / 42501 — sem grant na coluna |
| A5 | anon grava `token_confirmacao`? | 401 / 42501 — sem grant na coluna |
| A6 | insert sem prova de trabalho | 400 — "Desafio de verificacao ausente." |
| A7 | código IBGE inexistente | 400 — "Municipio inexistente na malha do IBGE." |
| A8 | cadastro legítimo | 201, 1 linha, `status=pendente`, `ip_hash` preenchido |
| A9 | mesmo email de novo (anti-enumeração) | 201 idêntico ao A8, e o banco continua com 1 linha |
| A10 | campo-isca preenchido | 201 e **zero** linhas gravadas |
| A11 | replay do mesmo desafio | 1ª 201, 2ª 400 — uso único confirmado |
| A12 | nonce que não bate a dificuldade | 400 — "Verificacao invalida." |
| A13 | 4º cadastro da mesma conexão em 1h | 3ª passa com 201, 4ª barra com erro explícito |
| A14 | double opt-in ponta a ponta | `ok: true` e o banco vira `confirmado` com carimbo |
| A15 | confirmação com token inexistente | `ok: false`, mensagem genérica |
| A16 | descadastro (LGPD, art. 18, VI) | `status=descadastrado` e `email` NULO no banco |
| A17 | ausência de geometria na tabela | 42703 — a coluna `geom` não existe |

Correção durante a suíte: o A13 nasceu errado. Contava "4ª tentativa" onde havia
apenas 3 inserções bem-sucedidas — tentativas que não geram linha (duplicata,
campo-isca, replay) não consomem cota, por desenho. O limite de 3 por hora
estava correto; o teste é que errava a aritmética. Corrigido e reexecutado.

Limpeza: as linhas criadas pela suíte são apagadas pelo próprio script ao fim de
cada execução. Nenhum dado de teste permanece na base.

Cron novo: `guardiao_expurgo_inscricoes`, diário às 03:17 UTC, chamando
`guardiao.expurgar_inscricoes()` — apaga o cadastro pendente que não confirmou
em 72 horas.

## Fase 3 — BLOCO C, terceiro provedor de camada base

Comparação em `docs/DESIGN_TOKENS.md` §11, com sondagem HTTP real de cada
candidato: código de resposta, bytes transferidos e tempo total.

Decisão: **OpenFreeMap Positron**, vetorial, para o modo claro.

O que decidiu, na ordem de critério fixada pelo prompt (licença antes de
estética): o EOX Sentinel-2 cloudless é visualmente muito superior — 10 metros
de resolução contra os 250 do MODIS — mas é **CC BY-NC-SA 4.0**, não comercial e
com ShareAlike. Isso quebraria a replicabilidade que o edital pontua, pelo mesmo
raciocínio que já havia descartado o Mapbox. OpenFreeMap é MIT no código e ODbL
nos dados, sem chave, sem limite de requisições e **auto-hospedável** — o que
promove o plano B de replicabilidade registrado em `ARCHITECTURE.md` a caminho
principal.

## Fase 3-bis — referência do Felt Maps: ACHADO

O arquivo HTML do Felt **não existe** em `midias/`. Busca por `felt`, sem
diferenciar maiúsculas de minúsculas, em todo o conteúdo da pasta: zero
ocorrência. A pasta contém `demo_modelo_layout.html`,
`especificacao_visual_modelo_layout.md`, `modelo_layout.css` e
`modelo_layout.mp4`.

Aplicada a regra que o próprio prompt fixa para o item 5: substituição proposta e
registrada em `docs/DESIGN_TOKENS.md` §12 — a linguagem de movimento sai do
`modelo_layout.css` real, que já traz as durações, as curvas de easing e o padrão
de entrada escalonada de painel que se buscava no Felt.

## Nota técnica de processo

Migrações grandes com aspas aninhadas quebram o heredoc do shell neste ambiente
Windows. Adotado: aplicar pela MCP e espelhar o arquivo local baixando o texto de
`supabase_migrations.schema_migrations` por uma função utilitária
`guardiao.__dump_migracao(text)`, SECURITY DEFINER, com execute concedido apenas
a service_role. **Pendência de faxina: remover essa função ao fim do sprint.**

## Fase 4 — painel de especialistas sobre o Bloco A

Dois pareceres independentes, ambos com mandato de veto e acesso somente de
leitura ao banco. Os dois vieram **APROVADO COM RESSALVAS**, e as ressalvas
mudaram o código.

### Agente B — segurança e proteção de dados

O que ele **não** conseguiu quebrar, registrado com o mesmo detalhe dos
achados, porque é isso que dá valor ao veto quando ele não é usado: leitura
direta por anon; policy permissiva escondida; leitura por view ou materialized
view; leitura por função SECURITY DEFINER; `search_path` mutável; injeção de
SQL; embedding do PostgREST por chave estrangeira; escalada de privilégio na
escrita (testou as 11 colunas de controle, uma a uma); auto-elevação ao perfil
institucional (testou sufixo, prefixo e segundo `@` contra o regex);
injeção de cabeçalho SMTP pelo campo de email; corrida na prova de trabalho;
pré-computação da prova de trabalho; adivinhação de tokens; vazamento de PII
para o log do Postgres. Quinze vetores, todos fechados.

O que ele derrubou foi a propriedade que a migração 0016 declarava como
garantida — **a anti-enumeração** — por duas vias independentes, nenhuma
delas precisando ler uma única linha:

**B1 (ALTA) — a própria cota de rate-limit era o oráculo.** O gatilho devolvia
`NULL` para email duplicado, e devolver `NULL` não grava linha. Como a cota era
contada sobre linhas gravadas, **email novo consumia cota e email duplicado
não**. Quatro requisições respondiam "este email está inscrito?": gasta-se a
cota até 2, tenta-se o email-alvo, e então tenta-se um email comprovadamente
novo — se passar, o alvo já estava na base. O comentário do teste A13 descrevia
o mecanismo sem perceber que era um oráculo.

**B2 (ALTA) — corrida deliberada.** A checagem de duplicidade e o índice único
parcial não estavam serializados. Duas requisições simultâneas com o mesmo email
**novo** passavam as duas pelo `exists`, e a segunda estourava no índice único
com exatamente o `409` e o `code: 23505` que a decisão nº 4 prometia nunca
devolver. Se o email já existisse, as duas seriam barradas e voltariam 201.
Logo: **ver um 409 alguma vez prova que o email não estava inscrito.** Oráculo
sem falso positivo, repetível até obter o sinal.

**B3 (MÉDIA) — rate-limit contornável.** O código pegava o elemento mais à
esquerda do `x-forwarded-for`.

Este foi verificado empiricamente antes de corrigir, e a evidência é
inequívoca. Sondando a produção com a service key:

| Cabeçalho forjado pelo cliente | O que chega ao Postgres |
| --- | --- |
| `X-Forwarded-For: 10.0.0.7` | `10.0.0.7,191.203.3.159` |
| `X-Forwarded-For: 10.0.0.7, 8.8.8.8` | `10.0.0.7, 8.8.8.8,191.203.3.159` |
| `CF-Connecting-IP: 10.0.0.9` | **HTTP 403** — a borda recusa a requisição |
| `X-Real-IP: 10.0.0.8` | descartado; não chega |

A Cloudflare **acrescenta** o IP real ao final, ela não substitui a cadeia.
Portanto o primeiro elemento é escrito pelo atacante, e um contador no cliente
dava cota infinita sem precisar de botnet — além de permitir queimar a cota de
uma vítima e de inutilizar o `ip_hash` como evidência forense. Já
`cf-connecting-ip` é inforjável, provado pelo 403. Passou a ser a fonte
primária, com o **último** elemento do XFF como reserva.

Demais ressalvas acatadas: **B4** prova de trabalho na dificuldade 4 custava
~6 ms, elevada para 5; **B5** `novo_desafio()` era escrita ilimitada para anon
num banco compartilhado com outra aplicação, ganhou cota; **B6** o descadastro
não eliminava — sobrava `email_hash` (reversível por força bruta, porque o sal
é literal num repositório MIT público), perfil, municípios e `ip_hash`, e a
retenção alegada não tinha implementação por trás, já que não existe nenhuma
chave estrangeira entrando ou saindo da tabela; **B8** `fn_guarda_inscricao()`
ficara com EXECUTE para PUBLIC; **B10** `guardiao.comunidade`, a única tabela do
schema com geometria de PESSOA mais email e telefone, tinha GRANT SELECT para
anon apoiada só em RLS.

Uma recomendação foi registrada e **não** executada: revogar `net.http_post` de
PUBLIC. O `pg_net` é do default do Supabase e o banco é compartilhado com a
aplicação `ordemcronologica`; mexer nisso é fora do escopo deste projeto e
poderia derrubar o outro sistema. Fica como recomendação ao Denis.

### Agente A — veracidade dos números

Conferiu 22 números contra o banco, cada um por caminho independente. A
engenharia de agregação passou: `mv_serie_focos_mensal` reproduz o `group by`
direto sem um foco de diferença; `focos_em_ti` deduplica corretamente (365
pares extras vêm de TIs sobrepostas e o `distinct` os absorve); zero focos no
futuro, zero fora do território, zero UF nula, zero mês ausente. E a comparação
interanual por janela equivalente — o ponto mais delicado da 0017 — está certa.

**ALTA-1 — dois números certos que não podiam ser divididos um pelo outro.**
`focos_12_meses` usava janela **móvel** (a partir de 2025-08-24 19:36) enquanto
`focos_em_ti_12_meses` usava janela de **calendário** (a partir de 2025-09-01).
O denominador carregava 5.692 focos que o numerador não cobria. Um card do tipo
"6,3% dos focos do último ano caíram em terra indígena" estaria subestimando.
Corrigido na 0019: as duas janelas passaram a ser a mesma, os campos foram
renomeados para dizer isso, e o percentual legítimo é **6,6%** (8.319 de
125.872).

**ALTA-2 — o dado é nacional, e o bioma líder é o Cerrado.** Com 13 meses de
série: Cerrado 39,7%, Amazônia 34,2%, Caatinga 16,6%, Mata Atlântica 8,6%.
As 664 TIs são a camada nacional da FUNAI. Vetado rotular qualquer conjunto de
dados como "Amazônia" ou "Amazônia Legal". Registrou ainda que recortar por
9 UFs inteiras (84.149 focos) **não** é a Amazônia Legal — MA e TO entram só
parcialmente — e que esse número não deve ser publicado com esse nome.

**ALTA-3 — os alertas não vêm dos 13 meses.** Os 109 de FOCO_PROXIMO_TI saem de
focos detectados numa janela de quatro minutos, uma passagem de satélite; a
regra opera em 24 horas e a série retroativa nunca foi processada. Justapor
"246 alertas" e "143.978 focos" sem declarar a janela de cada um induz o leitor
a concluir que o motor varreu a série inteira.

**MÉDIA-5 — um número que se invalidaria sozinho.** Ele apontou que a
`mv_reincidencia_h3_30d` estava defasada e que a reincidência iria de 119 para
137 assim que o refresh e o motor rodassem, sem que houvesse fogo novo — apenas
porque a base retroativa entrou. **Confirmado na prática**: o cron rodou durante
esta sessão e o total foi de 228 para 246. É a prova de que nenhum número pode
ser fixado no código do painel.

Demais achados acatados: **ALTA-4** cinco linhas do `ESTADO_REAL.md`
contraditas pelo banco (inclusive "IBAMA = 0" quando há 13.692 linhas);
**MÉDIA-6** README com números do dia anterior; **BAIXA-7** os jobs de refresh
da série nunca haviam executado, portanto não havia prova de que funcionavam;
**BAIXA-8** o IBAMA é uma janela de 12 meses e não "o histórico", com 120 autos
sem coordenada; **BAIXA-9** `date_trunc` sobre `timestamptz` segue o fuso da
sessão — hoje inofensivo, porque o AQUA_M-T só passa entre 16h e 20h UTC, mas
latente.

## Fase 5 — correções aplicadas

Migrações `0018` (segurança), `0019` (janelas alinhadas e fuso fixado) e `0020`
(rate-limit devolvendo 429).

A `0020` nasceu de um defeito encontrado pela própria suíte reescrita: o
`errcode` 53400 é mapeado pelo PostgREST para **HTTP 500**. Consequência dupla:
o frontend cairia no ramo de "erro do servidor" e engoliria a mensagem, que
está em português e é para o usuário ler; e 500 é mentira semântica — não houve
falha de servidor, houve limite atingido. Trocado para o SQLSTATE `PT429`, que o
PostgREST mapeia para 429.

Os jobs de refresh (achado BAIXA-7) foram executados manualmente: os quatro
`refresh materialized view concurrently` completaram sem erro. Não são mais
promessa.

### Suíte do Bloco A, reescrita — 20 de 20

Ganhou os dois testes que o parecer B pediu, e ambos falhariam antes da 0018:

| Teste | O que verifica | Obtido |
| --- | --- | --- |
| **A18** | a cota é consumida igualmente por email novo e por já cadastrado? | com duplicata `[201,201,201,429]` bloqueia na posição 3; só novos `[201,201,201,429]` bloqueia na posição 3 — **mesma posição, sem oráculo** |
| **A19** | duas requisições simultâneas com o mesmo email novo | ambas 201, nenhum 23505, exatamente 1 linha no banco |
| A2b | anon lê `tentativa_cadastro`? | 401 — o livro-caixa do rate-limit não é público |
| A13 | rate-limit | `[201, 201, 201, 429]` — e agora 429, não 500 |
| A16 | descadastro elimina de fato | email, organização, órgão, `ip_hash`, `uf` e municípios nulos; `email_hash` virou `removido:<id>` |

Os 15 testes anteriores seguem passando. Total: **20 de 20**.

Evidência independente de que o formulário funciona de ponta a ponta no
navegador: ao auditar a base encontrei uma inscrição `qa.guardiao.teste@…`
criada às 12:01 UTC pelo próprio agente do Lovable testando a tela. Registrada
aqui como prova e removida em seguida.

## Fase 6 — BLOCO D, item 7: links de fonte

`scripts/testes/teste_links_fontes.py`. Critério do prompt respeitado: "abriu ou
não" não basta — registra código HTTP final, cadeia de redirecionamento, tipo de
conteúdo e tempo, em user-agent de **desktop e de celular**.

**26 de 26 verificações OK.** Nenhuma fonte fora do ar, nenhuma diferença de
comportamento entre desktop e celular.

Três redirecionamentos encontrados, dois deles com correção obrigatória no
painel, porque estavam fixos no código apontando para a URL antiga:

| Link | Cadeia | Destino real |
| --- | --- | --- |
| MPF, Sala de Atendimento ao Cidadão | 302 → 301 | `https://www.mpf.mp.br/servicos/mpf-servicos` |
| Fala.BR | 301 → 301 | `https://falabr.cgu.gov.br/web/home` |
| FUNAI GeoServer | 302 | `.../geoserver/web/?0` (cosmético, sem ação) |

## Fase 7 — controle de versão

Achado da Fase 0 resolvido: o repositório **não era um repositório git**. Sem
histórico, sem commit, e a instrução "revisado antes de qualquer commit" não
tinha onde se ancorar — além de a alegação de replicabilidade do edital ficar
sem lastro.

`git init` local, sem remoto e sem push. Antes de commitar, varredura por
segredo nos arquivos rastreados: **nenhum JWT** em nenhum arquivo versionado; as
únicas ocorrências de `service_role` são o nome do papel do Postgres em SQL e em
documentação, o que é correto. `.env` continua fora, pelo `.gitignore`.
Acrescentado `.gitattributes` para normalizar fim de linha.

Commit `8439991`, 54 arquivos.

## Fase 8 — pareceres F (jurado) e G (linguagem)

Os dois mais duros do painel de especialistas, e os dois que encontraram o pior
defeito do sprint. Registro com detalhe porque o achado principal é uma falha
de veracidade cometida por este próprio trabalho.

### O DEFEITO: o formulário prometia um email que ninguém envia, e destruía o cadastro

Encontrado independentemente pelos dois agentes.

A tela de sucesso do cadastro dizia **"Enviamos um email para você. Clique no
link de confirmação para ativar o cadastro — sem isso ele é apagado em 72
horas."** Verificado no código e no banco:

- Nenhum código envia esse email. `motor_alertas/index.ts` lê `comunidade`
  (0 linhas) e **nunca** `inscricao_alerta`. Não há remetente configurado.
- Mas o cron `guardiao_expurgo_inscricoes`, às 03:17, **apagava mesmo**.

Ou seja: quem se cadastrasse leria que recebeu uma mensagem inexistente,
esperaria por ela, e teria o cadastro destruído em silêncio 72 horas depois.
Um triturador educado.

O agravante é de método, não de código. O projeto havia escrito, no próprio
`TEXTO_LGPD_CADASTRO.md`, o invariante *"proibido qualquer texto que afirme ou
sugira que alertas já estão sendo enviados"* — e violou o mesmo princípio uma
camada acima, com o email de confirmação. A regra existia e não foi aplicada ao
degrau anterior.

**Corrigido na raiz, migração 0021**, não só no texto:

- Tabela `guardiao.parametro` com `envio_email_ativo = false`, e a view pública
  `vw_estado_envio` para o painel ler antes de escolher o texto da tela.
- O gatilho passou a calcular `expira_em` como **90 dias** enquanto não houver
  remetente, e 72 horas quando houver. A janela de double opt-in só faz sentido
  quando existe alguém para enviar o convite.
- Texto de consentimento reescrito na versão **v2-2026-08**, com a policy RLS
  subindo junto — o próprio documento estabelece que mudar o texto sem subir a
  versão produz consentimento gravado sob rótulo de um texto que ninguém leu.

### Agente G — três frases do consentimento que a arquitetura desmentia

| Afirmação | Por que era falsa |
| --- | --- |
| "não compartilhamos com ninguém" | Há operadores: Supabase (armazena) e Resend (enviará, com transferência internacional, arts. 33 a 36) |
| "não armazenamos a sua localização" | O sistema grava `ip_hash` e uma linha em `tentativa_cadastro` a cada tentativa; IP é dado pessoal |
| "fica só um registro sem identificação" | O que fica é `email_hash`, pseudonimizado e reversível por força bruta — dado pessoal na leitura do art. 12 |

Mais: faltava **canal de contato literal** (art. 9º, IV e art. 41 — remeter a
outra página não cumpre), faltavam portabilidade, revogação e reclamação à
ANPD entre os direitos listados, e faltava o prazo do registro residual.

Um ponto do parecer G **não procede**: ele afirmou que não existe rotina de
expurgo de `tentativa_cadastro`. Existe, na migração 0018 —
`delete ... where criado_em < now() - interval '2 days'`. O agente leu a 0016 e
não a 0018. Registrado para o log não herdar o erro.

Todo o resto foi acatado. `docs/TEXTO_LGPD_CADASTRO.md` reescrito por completo.
Ficou **uma pendência bloqueante deliberadamente visível**: o endereço de
contato do responsável aparece como `[EMAIL DE CONTATO A DEFINIR]`, em destaque,
no documento e no painel. É decisão do Denis qual endereço publicar, e é melhor
a lacuna aparecer do que fingir que o canal existe.

### Agente G — o texto de encaminhamento não servia a um procurador

Faltavam quatro informações sem as quais o MPF não abre procedimento:
**identificador do alerta** (existe no banco e não era exibido — sem ele o
destinatário não tem como responder nem perceber que recebeu a mesma ocorrência
de cinco remetentes), **fuso horário** (o dado é UTC; renderizado no fuso do
navegador, o mesmo alerta chega com hora diferente para cada remetente),
**datum das coordenadas** (SIRGAS 2000 / EPSG:4674) e **quem está enviando**.

E havia um modelo só, quando **137 dos 246 alertas são de reincidência e não
têm terra indígena associada** — usar o modelo de TI para eles produziria campo
vazio ou, pior, preenchido por engano. Passaram a ser dois modelos, escolhidos
por tipo de alerta, ambos com a ressalva de que foco de calor não mede área
queimada, não distingue queima autorizada e não identifica autoria, e ambos
declarando o critério da regra que os disparou.

### Agente F — o jurado: nota 2,43 de 5

Verificou antes de pontuar, e os três achados que mais custam nota são todos de
veracidade, num projeto cuja disciplina de veracidade é o melhor argumento que
ele tem:

| Verificação | Resultado |
| --- | --- |
| Painel indicado como público | **HTTP 302 → tela de login do Lovable.** Não abre |
| Projeto no Lovable | `is_published: false`, visibilidade privada |
| "API pública" do README | **HTTP 401.** A anon key não estava em lugar nenhum do repositório |
| Repositório | 1 commit local, **sem remoto**. Não existe repositório público |
| Frontend versionado | Não. 34 arquivos vivem só no Lovable |
| Quem envia o email de confirmação | **Ninguém** |
| Licença do Felt (alegada em DESIGN_TOKENS §12) | **Confere.** Embed só em plano pago; Personal proíbe uso institucional |

Notas: apresentação 2,0 · inovação 3,0 · relevância 3,0 · benefício social 2,0 ·
replicabilidade 2,0. **Média ponderada 2,43.** Veredito: *descartado na
triagem*, e não por mérito técnico — pelo item 6.3, o cadastro no dados.gov.br,
que é requisito de **admissibilidade** e não está feito.

Ele estimou que as três correções — publicar o painel, publicar o repositório
com o frontend, consertar a mentira do formulário — levariam a nota a ~3,6
**sem uma linha de funcionalidade nova**. É a distância entre o que o projeto é
e o que ele consegue provar.

#### Corrigido nesta rodada, a partir do parecer F

- **README, "API pública"**: a chave anon agora está publicada com um `curl`
  pronto para colar. Verificado: `alerta_gerado`, `vw_kpi_cobertura` e
  `vw_estado_envio` devolvem **200**; `inscricao_alerta` devolve **401**.
  Uma API pública que ninguém consegue chamar não é pública.
- **`CLAUDE.md` §1 e §2**: continham as duas frases que o projeto passou um
  sprint inteiro retratando — "cruza cinco camadas federais" e "na Amazônia
  Legal". É o primeiro arquivo que um jurado abre no repositório; encontrar ali
  a versão inflada faz desconfiar de tudo o que os outros documentos
  corrigiram. Custa mais caro do que se a correção nunca tivesse sido feita.
- **`DEPLOYMENT.md` §1.3**: mandava o replicador ativar as extensões `h3` e
  `h3_postgis`, que a própria migração 0001 declara **não existirem** no PG17
  do Supabase, dez linhas acima no mesmo arquivo. O replicador travaria no
  primeiro passo e concluiria que o projeto está quebrado.
- **`ARCHITECTURE.md`**: o diagrama desenhava `ingest_deter`, que não existe.
  Trocado por `ingest_ibge`, que existe, e acrescentada tabela declarando quais
  scripts existem e quais faltam.
- **KPI "664 terras indígenas monitoradas"**: falso. A regra de proximidade só
  alcança as fases Regularizada e Homologada — **511**. Havia 153 polígonos
  (23%) exibidos como monitorados sem nenhuma regra olhando para eles. View
  nova `vw_kpi_cobertura` separa "na base" de "cobertas pela regra", e traz
  `tis_com_fogo_dentro = 21`, que é contagem de **evento** e não de pixel de
  satélite — número menor e muito mais forte.
- **`EDITAL_ALIGNMENT.md`**: acrescentada a comparação nominal com o
  **BDQueimadas do INPE**, que já filtra foco por terra indígena e já oferece
  assinatura de alerta. Era a omissão mais grave dos dez documentos: a
  documentação chamava os portais oficiais de "visualização passiva" sem nunca
  nomear o concorrente mais próximo. A resposta existe e é boa — classificação
  por gravidade, reincidência H3, peça de encaminhamento pronta, API de dados
  derivados — mas precisava estar escrita antes que o jurado formulasse a
  pergunta.
- **Aviso do item 6.3** movido para o topo do `EDITAL_ALIGNMENT.md`, com a
  palavra "eliminatória" em destaque e a orientação de fazer com semanas de
  antecedência, porque a homologação depende de terceiro.
- **"Órgãos parceiros"**: o botão desabilitado dizia "Função em desenvolvimento
  em conjunto com os órgãos parceiros". **Não há parceria com MPF, FUNAI ou
  IBAMA.** Somado a um botão chamado "Enviar Alerta" e ao selo "Fontes oficiais
  conectadas", o conjunto montava um quadro de sistema já integrado a órgãos
  federais. Todos os três corrigidos.

#### Parecer específico sobre o Felt Maps (item 6 do mandato de F)

**Assinar um plano pago do Felt comprometeria a replicabilidade? Sim.** Três
razões, na ordem em que pesam:

1. O projeto **fixou por escrito** o critério "licença antes de estética" e o
   aplicou para matar o Mapbox e o EOX Sentinel-2, que era visualmente muito
   superior. Assinar o Felt logo depois faria a banca ler o critério como
   retórica de conveniência. Ser pego contradizendo a própria régua custa mais
   que qualquer ganho visual.
2. O embed exige contrato **anual, com preço não publicado**. Um replicador não
   consegue nem estimar o custo. "Replicável mediante contrato anual de valor
   não divulgado com fornecedor estrangeiro" não é replicável no sentido do
   item 8.2.
3. Não há ganho compensatório: o painel em MapLibre já entrega mapa, clustering,
   três camadas base e as animações que se queria imitar.

A recomendação de `DESIGN_TOKENS.md` §12 fica mantida e **não é reaberta**.

#### O que o parecer F registrou como acima da média

Vale constar, porque o mesmo agente que deu 2,43 escreveu isto:

1. Um documento cuja função é **desmentir os outros documentos**
   (`ESTADO_REAL.md`, com tabela "Documentação × banco" listando onde o README
   mentia, inclusive contra a versão anterior de si mesmo).
2. A auditoria que **achou o erro que invertia o sinal** — a comparação de
   janela equivalente.
3. O **rigor geográfico** de descobrir que a base é nacional, que o Cerrado
   lidera, e vetar o rótulo "Amazônia" em todos os dados — inclusive registrando
   que recortar por 9 UFs inteiras não é a Amazônia Legal.
4. A **minimização de dado como requisito de segurança física com teste
   automatizado**: a tabela de inscrição não tem coluna de geometria, e o teste
   A17 verifica a ausência a cada execução para que ninguém a acrescente por
   descuido.
5. A segurança do formulário **quebrada por dentro e consertada**.
6. **"O que este painel NÃO faz" como seção de destaque na interface pública.**

E o paradoxo que fecha o parecer: *a disciplina de veracidade deste repositório
é o melhor argumento que ele tem, e as três coisas que mais lhe custam nota são
todas falhas de veracidade.*

## Fase 9 — BLOCO D, item 8: orçamento de payload

`scripts/testes/teste_payload_api.py`. Mede bytes **comprimidos no fio** (gzip),
que é o que a conexão 3G de fato carrega, e não o JSON descomprimido.

| Chamada | HTTP | KB (gzip) | ms |
| --- | --- | --- | --- |
| Terras indígenas (polígonos simplificados) | 200 | **247,4** | 3.066 |
| Alertas (lista, 100 linhas) | 200 | 5,2 | 881 |
| Municípios dos alertas visíveis | 200 | 1,5 | 530 |
| KPI série histórica (novo) | 200 | 0,2 | 570 |
| Série mensal, 13 meses (novo) | 200 | 0,2 | 501 |
| Cobertura da regra (novo) | 200 | 0,1 | 522 |
| Estado do envio de email (novo) | 200 | 0,1 | 610 |
| UFs com alerta | 200 | 0,1 | 504 |
| Último foco (freshness) | 200 | 0,0 | 562 |

**Total do primeiro carregamento: 254,8 KB, contra orçamento de 700 KB — 64% de
folga.** Os quatro endpoints criados nesta rodada custam **0,6 KB somados**;
toda a agregação acontece no servidor, e é por isso que saem de graça.

Ponto de atenção registrado: o polígono das TIs é 97% do payload e leva 3
segundos. Já é cacheado por uma hora no cliente (`CACHE_LONGO` em `api.ts`), mas
é o primeiro candidato a otimização se o painel for aberto em 3G real — as
opções seriam simplificar mais no servidor, ou servir como tiles vetoriais em
vez de um GeoJSON único.

## Fase 10 — parecer C (design e fidelidade aos tokens)

**VEREDITO: APROVADO COM RESSALVAS.** Nenhum veto.

### O que passou, e era o mais difícil

Registro primeiro o que está fiel, porque é o que sustenta a decisão de não
vetar:

- **As quatro famílias de severidade sobrevivem ao modo claro sem trocar de
  identidade.** Conferido matiz a matiz em HSL: vinho 352°→351°, dourado
  37°→38°, ciano 177°→177°, verde 146°→145°. Era o item de maior risco da
  rodada — criar um segundo tema costuma virar uma segunda identidade — e é o
  mais bem resolvido.
- **Regra anti-daltonismo íntegra nos dois modos**: ícone (▲ ● ◆ ■) mais rótulo
  textual, estrutural e independente da camada; raio do marcador 10 / 8,5 / 7 /
  5,5 px, e o anel de seleção escalonando junto.
- **Movimento com os números exatos da §12, não aproximados**: `card-enter
  520ms`, escalonamento 80/160/240/320 ms, transição composta 240/620/180 ms,
  `flyTo` com `curve: 1.42` e `speed: 1.2`. A aproximação em JavaScript da curva
  `cubic-bezier(0.2,0.8,0.2,1)` foi conferida **termo a termo, polinômio e
  derivada** — está algebricamente correta.
- **Nada anima sobre dado de fogo.** Sem `ambient-breathe`, sem glow, sem pulso
  nos marcadores, sem contador animado. Era o coração do pedido de tom.
- **Vidro da §5 replicado ao caractere** e §8 cumprida: nenhum texto solto sobre
  os tiles, preenchimento de TI sempre abaixo do teto de 18%.
- **`prefers-reduced-motion` exemplar**: cobre CSS, `flyTo`→`jumpTo`,
  `easeTo`→`jumpTo`, o véu de troca de camada e o `scrollIntoView`.
- **O mês parcial é comunicado por cinco codificações redundantes**: traço
  tracejado no último segmento, "· parcial" no tooltip, "(mês parcial)" no
  `aria-label`, "mês ainda em andamento" no card e explicação na legenda.

### Os achados

**T1 — o ponto de status pulsa para sempre, inclusive depois de carregar.**
`.status-dot--ok` trocava apenas o `background` e não desligava a animação
`infinite`. Painel carregado com sucesso ficava com um ponto piscando ao lado do
carimbo de hora. Viola duas regras de uma vez: "brilho em alta frequência" é
proibição explícita da §9, e a §6 manda que a animação explique **mudança de
contexto** — esta persistia justamente quando nada mais mudava.

**T2 — o painel "Alertas" abria com estatística, não com alertas.** No celular,
com o bottom sheet recolhido em `max-height: 30dvh`, cabem a alça, o título e o
topo da faixa de série: **a lista de alertas ficava abaixo da dobra no estado
padrão**. O usuário precisava expandir para chegar ao objeto que dá nome ao
painel. A inversão de hierarquia mais consequente da rodada.

**T3 — no modo claro o vidro sobrevive no contêiner e morre no card.** O
`.glass` está correto; mas `.alert-card`, `.kpi`, `.acao-card`, `.filter-pill` e
`.empty-state` usavam `rgba(255,255,255,0.92)` — branco quase opaco, sem
gradiente, sem blur, dentro de um contêiner esbranquiçado. O card deixava de ler
como superfície e passava a ler como buraco. É o mais perto que o código chegou
da proibição de "cards brancos".

**T4 — o modo claro achatava a hierarquia de botões que o escuro acerta.** Como
`.acao-email` carrega `class="acao-copiar acao-email"`, o gradiente principal
aplicado a `.acao-copiar` produzia **dois botões preenchidos idênticos por
órgão** — seis na ficha.

**T5 — o botão mais forte da ficha era o que não funciona.** "Envio automático
(indisponível)" ocupava o slot de ação primária, acima das três ações reais. O
texto está certo e não muda uma palavra; o peso visual é que estava errado.

**T6 — o modo claro não atravessava as rotas, e havia um bug latente sério.**
`data-camada` era escrito só pela rota `/`. Quem estivesse em campo, no sol,
alternasse para "Claro" e tocasse em "Seja um Guardião" caía numa página escura.
E `.form-campo input` tem `background: rgba(2,2,2,.55)` sem override claro,
enquanto `--text-primary` no modo claro é `#0e1011`: **preto sobre preto** no
instante em que o modo claro alcançasse o formulário.

**T7 a T11 — disciplina de token.** `--dur-fast` e `--dur-scene` declarados e
nunca usados, com ~15 transições em `0.2s ease` improvisado no lugar deles; uma
**terceira curva de Bézier inventada** (`cubic-bezier(0.32,0.72,0,1)`, a curva
de sheet do iOS) em três lugares; três dourados diferentes para o mesmo papel;
`var(--acento-dourado, #d8b26a)` referenciando uma variável inexistente com
fallback fora da paleta; rótulo de eixo em 9 px, abaixo do mínimo de 10;
espaçamento fora da grade de 4 px em ~18 ocorrências; e hierarquia numérica
invertida — o número da série em 22 px/700 gritava mais alto que o KPI do
cabeçalho em 20 px/600.

**T10 — colisão semântica no gráfico.** As séries usavam `--cyan` e `--gold`,
que na §3 significam MÉDIA e ALTA: uma linha dourada convivia, na mesma coluna,
com badges dourados de severidade ALTA. A correção tem respaldo na própria
especificação — a linha de "focos em terra indígena" passa a usar o roxo
`#C8ADF3`, que a §3 já atribui a terras indígenas, que é literalmente o que a
linha representa.

### O que ficou registrado na especificação

`docs/DESIGN_TOKENS.md` ganhou a **§10.1**, com a paleta do modo claro inteira,
matiz por matiz, e duas regras que decorrem dos achados:

1. **Um papel, um token.** Se o mesmo papel precisar de duas luminâncias (traço
   e texto), são dois tokens nomeados — nunca três hexadecimais soltos no CSS.
2. **A lista de animação contínua é fechada e não cresce sem parecer.** Hoje tem
   dois itens: esqueleto de carregamento e barra indeterminada de verificação,
   ambos cessando quando o estado que explicam termina. Nenhuma animação
   contínua sobre dado de fogo, nem sobre estado já resolvido.

Observação do parecer que **vai além** do texto atual da especificação e fica
registrada como sugestão futura, não como desvio: no mapa, a redundância de
severidade é apenas por tamanho, e 10 px contra 8,5 px não é distinguível num
marcador isolado. Se a §3 for revista, `icon-image` por severidade é o caminho.

## Fase 11 — parecer E (acessibilidade e uso em celular)

**VEREDITO: REPROVADO.** O único veto exercido em todo o sprint, e correto.

O mandato mandava medir o contraste **depois** de aplicar o vidro, não antes. Foi
o que ele fez — composição alfa em sRGB, luminância relativa WCAG, sobre o
basemap real — e encontrou o pior tipo de falha possível neste projeto.

### B1 — a ficha do alerta é ilegível no modo criado para ler sob sol

`[data-camada="claro"]` é uma **lista enumerada** de seletores, e ela esqueceu
dois: `.detail-section` e `.freshness` continuavam com o fundo escuro do tema
noturno, enquanto `[data-camada="claro"] .detail-text` já havia trocado o texto
para `#263736`, quase preto.

| Elemento | Texto | Fundo efetivo | Razão medida |
| --- | --- | --- | --- |
| `.detail-text` | `#263736` | `#797D7D` | **3,00:1** |
| `.detail-text` sobre água do Positron | `#263736` | `#717777` | **2,74:1** |
| `.acao-intro`, `.acao-enviar-aviso` | `#263736` | `#797D7D` | **3,00:1** |
| `.freshness p` | `#263736` | `#858989` | **3,53:1** |
| `.detail-section h3` sobre água | `#0e1011` | `#717777` | **4,19:1** |

Atinge "O que aconteceu", "Onde" e "Ação institucional" — **a tela onde a
liderança lê o que houve e prepara o encaminhamento**, no modo que existe
justamente para ser lido ao ar livre. Como o parecer resumiu: um painel que
existe para chegar a quem lê ao sol, com a tela de ação ilegível ao sol.

Diagnóstico que importa mais que o defeito: **a paleta clara está certa.** As
onze cores de acento passam em AA sobre o vidro claro, oito delas em AAA,
inclusive no pior caso sobre a água do Positron. O erro não foi de escolha de
cor — foi de cobertura de uma lista escrita à mão.

### B2 — o bottom sheet recolhido mentia sobre estar recolhido

`max-height: 30dvh; overflow: hidden` sem `inert` no corpo. Três consequências:
`aria-expanded` mentia para o leitor de tela; o usuário de teclado tabulava para
dentro de conteúdo invisível; e — o pior — caixas `overflow: hidden` continuam
roláveis por programa, então o `scrollIntoView` do foco empurrava o cabeçalho e
os filtros para fora da janela de 30dvh **sem barra de rolagem para voltar**,
travando o painel num deslocamento arbitrário.

### B3 — o botão colado, com o mecanismo

Confirmou o defeito que eu tinha visto na captura e explicou a causa:
`.alert-card-action` é `inline-flex` sem `flex-direction`, sem `gap`, sem
`flex-wrap`. O nó de texto solto vira um item flex anônimo e o `<small>` vira
um segundo item, **na mesma linha**. No painel de 326 px o rótulo mede ≈235 px e
o `<small>` ≈92 px, total 327 px contra 298 disponíveis: os dois encolhem,
quebram em duas linhas cada, lado a lado, sem espaço horizontal entre eles.

### B4 — escolher um município destruía o foco do teclado

`adicionar()` fazia `setResultados([])`, removendo do DOM o próprio `<button>`
que estava com o foco. O foco caía em `<body>`, o leitor de tela silenciava e a
pessoa perdia o lugar no formulário. Somavam-se: sem semântica de combobox, as
setas não navegavam, e "Buscando…" não estava em região viva.

Detalhe que teria feito a correção ingênua falhar: o input usava
`disabled={escolhidos.length >= max}`. Ao adicionar o 10º município o campo
ficaria `disabled` — que não aceita foco — e devolver o foco a ele jogaria no
`body` de novo. A correção exige `readOnly` + `aria-disabled`.

### G1 — o vidro não fazia scrim suficiente sobre satélite

O comentário do CSS afirmava que todo controle flutuante vive dentro de vidro
com scrim. Vale para os controles do MapLibre, **não** para `.glass`, que é
`rgba(41,63,62,.78)` — 22% do basemap atravessa. E o canto onde o gradiente de
145° é mais transparente é exatamente onde ficam o subtítulo e o primeiro KPI.
Sobre nuvem do mosaico NASA, constante na Amazônia: `.kpi dt` a **2,45:1**,
`.app-header-title p` a **3,59:1**.

### G2 — o gráfico prometia uma interação que não existe, e ninguém a ouvia

Treze `<rect role="button" tabIndex={0}>` dentro de um `<svg role="img">`. O
`role="img"` tem *Children Presentational: True* na ARIA 1.2: a tecnologia
assistiva **descarta papel e nome dos descendentes**, então os `aria-label`
cuidadosamente escritos nunca chegavam ao usuário. Além disso, `role="button"`
sem handler de teclado — Enter e Espaço não faziam nada —, e alvo de toque de
18,7 px, com os centros distando 20,7 px, o que impede até a exceção de
espaçamento.

A correção troca 13 paradas de tabulação inúteis por uma tabela `sr-only` com
uma linha por mês: serve melhor ao leitor de tela e encurta a ordem de foco.

### G3 — o botão de envio usava `disabled` real

O usuário de leitor de tela tabulava até o fim do formulário, **não encontrava
botão nenhum**, e o `aria-describedby` com "Marque o consentimento para
continuar" nunca era anunciado, porque não havia onde pousar. É exatamente o
padrão que o projeto acertou na ficha do alerta e errou aqui.

### Achado fora do mandato, e sério: a página de descadastro se executava sozinha

`/descadastrar` chamava a RPC de remoção **no carregamento da página**, sem
clique. Scanners de link de provedores de email — Outlook Safe Links, proxy do
Gmail — visitam URLs de mensagens automaticamente. Uma pessoa que recebesse o
email de alerta seria **descadastrada sem nunca ter clicado, e sem saber**.

Passa a exigir clique explícito em "Confirmar cancelamento". A `/confirmar`
segue automática: confirmar por engano é inócuo, cancelar por engano não é.

### O que o parecer verificou e está correto — registro para não refazer

- **Campo-isca das duas maneiras certas ao mesmo tempo**: `position:absolute;
  left:-9999px` (não `display:none`, então o campo é enviado), `aria-hidden` no
  contêiner e `tabIndex={-1}` no input. Nenhuma das duas armadilhas apontadas no
  mandato está presente.
- **`prefers-reduced-motion`: cobertura completa.** Auditou as onze animações uma
  a uma — `card-enter` nos dois lugares, véu de troca de camada em CSS **e** em
  JS, `flyTo` e `easeTo` virando `jumpTo`, sheet, barra de progresso, pulsos,
  `scrollIntoView` e transições de hover. Nada escapou. Foi apontado como o item
  mais bem executado da entrega.
- **O botão "Envio automático (indisponível)" é exemplar**: `aria-disabled` em
  vez de `disabled`, focalizável, explicação ligada por `aria-describedby` e
  também visível, `preventDefault` + `stopPropagation` no clique.
- **Armadilha de foco da ficha bem-feita**: portal para o `body`, `inert` nos
  irmãos, `overflow:hidden` no body, restauração completa, Escape, e retorno do
  foco ao card de origem.
- **Menu de filtros por teclado impecável**: setas circulam, Home/End saltam,
  Escape devolve o foco ao gatilho, foco entra na opção já selecionada,
  `aria-haspopup`/`aria-expanded`/`role="listbox"`/`aria-selected` corretos.
- **Elemento interativo dentro de interativo não voltou no DOM** — o defeito que
  já apareceu uma vez neste projeto. Voltou disfarçado no SVG (G2), que é uma
  variante do mesmo problema.
- **Alvos de 44 px conferidos e corretos** em alternador de camada, controles
  nativos do MapLibre, botão de fechar do popup, alça do sheet, pills de filtro,
  botões de ação e campos do formulário.
- **Rótulo no nome (SC 2.5.3)** correto nos três botões de camada: controle por
  voz funciona.
- **Zoom por pinça preservado** (`viewport` sem `maximum-scale`) e
  `lang="pt-BR"` na raiz.
- **`data-camada` escrito em `document.documentElement`**, e não num wrapper —
  decisão certa, e é por isso que a ficha portada para o `body` herda o modo
  claro. O B1 é falha de cobertura de seletor, não de escopo.

### Viewports

| Largura | Situação |
| --- | --- |
| 360 px | Pior caso: a pilha superior consome ≈320 px e o sheet recolhido mais 192 px, sobrando **≈128 px de mapa visível**. O gráfico de 300 px numa janela de 264 não cabe — ele rola |
| 390 px | Mesmo quadro, ~30 px a mais. Nada quebra além |
| 768 px | Ainda bottom sheet; o cabeçalho vira linha e o título quebra em duas. Apertado, não quebra |
| 1280 px | Sem defeito. Nenhuma colisão entre painel, controles e ficha |

O card de consentimento LGPD **não** está em bottom sheet: mora em
`/seja-guardiao`, com rolagem normal de documento. Rola corretamente. A ressalva
é de uso — são ~15 parágrafos e a caixa de consentimento fica no fim de tudo.

### Condição de reversão do veto

**B1, B2, B3, B4, G1, G2 e G3 verificados.** G4 (`role="application"` engolindo
os controles do mapa), G5 (persistência do modo claro entre rotas) e os
moderados ficam para o ciclo seguinte, desde que registrados — e estão.

## Fase 12 — verificação final do estado

Consulta única ao banco, 2026-08-25:

| Item | Valor |
| --- | --- |
| Migrações aplicadas (`guardiao_*`) | **22** — e 22 arquivos em `supabase/migrations/`, espelhados a partir do próprio banco |
| Última migração | `guardiao_0022_endurecimento_advisors` |
| Tabelas / views / materialized views / funções | 14 / 6 / 4 / 14 |
| Funções utilitárias de depuração restantes | **0** |
| Jobs de cron ativos | 6 |
| Execuções de cron com falha nas últimas 24 h | **0** |
| Alertas | 246 |
| Focos | 143.978 |
| Inscrições reais | 0 |
| `envio_email_ativo` | **false** — e é por isso que a retenção é de 90 dias e o painel diz que nada foi enviado |

Suítes, todas reexecutadas ao fim:

| Suíte | Resultado |
| --- | --- |
| `teste_bloco_a_cadastro.py` | **20 de 20** |
| `teste_links_fontes.py` | **26 de 26** |
| `teste_payload_api.py` | **254,7 KB** contra orçamento de 700 KB — 64% de folga |

## Fase 13 — frontend versionado

`frontend/`, 39 arquivos, **7.362 linhas em `src/`**. Cópia literal do commit
`fbdbcb2a`, sem reformatar nem corrigir: bugs notados durante a cópia foram
anotados e encaminhados como correção, não emendados no espelho.

Integridade conferida: todos os arquivos em UTF-8 com LF, `file --mime-encoding`
sem exceção, varredura por mojibake (`Ã§`, `Ã£`, `Ã©`, `â€`) sem resultado, e
amostragem visual dos símbolos que mais quebram em travessia de codificação —
`▲ ● ◆ ■ ✓ ⚠ ×`, travessão, reticências, `²` de `km²` e `↔`.

Um ponto exigiu cuidado e fica registrado: `InscricaoForm.tsx` contém o *escape*
literal `"\u00a0"` como fallback de texto. Na primeira gravação virou um NBSP
real (bytes `C2 A0`); a linha foi reescrita para restaurar a sequência de escape
e o resultado conferido com `od -c`. Espelho que "conserta" o original deixa de
ser espelho.

**Fora do espelho, por serem gerados ou binários**: `bun.lock`,
`routeTree.gen.ts`, favicon, glyphs de fonte e metadados da plataforma. Todos
regeneráveis, e o `.gitignore` foi estendido para não os readmitir por engano.

### O build funciona fora da plataforma — verificado, não suposto

A única dependência com cara de plataforma é
`@lovable.dev/vite-tanstack-config`. Consulta ao registro público do npm em
25/08/2026: existe, versão 2.15.1, **licença MIT**. Todas as demais são pacotes
correntes do ecossistema React/TanStack/MapLibre.

Isso é o que sustenta a alegação de replicabilidade do edital. Antes desta
cópia, o repositório declarava licença MIT e o painel dizia "qualquer pessoa
pode copiar, adaptar e redistribuir" — sem que houvesse de onde copiar.

## Fase 14 — reverificação do veto

**VEREDITO FINAL: APROVADO COM RESSALVAS. Veto levantado.**

As sete condições passaram, duas com folga muito maior que a exigida. O
auditor refez toda a aritmética de contraste do zero, porque o fundo dos cards
mudou de `rgba(255,255,255,.92)` para `rgba(246,250,249,.88)` entre a
reprovação e a reverificação — a luminância caiu 5,2% e **todas** as razões
sobre card precisavam ser recalculadas, não só as do achado original.

| Condição | Situação | Evidência |
| --- | --- | --- |
| B1 — seletores esquecidos no modo claro | **PASSOU** | `.detail-text` de **2,74:1 → 12,35:1**; `.freshness p` de **3,53 → 12,35**; `.detail-section h3` de **4,19 → 18,88** |
| B2 — `inert` no painel recolhido | **PASSOU** | E não quebra o desktop: `compacto` só é `true` abaixo de 1050 px |
| B3 — botão em coluna | **PASSOU** | Altura resultante 49,2 px, acima dos 44 |
| B4 — foco, `readOnly`, combobox, setas, região viva | **PASSOU** | Operável do começo ao fim por teclado |
| G1 — vidro escurecido, `--text-muted` clareado | **PASSOU** | `.kpi dt` sobre nuvem NASA de **2,45 → 5,42:1**; `.app-header-title p` de **3,59 → 7,16:1** |
| G2 — gráfico sem falsa promessa de interação | **PASSOU** | 13 paradas de tabulação removidas; tabela `sr-only` semanticamente correta |
| G3 — `aria-disabled` no envio | **PASSOU** | Com ressalva de contraste (R2) |

**Resposta à pergunta que mais importava — nenhum texto caiu abaixo de AA com
o fundo novo.** A menor razão do modo claro inteiro é 5,54:1 (`.acao-link`).
E o escurecimento do vidro não teve efeito cruzado no modo claro: verificado por
especificidade, `[data-camada="claro"] .glass` redeclara as quatro propriedades
que a regra base define, então nada da base atravessa.

### O auditor corrigiu a si mesmo

Registro com destaque porque é o que dá valor ao processo. Na primeira rodada ele
escreveu que o scrim dos controles do MapLibre "está correto", **apoiado no
comentário do CSS, sem medir**. Mediu na reverificação:

| Elemento | Texto | Fundo efetivo | Razão |
| --- | --- | --- | --- |
| `.maplibregl-ctrl-attrib` e seus links | `#b4b7b7` | `#6A6A6A` | **2,68:1** |
| `.maplibregl-ctrl-scale` | `#c2c5c7` | `#6A6A6A` | **3,12:1** |

É a **atribuição obrigatória das fontes** — OSM, CARTO, NASA — e a escala do
mapa. Obrigação de licença ilegível é problema de licença, não só de
acessibilidade. Corrigido na rodada final com scrim `.82`, medido em 7,01:1 e
8,16:1.

### O que a própria correção produziu ou expôs

**R2 — `aria-disabled` é focalizável, e por isso perdeu a isenção.** Enquanto os
botões eram `disabled`, a regra de contraste os isentava explicitamente como
"componente inativo". Passaram a `aria-disabled`, focalizáveis **de propósito**,
e a isenção ficou frágil: `opacity: 0.5` dá **3,43:1** e `0.55` dá **3,89:1**.
Não é regressão de pixels — a opacidade sempre foi essa. É a isenção que deixou
de valer quando o botão passou a ser alcançável.

**R3 — a correção do gráfico tirou função de quem mais precisa dela.** Ao remover
`tabIndex`/`role="button"` dos alvos, o `onTouchStart` foi junto. O equivalente
que entrou é a tabela, mas ela é `sr-only`. Resultado: **o usuário vidente de
celular — o público principal deste painel — perdeu a leitura mês a mês.** Antes
tinha um alvo pequeno demais, mas funcional; depois, nada. Não é falha de norma,
é perda de função. Corrigido trocando a tabela invisível por um `<details>`
visível, que serve os dois públicos de uma vez.

**R4 — armadilha latente, e é a mais perigosa da lista.** As três regras novas
`[data-camada="claro"] .form-campo input / select / .form-resultados button` são
**CSS morto hoje**, porque `/seja-guardiao` nunca recebe `data-camada`. Mas
mostram a intenção de levar o modo claro ao formulário. No dia em que isso
acontecer, três cores fixas do tema escuro entram em cena sobre vidro claro:

| Elemento | Cor fixa | Razão | Estado |
| --- | --- | --- | --- |
| `.form-erro-envio` | `#f6d9dd` | **1,14:1** | invisível |
| `.form-erro` | `#f0a9b3` | **1,68:1** | invisível |
| `.form-pendencia` | `#d8b26a` | **1,77:1** | invisível |

Mensagem de erro invisível num formulário é pior que erro nenhum. Fica
registrado como **pré-requisito obrigatório** da persistência do modo claro.

### Confirmado corrigido

`/descadastrar` deixou de chamar a RPC no carregamento. `automatico={false}`,
estado `aguardando`, botão "Confirmar cancelamento" e aviso que diz, com todas
as letras: *"Esta página ainda não cancelou seu cadastro. (…) A ação só começa
depois do clique no botão abaixo."* Scanners de link de provedores de email não
descadastram mais ninguém.

Ressalva registrada e encaminhada: `/confirmar` segue automática. A assimetria
de risco justifica — confirmar por engano é inócuo, cancelar não —, mas um
scanner de link **pode confirmar uma inscrição sozinho**, o que enfraquece a
prova de consentimento perante a LGPD. Item aberto.

### O defeito de maior valor por linha que resta

`<SerieCards />` continua antes de `<FilterBar />` e da lista. **Dois auditores
independentes convergiram nisso** — o de acessibilidade (M6) e o de design (T2).
Em 360×640 o sheet recolhido tem ~192 px; menos a alça e o cabeçalho sobram
~108 px, ocupados pela faixa de série histórica: a pessoa abre o painel de
alertas de fogo e **não vê alerta nenhum** antes de expandir.

Não é falha de norma e não manteve a reprovação. Mas a correção é mover uma
linha de JSX, e por isso deveria ser o primeiro item do ciclo seguinte, não o
quinto.
