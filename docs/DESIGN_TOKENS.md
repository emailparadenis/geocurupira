# Design tokens — Guardião da Floresta

Fonte: `midias/especificacao_visual_modelo_layout.md` (84 KB, 20 seções),
`midias/modelo_layout.css` (tokens normalizados do vídeo de referência
1024×694) e `midias/demo_modelo_layout.html`. Extraído em 2026-08-25.

A referência descreve uma interface de **grafo regulatório**; o painel do
Guardião é um **mapa**. Os tokens de superfície, texto, tipografia, espaço,
raio, vidro e movimento transferem diretamente; a semântica cromática foi
remapeada para severidade de alerta (tabela abaixo), mantendo as famílias.

## 1. Superfícies (dark, glassmorphism)

| Token | Hex | Papel |
| --- | --- | --- |
| `--bg-black` | `#020202` | Fundo final, bordas do canvas |
| `--bg-deep` | `#0E1011` | Fundo intermediário |
| `--bg-soft` | `#151919` | Superfícies discretas |
| `--panel-0` | `#0C1314` | Cards escuros e dock |
| `--panel-1` | `#1C2021` | Cards internos |
| `--panel-teal` | `#203433` | Vidro verde-petróleo |
| `--panel-teal-2` | `#293F3E` | Gradientes claros de painel |
| `--line-subtle` | `rgba(131,211,207,.18)` | Borda padrão de card |
| `--line-strong` | `rgba(131,211,207,.42)` | Borda de destaque |

Fundo cinematográfico: radial verde-petróleo `rgba(50,95,94,.56)` no centro
→ `#020202` nas bordas, sobre `linear-gradient(180deg,#071012,#020202)`.

## 2. Texto

| Token | Hex | Papel |
| --- | --- | --- |
| `--text-primary` | `#F6F6FB` | Títulos, valores |
| `--text-high` | `#E6E7EB` | Alto contraste |
| `--text-secondary` | `#C2C5C7` | Corpo |
| `--text-muted` | `#969999` | Metadados — a própria espec §16 manda CLAREAR em produção para contraste AA |
| `--text-dim` | `#777978` | Terciário (evitar sobre satélite) |

## 3. Acentos e escala de severidade (remapeada para alertas)

| Família | Hex | Na espec original | No painel Guardião |
| --- | --- | --- | --- |
| Vinho | `#8F3541` (variante clara `#C25062` para marcador sobre satélite) | sentimento negativo, alerta | **CRITICA** |
| Dourado | `#E7D3B0` / `#CDB697` | nó central, seleção | **ALTA** + estado selecionado |
| Ciano | `#83D3CF` / `#38BFC0` / `#21BAB2` | ações, arestas ativas | **MEDIA** + ações/botões primários |
| Verde | `#88C9A4` | serviços, positivo | **BAIXA** + estados de sucesso |
| Roxo | `#C8ADF3` / `#8D73B9` | legislação | polígonos de TI (overlay) |
| Rosa | `#F0ADCA` / `#CE88A5` | entidades | reservado (UCs quando carregadas) |

**Regra anti-daltonismo (espec §16 “não dependa apenas da cor”):** cada
severidade carrega também ícone e forma distintos (CRITICA ▲, ALTA ●,
MEDIA ◆, BAIXA ■) e rótulo textual no card. No mapa, tamanho do marcador
acompanha severidade.

## 4. Tipografia

`Inter, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
`font-variant-numeric: tabular-nums`. Escala de referência:

- Título de painel 18–22 px / 500 / lh 1,25 / ls −0.018em
- Número de KPI 18–20 px / 400–500
- Corpo 12 px (min. produção; espec proíbe < 10 px), lh 1,35–1,45
- Overline 10–12 px / 600 / ls 0.08em; badges 9 px+ / 500–600
- `clamp()` apenas em títulos e valores principais

## 5. Espaço, raio, sombra, vidro

- Escala de 4 px: 4/8/12/16/20/24/32/40 (`--s-1..--s-10`)
- Raios: badge 4, card-métrica 8, card interno 12, card grande 18,
  painel lateral 24, dock/bottom-sheet 26–28, pill 999
- Card de vidro: `linear-gradient(145deg, rgba(41,63,62,.78), rgba(10,17,18,.92))`,
  borda `1px solid rgba(131,211,207,.18)`,
  `backdrop-filter: blur(14–22px) saturate(112–120%)`,
  sombra `0 18px 44px rgba(0,0,0,.36)`, luz interna `inset 0 1px rgba(255,255,255,.03–.08)`
- Card selecionado: borda 2 px dourada `rgba(231,211,176,.84)` + reflexo radial
- Botão principal: `linear-gradient(135deg, #83D3CF, #A7E5C1)` com texto escuro

## 6. Movimento

`--dur-fast` 180 ms, `--dur-ui` 420 ms, `--dur-scene` 950 ms;
easings `cubic-bezier(0.2,0.8,0.2,1)` e spring `(0.16,1,0.3,1)`.
`prefers-reduced-motion` obrigatório (espec §16). Animação explica mudança
de contexto, nunca é só decoração (espec §2).

## 7. Responsividade (espec §12, adaptada ao mapa)

- ≥1050 px: mapa + painel lateral fixo à direita (~326 px, radius 24)
- 820–1049: painel estreito, textos secundários ocultos
- ≤819: ficha de alerta em **bottom sheet** radius 26–28; controles
  `left/right: 12px`; alvo de toque mínimo **44×44 px**

## 8. Legibilidade sobre imagem de satélite (adaptação própria)

A espec trata de fundo preto controlado; satélite é fundo hostil e variável.
Regras derivadas: (a) todo texto sobre o mapa vive DENTRO de card de vidro,
nunca solto; (b) scrim `rgba(2,2,2,.55)` sob controles; (c) polígonos de TI
em roxo `#C8ADF3` com traço 2 px sólido + preenchimento ≤ 18% de opacidade;
(d) alternância obrigatória satélite ↔ base cartográfica escura, porque
texto sobre satélite degrada em tela pequena sob sol.

## 9. Proibições da espec

Cards brancos; barra de navegação tradicional; gradientes genéricos;
brilho em alta frequência; texto < 10 px; dependência exclusiva de cor.

## 10. Derivados registrados na implementação (Sprint 4, parecer C)

Cores derivadas das famílias, usadas pelo painel e agora parte da paleta
auditável: texto sobre gradiente ciano `#06211F`; textos de badge
`#F6D9DD` (crítico), `#F2E8D5` (alta), `#DFF3F1` (média), `#DDF0E4`
(baixa); segunda parada do gradiente do botão `#A7E5C1` (da própria espec
§6.4). Raio dos marcadores no mapa acompanha severidade: CRITICA 10,
ALTA 8,5, MEDIA 7, BAIXA 5,5 px — severidade nunca é comunicada só por cor,
nem nos cards nem no mapa.

## 11. Terceiro provedor de camada base — comparação e decisão (2026-08-25)

Critério de decisão na ordem fixada no prompt: **(1) licença e exigência de
atribuição, (2) frequência de atualização, (3) latência e peso em 3G.** Estética
entra depois, como desempate, nunca antes.

Todos os candidatos foram sondados de fato — uma requisição real de tile na
Amazônia (z6/x22/y30 ou equivalente), medindo código HTTP, bytes e tempo total:

| Candidato | HTTP | Bytes | Tempo | Licença | Atualização | Veredito |
| --- | --- | --- | --- | --- | --- | --- |
| **OpenFreeMap** (Positron, vetorial) | 200 | 25 KB (style) | 0,51 s | Código MIT, dados OSM (ODbL). **Sem chave, sem limite de requisições, auto-hospedável** | Contínua (OSM) | **ESCOLHIDO** |
| EOX Sentinel-2 cloudless 2024 | 200 | 1,7 KB | 2,28 s | **CC BY-NC-SA 4.0** — não comercial + ShareAlike | Mosaico anual | Recusado |
| ESRI World Imagery | 200 | 7,1 KB | 0,56 s | Termos ArcGIS, restritivos fora do ecossistema Esri | Variável | Recusado |
| CARTO Positron (raster) | 200 | 1,4 KB | 0,73 s | Gratuito com atribuição, revogável | Contínua | Descartado: mesmo fornecedor já em uso |
| NASA GIBS MODIS (em uso) | 200 | 19 KB | 1,09 s | Domínio público | **Diária** | Mantido |

**Por que OpenFreeMap e não o EOX**, apesar de o Sentinel-2 ser visualmente
muito superior (10 m contra os 250 m do MODIS): a licença CC BY-**NC**-SA
proíbe uso comercial e contamina por ShareAlike. O critério 1 decide antes do
critério 3, e replicabilidade é peso 1 no edital (item 8.2). Um replicador com
qualquer braço comercial não poderia reusar o painel — o que esvazia justamente
a nota que o projeto quer. Foi o mesmo raciocínio que já descartou o Mapbox.

**Por que OpenFreeMap e não mais um raster do CARTO**: OpenFreeMap serve tiles
VETORIAIS (nítidos em tela retina, rótulos estilizáveis pelos tokens deste
documento) e, decisivo, **pode ser auto-hospedado**. Isso promove o plano B de
replicabilidade registrado em `ARCHITECTURE.md` a caminho principal: se o
serviço público sair do ar, sobe-se o próprio. Nenhum outro candidato oferece
isso. Risco conhecido e registrado: é mantido por uma pessoa (Zsolt Ero), sem
SLA. Atribuição obrigatória: `OpenFreeMap © OpenMapTiles Data from OpenStreetMap`.

**Papel de cada camada no painel** — três camadas com três funções distintas,
não três opções redundantes:

| Camada | Fornecedor | Para quê |
| --- | --- | --- |
| Escuro (padrão) | CARTO Dark Matter | Leitura noturna e em tela; máximo contraste para os marcadores de severidade |
| Satélite | NASA GIBS MODIS | "O que aconteceu ontem" — mosaico diário, 250 m |
| **Claro (novo)** | **OpenFreeMap Positron** | **Leitura em campo, sob sol direto** — o modo escuro desaparece na tela de celular ao ar livre |

## 12. Referência do Felt Maps — o arquivo NÃO existe (achado registrado)

O prompt mandava localizar o HTML do Felt na pasta de mídias e extrair dele a
linguagem visual. **Não existe.** `midias/` contém quatro arquivos:
`demo_modelo_layout.html`, `especificacao_visual_modelo_layout.md`,
`modelo_layout.css` e `modelo_layout.mp4`. Uma busca por `felt`, sem diferenciar
maiúsculas, em todo o conteúdo de `midias/` retorna zero ocorrência.

Aplicando a regra que o próprio prompt fixa para o item 5 ("se não existir,
propor uma sequência equivalente a partir dos tokens já extraídos e registrar a
substituição"), a substituição é esta: a linguagem de movimento vem do
`modelo_layout.css`, que já traz exatamente os elementos que se buscavam no
Felt. Extraído do arquivo real:

| Elemento buscado no Felt | Encontrado em `modelo_layout.css` |
| --- | --- |
| Curva e duração das transições de câmera | `--dur-fast` 180 ms, `--dur-ui` 420 ms, `--dur-scene` 950 ms |
| Curva de easing | `cubic-bezier(0.2, 0.8, 0.2, 1)` (saída) e `cubic-bezier(0.16, 1, 0.3, 1)` (mola) |
| Entrada de painel flutuante | `animation: card-enter 520ms var(--ease-spring) forwards`, com escalonamento de 80/160/240/320 ms |
| Transição composta de painel | `opacity var(--dur-ui) ease 240ms, transform 620ms var(--ease-spring) 180ms` |
| Movimento ambiente contínuo | `ambient-breathe 5.2s ease-in-out infinite` (usar com muita parcimônia: o assunto é queimada) |

Tradução para o MapLibre, para que o resultado se aproxime do Felt **sem
depender dele**: `flyTo` com `curve: 1.42`, `speed: 1.2` e função de easing que
reproduz `cubic-bezier(0.2, 0.8, 0.2, 1)`; troca de camada base com
crossfade de `--dur-ui`; painéis entrando com `card-enter` escalonado.
Tudo sob `prefers-reduced-motion`, que substitui qualquer animação por corte
seco (`jumpTo`).

**Embed ao vivo do Felt fica FORA desta sprint**, como o próprio prompt
determina, e por motivo de licença: o embed exige plano Professional ou
Enterprise; o plano gratuito Personal exclui uso institucional e não inclui
embed; e o desconto para ONG do Felt é restrito a entidade 501(c)(3) americana,
o que não se aplica. Um iframe pago colidiria de frente com a decisão registrada
em `ARCHITECTURE.md` de evitar licenciamento oneroso. Condições para reabrir o
item, ambas necessárias: decisão consciente do Denis de assinar o plano, e
parecer do agente F de que o custo recorrente não derruba a narrativa de
replicabilidade.
