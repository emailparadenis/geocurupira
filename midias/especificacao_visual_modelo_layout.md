# Especificação visual — Interface de inteligência regulatória em grafo

> **Arquivo analisado:** `modelo_layout.mp4`  
> **Base de medição:** 1024 × 694 px, 60 fps, duração aproximada de 45,67 s.  
> **Ciclo visual:** o vídeo contém aproximadamente duas repetições de uma sequência de cerca de 21 s.  
> **Precisão das cores:** os valores abaixo foram amostrados e normalizados diretamente do MP4. Como o vídeo utiliza compressão H.264, transparências, glow, blur e gradientes, eles reproduzem com fidelidade o resultado visível, mas não constituem prova dos tokens originais do arquivo-fonte do design.

![Prévia dos três estados implementados](preview_modelo_layout.png)

## 1. Síntese do design

O visual combina **grafo de conhecimento**, **dashboard analítico**, **glassmorphism escuro** e **animações cinematográficas de foco**. A tela é construída como um palco único, sem navegação tradicional aparente. O conteúdo muda entre três estados principais:

1. **Foco em uma norma ou entidade:** orbe à esquerda, pilha vertical de indicadores, leque de relações e painel de detalhes à direita.
2. **Rede global:** grafo temático em tela cheia, linha do tempo lateral, legenda compacta e dock de consulta no canto inferior direito.
3. **Análise assistida:** a câmera aproxima uma região da rede, abre um painel flutuante de recomendações e reposiciona o dock de consulta para o centro inferior.

A hierarquia visual depende menos de caixas rígidas e mais de quatro recursos: **luminosidade**, **cor semântica**, **escala do nó** e **espessura das conexões**. O plano de fundo permanece quase preto nas bordas e recebe uma iluminação radial verde-petróleo no centro.

## 2. Princípios visuais

| Princípio | Aplicação observada | Regra de implementação |
|---|---|---|
| Foco radial | O elemento selecionado emite anéis, partículas e linhas luminosas | Use um nó central com 3 a 5 anéis, glow e pulso entre 0,96 e 1,05 de escala |
| Profundidade por transparência | Painéis escuros deixam o grafo aparecer de modo difuso | Fundo `rgba`, `backdrop-filter: blur(16px–24px)` e borda clara com baixa opacidade |
| Cor semântica | Dourado indica elemento central; rosa, entidades; roxo, legislação; verde, serviços | Mantenha a cor vinculada ao tipo de dado em todos os estados |
| Densidade controlada | A rede tem muitos elementos, mas os controles são mínimos | Evite barras superiores e menus persistentes; concentre ações no dock inferior |
| Movimento orientado a significado | Linhas se desenham, partículas percorrem arestas e painéis entram da direção relacionada | Use animação para explicar mudança de contexto, não apenas como decoração |
| Contraste localizado | Áreas selecionadas ficam mais claras sem iluminar a tela inteira | Aplique glow e gradientes apenas no foco, na aresta selecionada e nos botões principais |

## 3. Estrutura de layout

### 3.1 Sistema de camadas

A aplicação deve ser construída em camadas absolutas dentro de um contêiner com `position: relative`, `overflow: hidden` e `isolation: isolate`.

| Camada | Conteúdo | `z-index` recomendado |
|---|---|---:|
| 0 | Fundo preto, gradiente radial verde-petróleo | 0 |
| 1 | Arestas do grafo, linhas auxiliares e partículas | 1 |
| 2 | Nós, orbes, rótulos e badges | 2–3 |
| 3 | Linha do tempo, legenda e indicadores auxiliares | 4–5 |
| 4 | Pilha de cards e painel de detalhes | 6–8 |
| 5 | Painel de análise por IA | 10 |
| 6 | Dock de consulta e ações | 11 |
| 7 | Vinheta, granulação e acabamento óptico, sem eventos de ponteiro | 20 |
| 8 | Controles exclusivos de protótipo, removidos em produção | 50 |

### 3.2 Dimensões de referência

As medidas seguintes são aproximadas e foram extraídas de quadros representativos do vídeo em 1024 × 694 px.

| Componente | Posição aproximada | Dimensão aproximada | Proporção recomendada |
|---|---:|---:|---:|
| Canvas | `x: 0`, `y: 0` | `1024 × 694` | `100vw × 100svh` |
| Painel de detalhes | `x: 683`, `y: 33` | `326 × 552` | `right: 1,5%`, `top: 4,7%`, `width: 31,8%`, `height: 79,5%` |
| Campo do orbe focal | `x: 0–230`, `y: 195–450` | cerca de `230 × 255` | `left: 0–5%`, `top: 28–32%`, `width: 19–22%` |
| Pilha de métricas no estado detalhado | `x: 259`, `y: 195` | cerca de `113 × 266` | `left: 25,3%`, `top: 28,1%`, `width: 11–16%` |
| Card de métrica | — | `113 × 40` no estado compacto; até `160 × 55` na transição | `width: clamp(142px, 15,7vw, 180px)` |
| Leque de relações | `x: 380–682`, `y: 40–605` | cerca de `302 × 565` | `left: 36–38%`, `top: 6–8%`, `width: 30–32%`, `height: 80–82%` |
| Linha do tempo | `x: 0`, `y: 0` | `78 × 694` | `width: 7,6%`, altura total |
| Legenda | `x: 42`, `y: 512` | `86 × 165` | `left: 4,1%`, `bottom: 2,5%`, `width: 8–12%` |
| Dock na rede global | `x: 619`, `y: 568` | `398 × 114` | `right: 2,2%`, `bottom: 2,6%`, `width: 39–40%` |
| Painel flutuante de análise | `x: 242`, `y: 276` | `575 × 226` | centralizado, `width: 56%`, `bottom: 26–28%` |
| Dock no estado de análise | `x: 248`, `y: 514` | `563 × 166` | centralizado, `width: 55–56%`, `bottom: 2–3%` |
| Nó constitucional principal | próximo a `x: 50%`, `y: 38–43%` | diâmetro visual de `70–95 px` | 1,6 a 2,2 vezes o diâmetro dos nós temáticos |

### 3.3 Regra de escala

Para manter a composição original sem distorção, o grafo deve usar um `viewBox`, enquanto os painéis devem ser posicionados em percentuais.

```html
<svg class="graph-svg"
     viewBox="0 0 1440 900"
     preserveAspectRatio="xMidYMid slice">
  <!-- nós e arestas -->
</svg>

<style>
.graph-svg {
  width: 100%;
  height: 100%;
}

.detail-panel {
  top: 4.7%;
  right: 1.5%;
  width: min(31.8%, 390px);
  height: min(79.5%, 620px);
}
</style>
```

Em telas muito largas, limite a largura dos painéis com `max-width`. Em telas baixas, priorize `bottom`, `max-height` e rolagem interna. Não escale toda a interface com `transform: scale()`, porque isso reduz legibilidade e qualidade de foco.

## 4. Estados da interface

### 4.1 Estado A — foco em uma norma

**Composição:**

- título centralizado sobre o orbe;
- orbe roxo com anéis concêntricos e halo radial;
- cinco cards empilhados;
- terceiro card selecionado com borda dourada;
- linhas curvas que saem do card selecionado e terminam em itens relacionados;
- painel de detalhes deslizando pela direita;
- dock reduzido no canto inferior direito.

**Comportamento:** os cards entram em sequência, com atraso de aproximadamente 80 ms entre eles. Após a seleção, as curvas são desenhadas da esquerda para a direita e os rótulos aparecem com pequeno atraso. O painel de detalhes entra apenas depois que o leque de relações já está compreensível.

### 4.2 Estado B — rede global

**Composição:**

- grafo ocupando o canvas inteiro;
- nó constitucional dourado como centro de gravidade;
- nós temáticos rosa ou roxo;
- satélites verdes e pequenos indicadores numéricos;
- arestas principais contínuas e brilhantes;
- arestas secundárias finas e pontilhadas;
- linha do tempo à esquerda;
- legenda no canto inferior esquerdo;
- dock de análise no canto inferior direito.

**Comportamento:** o estado surge por zoom-out a partir do nó central. As conexões principais recebem glow e algumas partículas percorrem as arestas. O restante da rede deve permanecer mais discreto para não competir com o foco.

### 4.3 Estado C — análise assistida

**Composição:**

- rede ampliada e deslocada para trás;
- painel `RI Analysis` centralizado na metade inferior;
- duas recomendações em cards internos;
- dock centralizado abaixo do painel;
- fundo ligeiramente dessaturado e escurecido.

**Comportamento:** o grafo é reposicionado antes da entrada do painel. O painel sobe cerca de 24–32 px e aumenta de `scale(0.96)` para `scale(1)`. O dock se desloca do canto direito para o centro, preservando continuidade espacial.

### 4.4 Estado D — transição de colapso e expansão

O vídeo usa um estado intermediário no qual toda a rede se contrai para um orbe central luminoso. Esse recurso pode ser reproduzido com:

```css
.scene--collapsing .global-network {
  opacity: 0;
  transform: scale(0.28);
  filter: brightness(1.4) blur(1px);
}

.scene--collapsing .central-orb {
  opacity: 1;
  transform: scale(1.25);
}
```

Para uma transição realmente contínua entre coordenadas, prefira interpolar posições com D3, GSAP, Framer Motion ou Web Animations API, em vez de trocar dois SVGs por `display: none`.

## 5. Componentes de cards

### 5.1 Card-base de vidro

| Propriedade | Valor recomendado |
|---|---|
| Fundo | `linear-gradient(145deg, rgba(41,63,62,.78), rgba(10,17,18,.92))` |
| Borda | `1px solid rgba(131,211,207,.18)` |
| Radius | `8–12 px` para cards pequenos; `24–28 px` para painéis e dock |
| Blur | `backdrop-filter: blur(14px–22px) saturate(112%–120%)` |
| Sombra | `0 18px 44px rgba(0,0,0,.36)` |
| Luz interna | `inset 0 1px rgba(255,255,255,.03–.08)` |
| Padding | `12–20 px`, conforme densidade |

### 5.2 Card de métrica

- altura de referência: 40–55 px;
- ícone à esquerda, 12–14 px;
- número entre 17 e 19 px;
- rótulo entre 8 e 10 px;
- borda de 1 px;
- entrada com `translateX(18px)` e `opacity: 0`;
- hover com highlight radial vindo do canto superior direito.

### 5.3 Card selecionado

```css
.metric-card.is-selected {
  border: 2px solid rgba(231, 211, 176, 0.84);
  background:
    radial-gradient(circle at 88% 26%, rgba(248, 237, 157, 0.55), transparent 38%),
    linear-gradient(115deg, rgba(18,24,23,.96), rgba(75,68,52,.76));
  box-shadow:
    0 0 22px rgba(231,211,176,.18),
    inset 0 1px rgba(255,255,255,.08);
}
```

### 5.4 Painel de detalhes

- largura: aproximadamente 326 px na referência;
- radius: 24 px;
- padding: 20 px;
- título: duas a três linhas;
- status em subcard;
- bloco de sentimento em fundo vinho-preto;
- quatro KPIs em grade 2 × 2;
- ação de análise ao final.

### 5.5 Card de sentimento

- fundo quase preto com glow vinho localizado;
- percentual principal entre 30 e 34 px;
- variação mensal em rosa;
- minigráfico de barras alinhado à direita;
- badge de classificação no canto superior direito.

### 5.6 Card de recomendação por IA

- altura: 76–84 px;
- grid com título à esquerda e referência à direita;
- descrição abaixo em texto reduzido;
- gradiente rosa na recomendação crítica;
- gradiente verde-petróleo na recomendação propositiva;
- marcador visual semelhante a colchete antes do título.

### 5.7 Dock de comando

O dock é o principal componente interativo persistente. Deve conter:

- linha superior com quatro KPIs, quando houver espaço;
- input branco em formato pill;
- botão circular escuro de envio;
- controles de agente à esquerda;
- botão principal em ciano à direita.

No estado de foco, a linha de KPIs pode ser ocultada para reduzir altura. No estado de análise, o dock deve ampliar a largura e ficar centralizado.

## 6. Paleta de cores

### 6.1 Superfícies

| Token | Hex | RGB | Uso |
|---|---|---|---|
| `--bg-black` | `#020202` | `rgb(2, 2, 2)` | Bordas do canvas e fundo final |
| `--bg-deep` | `#0E1011` | `rgb(14, 16, 17)` | Fundo intermediário e painéis profundos |
| `--bg-soft` | `#151919` | `rgb(21, 25, 25)` | Superfícies discretas |
| `--panel-0` | `#0C1314` | `rgb(12, 19, 20)` | Cards escuros e dock |
| `--panel-1` | `#1C2021` | `rgb(28, 32, 33)` | Cards internos |
| `--panel-teal` | `#203433` | `rgb(32, 52, 51)` | Vidro verde-petróleo |
| `--panel-teal-2` | `#293F3E` | `rgb(41, 63, 62)` | Gradientes claros de painel |
| `--teal-surface` | `#325F5E` | `rgb(50, 95, 94)` | Reflexos e estados de hover |

### 6.2 Texto

| Token | Hex | RGB | Uso |
|---|---|---|---|
| `--text-primary` | `#F6F6FB` | `rgb(246, 246, 251)` | Títulos, valores e rótulos principais |
| `--text-high` | `#E6E7EB` | `rgb(230, 231, 235)` | Texto de alto contraste |
| `--text-secondary` | `#C2C5C7` | `rgb(194, 197, 199)` | Corpo e subtítulos |
| `--text-muted` | `#969999` | `rgb(150, 153, 153)` | Descrições e metadados |
| `--text-dim` | `#777978` | `rgb(119, 121, 120)` | Linha do tempo inativa e informações terciárias |

### 6.3 Acentos

| Família | Hex principal | RGB | Variações úteis | Função |
|---|---|---|---|---|
| Ciano-claro | `#83D3CF` | `rgb(131, 211, 207)` | `#38BFC0`, `#21BAB2`, `#1E868A` | Ações, arestas ativas, indicadores e glow |
| Verde | `#88C9A4` | `rgb(136, 201, 164)` | `#6DAF8A`, `#52906D` | Serviços, satélites e estados positivos |
| Dourado | `#E7D3B0` | `rgb(231, 211, 176)` | `#CDB697`, `#8F7E65` | Nó central, seleção e conexões prioritárias |
| Roxo | `#C8ADF3` | `rgb(200, 173, 243)` | `#8D73B9`, `#645482` | Legislação, orbe focal e nós secundários |
| Rosa | `#F0ADCA` | `rgb(240, 173, 202)` | `#CE88A5`, `#855266` | Entidades, áreas temáticas e análises críticas |
| Vinho | `#8F3541` | `rgb(143, 53, 65)` | `#653540` | Sentimento negativo, queda e alerta |

### 6.4 Gradientes essenciais

```css
/* Fundo cinematográfico */
background:
  radial-gradient(
    ellipse 76% 88% at 50% 38%,
    rgba(50,95,94,.56) 0%,
    rgba(32,52,51,.36) 31%,
    rgba(14,16,17,.84) 64%,
    rgba(2,2,2,.98) 90%
  ),
  linear-gradient(180deg, #071012 0%, #020202 100%);

/* Painel de vidro */
background: linear-gradient(
  145deg,
  rgba(41,63,62,.86),
  rgba(12,19,20,.92) 74%
);

/* Bloco de sentimento */
background:
  radial-gradient(circle at 10% 55%, rgba(143,53,65,.42), transparent 50%),
  linear-gradient(120deg, rgba(24,15,18,.97), rgba(8,12,16,.94));

/* Botão principal */
background: linear-gradient(135deg, #83D3CF, #A7E5C1);
```

## 7. Tipografia

A família tipográfica exata não pode ser confirmada apenas pelo MP4. A reprodução mais próxima e segura é **Inter**, com `Segoe UI`, `Roboto`, `Helvetica` e `Arial` como fallback. Para uma aparência mais editorial, `Manrope` também funciona, mas altera a largura dos rótulos do grafo.

```css
font-family: Inter, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
font-variant-numeric: tabular-nums;
-webkit-font-smoothing: antialiased;
text-rendering: geometricPrecision;
```

| Elemento | Tamanho na referência | Peso | Altura de linha | Espaçamento |
|---|---:|---:|---:|---:|
| Título do painel | 18–22 px | 500 | 1,25–1,30 | `-0.018em` |
| Rótulo de nó principal | 17–19 px | 500–600 | 1,15 | normal |
| Rótulo de nó temático | 13–17 px | 500 | 1,15 | normal |
| Percentual de sentimento | 30–34 px | 400 | 1 | normal |
| Número de KPI | 18–20 px | 400–500 | 1 | normal |
| Número em card de métrica | 17–19 px | 500 | 1 | normal |
| Corpo de painel | 10–12 px | 400 | 1,35–1,45 | normal |
| Rótulo de card | 8–10 px | 400 | 1,2 | normal |
| Overline `RI ANALYSIS` | 10–12 px | 600 | 1 | `0.08em` |
| Badge e metadados | 8–9 px | 500–600 | 1 | `0.04em–0.08em` |
| Texto do input | 11–13 px | 400 | 1 | normal |

Para responsividade, use `clamp()` apenas nos títulos e valores principais. Textos mínimos nunca devem ficar abaixo de 10 px em produção, mesmo que o vídeo utilize rótulos menores.

## 8. Espaçamento, bordas e sombras

### 8.1 Escala espacial

| Token | Valor | Aplicação |
|---|---:|---|
| `--s-1` | 4 px | Badge, microgap e ajuste óptico |
| `--s-2` | 8 px | Gap interno de cards |
| `--s-3` | 12 px | Padding de card compacto |
| `--s-4` | 16 px | Padding padrão e gap entre blocos |
| `--s-5` | 20 px | Padding de painel |
| `--s-6` | 24 px | Separação entre áreas maiores |
| `--s-8` | 32 px | Entrada de painéis e margens de palco |
| `--s-10` | 40 px | Distâncias de composição em desktop |

### 8.2 Raios

| Elemento | Radius |
|---|---:|
| Badge | 4 px |
| Card de métrica | 8 px |
| Card interno | 12 px |
| Card grande intermediário | 18 px |
| Painel lateral | 24 px |
| Dock e painel de análise | 26–28 px |
| Input e botões tipo pill | 999 px |

### 8.3 Bordas e sombras

```css
/* Borda normal */
border: 1px solid rgba(131, 211, 207, 0.18);

/* Borda ativa */
border: 1px solid rgba(131, 211, 207, 0.64);

/* Seleção dourada */
border: 2px solid rgba(231, 211, 176, 0.84);

/* Sombra de painel */
box-shadow:
  0 26px 60px rgba(0,0,0,.40),
  inset 0 1px rgba(255,255,255,.04);

/* Glow do dock */
box-shadow:
  0 0 22px rgba(33,186,178,.35),
  0 22px 44px rgba(0,0,0,.40),
  inset 0 1px rgba(255,255,255,.08);
```

## 9. Nós, arestas e partículas

### 9.1 Hierarquia dos nós

| Tipo | Cor | Diâmetro sugerido | Rótulo |
|---|---|---:|---|
| Nó constitucional ou raiz | Dourado | 70–95 px | 17–19 px, peso 600 |
| Categoria temática | Rosa | 38–58 px | 13–17 px |
| Legislação | Roxo | 28–48 px | 11–15 px |
| Serviço ou satélite | Verde | 10–18 px | número de 8–10 px |
| Nó selecionado | Cor original + halo branco/ciano | +12% de escala | rótulo completo |

Cada nó maior deve conter: anel externo pulsante, anel interno, núcleo preenchido e glow. O rótulo precisa usar `paint-order: stroke` para permanecer legível sobre arestas.

### 9.2 Arestas

- principal dourada: 1,8–2,2 px, contínua e luminosa;
- principal ciano: 1,2–1,6 px, contínua;
- secundária: 0,8–1 px, baixa opacidade e pontilhada;
- relação crítica: rosa com opacidade entre 0,6 e 0,75;
- terminações arredondadas;
- espessura invariável durante zoom com `vector-effect: non-scaling-stroke`.

### 9.3 Partículas

Use poucas partículas, somente em arestas relevantes. Em SVG, `animateMotion` é suficiente para protótipos. Em produção, anime transformações por `requestAnimationFrame` ou pelo motor do grafo.

```html
<circle class="moving-particle" r="4">
  <animateMotion dur="2.9s" repeatCount="indefinite">
    <mpath href="#edge-healthcare" />
  </animateMotion>
</circle>
```

## 10. Animações e transições

| Animação | Duração | Curva | Resultado |
|---|---:|---|---|
| Entrada de card | 420–520 ms | `cubic-bezier(.16,1,.3,1)` | Fade + deslocamento horizontal de 18 px |
| Stagger de cards | 80 ms por item | — | Formação progressiva da pilha |
| Desenho do leque | 900–1150 ms | `cubic-bezier(.2,.8,.2,1)` | `stroke-dashoffset` de total para zero |
| Entrada do painel lateral | 560–650 ms | spring suave | `translateX(42px)` para zero |
| Entrada do painel de IA | 520–620 ms | spring suave | Fade, subida de 30 px e escala 0,96 → 1 |
| Zoom entre foco e rede | 950–1200 ms | `cubic-bezier(.16,1,.3,1)` | Mudança de escala e posição do palco |
| Pulso do nó | 2,2–2,8 s | `ease-in-out` | Escala 0,96 ↔ 1,05 e brilho |
| Rotação do halo | 10–22 s | `linear` | Movimento quase imperceptível |
| Fluxo em aresta | 2,7–3,4 s | `linear` | Partícula percorrendo a conexão |
| Animação pontilhada | 7 s | `linear` | Alteração contínua de `stroke-dashoffset` |
| Hover de card ou botão | 160–180 ms | `ease-out` | Leve elevação e aumento de brilho |

A sequência completa deve respeitar `prefers-reduced-motion`. Nesse modo, preserve os estados, mas reduza as transições a 1 ms e remova ciclos infinitos.

## 11. Interações

### 11.1 Seleção de nó

1. Atualizar o nó selecionado no estado da aplicação.
2. Elevar a opacidade das arestas diretamente conectadas.
3. Reduzir nós não relacionados para 25–45% de opacidade.
4. Mover a câmera para enquadrar nó, métricas e painel.
5. Carregar o painel de detalhes após a transição espacial.

### 11.2 Hover

- ampliar o nó em aproximadamente 8–12%;
- exibir rótulo completo quando estiver truncado;
- aumentar o glow da aresta relacionada;
- nunca alterar a posição do grafo durante hover.

### 11.3 Dock de consulta

- `Enter` envia a consulta;
- `Shift + Enter` cria nova linha, caso o campo se torne `textarea`;
- o botão `RI Analysis` alterna para o estado de análise;
- o seletor de agente abre menu ancorado acima do dock;
- resultados devem aparecer no painel flutuante sem recarregar o grafo.

## 12. Responsividade

### Desktop, a partir de 1050 px

- composição original completa;
- painel lateral fixo à direita;
- linha do tempo e legenda visíveis;
- dock no canto direito ou central, conforme o estado.

### Tablet, 820–1049 px

- reduzir largura do painel;
- ocultar textos secundários do status;
- deslocar o grafo para manter o nó principal visível;
- manter dock com largura mínima de 390 px.

### Mobile, até 819 px

- remover linha do tempo persistente;
- transformar o painel de detalhes em bottom sheet;
- ocultar o leque de relações ou substituir por lista expansível;
- dock com `left: 12px; right: 12px`;
- esconder a linha de KPIs no dock;
- manter toque mínimo de 44 × 44 px.

## 13. Arquitetura de componentes

Estrutura recomendada para React, Vue, Svelte ou um projeto gerado no Lovable:

```text
RegulatoryExplorer
├── AmbientBackground
├── GraphStage
│   ├── TimelineRail
│   ├── GraphEdges
│   ├── GraphNodes
│   ├── MovingParticles
│   └── LegendPanel
├── FocusExplorer
│   ├── EntityOrb
│   ├── MetricStack
│   ├── RelationFan
│   └── DetailDrawer
├── AnalysisOverlay
│   ├── InsightCard
│   └── InsightCard
└── CommandDock
    ├── DockMetrics
    ├── PromptInput
    ├── AgentSelector
    └── PrimaryAction
```

### 13.1 Modelo de dados

```ts
export type NodeKind =
  | "constitution"
  | "entity"
  | "legislation"
  | "service"
  | "regulation";

export interface GraphNode {
  id: string;
  label: string;
  shortLabel?: string;
  kind: NodeKind;
  value?: number;
  percentage?: number;
  x: number;
  y: number;
  size: number;
  status?: "active" | "warning" | "inactive";
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  strength: number;
  tone: "gold" | "teal" | "pink" | "neutral";
  animated?: boolean;
}
```

## 14. Tecnologia recomendada

| Escala do grafo | Renderer | Observação |
|---:|---|---|
| Até cerca de 250 nós | SVG + D3 ou SVG próprio | Melhor qualidade tipográfica e acessibilidade |
| 250–2.000 nós | Canvas 2D ou PixiJS | Melhor desempenho com interações densas |
| Acima de 2.000 nós | WebGL, Sigma.js ou Three.js | Necessário para zoom e partículas em larga escala |

Para o restante da interface, HTML e CSS são suficientes. Framer Motion, GSAP ou Web Animations API podem coordenar as transições entre estados. Evite animar `box-shadow` em dezenas de elementos simultaneamente; use pseudo-elementos com `opacity` e `transform`.

## 15. Uso em Markdown, HTML e sistemas de geração

### 15.1 Markdown comum

O Markdown puro serve como documentação, mas a maioria dos renderizadores — especialmente GitHub — remove `<style>` e `<script>`. Nesse ambiente, mantenha esta especificação e disponibilize o arquivo HTML separadamente.

### 15.2 MDX, Docusaurus, VitePress ou Astro

- importe o CSS como arquivo do projeto;
- converta as seções do HTML em componentes;
- mantenha o SVG em componente próprio;
- armazene nós e arestas em JSON ou TypeScript;
- controle os estados `focus`, `network` e `analysis` por propriedades.

### 15.3 Lovable ou JLovable

Use esta orientação como prompt de implementação:

```text
Crie uma SPA React + TypeScript, responsiva, com uma interface de grafo regulatório
em estilo cinematográfico escuro. Use o arquivo de especificação visual fornecido
como fonte de verdade. Implemente três estados: foco em uma norma, rede global e
análise assistida. Use SVG para até 250 nós, componentes React separados, variáveis
CSS para todos os tokens e transições com Framer Motion. Não use cards brancos,
barra de navegação tradicional ou gradientes genéricos. Preserve o fundo preto com
iluminação radial verde-petróleo, painéis glassmorphism, nó central dourado, nós rosa,
legislação roxa, serviços verdes, arestas ciano/douradas e dock de consulta inferior.
Inclua suporte a prefers-reduced-motion, navegação por teclado e layout mobile em
bottom sheet. Remova do código final os controles de demonstração.
```

## 16. Acessibilidade

- use `aria-label` nos nós interativos ou uma lista equivalente fora do SVG;
- forneça navegação por teclado entre nós relacionados;
- destaque foco com contorno ciano de pelo menos 2 px;
- não dependa apenas da cor: associe ícone, tamanho ou padrão de linha ao tipo;
- textos pequenos em cinza devem ser clareados em produção para alcançar contraste adequado;
- mantenha `prefers-reduced-motion`;
- não use animações de brilho em frequência alta.

## 17. Desempenho

- congele o layout após o cálculo inicial; não mantenha a simulação de força ativa sem necessidade;
- renderize rótulos apenas para nós relevantes no nível de zoom atual;
- limite partículas simultâneas a 8–16;
- reduza filtros SVG em dispositivos móveis;
- use `vector-effect: non-scaling-stroke` nas arestas;
- use `ResizeObserver` para recalcular o enquadramento, não em cada frame;
- carregue o painel de detalhes sob demanda.

## 18. Critérios de aceite visual

- fundo quase preto com iluminação radial verde-petróleo central;
- nó raiz dourado maior que todos os demais;
- no mínimo quatro famílias cromáticas semanticamente consistentes;
- painéis transparentes, com blur e borda fina;
- card selecionado com borda dourada e reflexão localizada;
- dock inferior com input claro e ação ciano;
- transições entre foco, rede e análise sem cortes bruscos;
- rótulos legíveis sobre conexões;
- layout funcional em 1024 × 694, desktop amplo, tablet e mobile;
- modo de movimento reduzido implementado.

## 19. Como usar os arquivos fornecidos

1. Abra `demo_modelo_layout.html` diretamente no navegador para visualizar o protótipo.
2. Use os botões discretos no topo ou as teclas `1`, `2` e `3` para alternar entre foco, rede e análise.
3. Remova `.demo-switcher` antes de integrar em produção.
4. Importe `modelo_layout.css` quando preferir separar estilos do HTML.
5. Substitua os nós e relações estáticos pelo seu modelo de dados.
6. Mantenha esta especificação como documentação de design e referência de QA.

## 20. Código HTML/CSS comentado e executável

O código abaixo é o mesmo conteúdo do arquivo `demo_modelo_layout.html`. Ele é autossuficiente, não exige imagens externas e pode ser salvo como `index.html`.


```html
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Demo — Interface de grafo regulatório</title>
  <style>
    /* ================================================================
       1. DESIGN TOKENS
       Valores normalizados a partir do vídeo de referência 1024 × 694.
       ================================================================ */
    :root {
      color-scheme: dark;

      /* Superfícies */
      --bg-black: #020202;
      --bg-deep: #0e1011;
      --bg-soft: #151919;
      --panel-0: #0c1314;
      --panel-1: #1c2021;
      --panel-2: #233027;
      --panel-teal: #203433;
      --panel-teal-2: #293f3e;
      --line-subtle: rgba(131, 211, 207, 0.18);
      --line-strong: rgba(131, 211, 207, 0.42);

      /* Texto */
      --text-primary: #f6f6fb;
      --text-secondary: #c2c5c7;
      --text-muted: #969999;
      --text-dim: #777978;

      /* Acentos amostrados */
      --cyan-300: #83d3cf;
      --cyan-400: #38bfc0;
      --cyan-500: #21bab2;
      --cyan-700: #1e868a;
      --green-400: #88c9a4;
      --gold-200: #e7d3b0;
      --gold-300: #cdb697;
      --gold-500: #8f7e65;
      --purple-200: #c8adf3;
      --purple-400: #8d73b9;
      --purple-600: #645482;
      --pink-200: #f0adca;
      --pink-400: #ce88a5;
      --pink-600: #855266;
      --red-500: #8f3541;

      /* Escala espacial de 4 px */
      --s-1: 4px;
      --s-2: 8px;
      --s-3: 12px;
      --s-4: 16px;
      --s-5: 20px;
      --s-6: 24px;
      --s-8: 32px;
      --s-10: 40px;

      /* Raios */
      --r-sm: 8px;
      --r-md: 12px;
      --r-lg: 18px;
      --r-xl: 24px;
      --r-pill: 999px;

      /* Movimento */
      --ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);
      --ease-spring: cubic-bezier(0.16, 1, 0.3, 1);
      --dur-fast: 180ms;
      --dur-ui: 420ms;
      --dur-scene: 950ms;
    }

    /* ================================================================
       2. RESET E PALCO PRINCIPAL
       ================================================================ */
    *, *::before, *::after { box-sizing: border-box; }

    html, body { height: 100%; }

    body {
      margin: 0;
      overflow: hidden;
      background: var(--bg-black);
      color: var(--text-primary);
      font-family: Inter, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 14px;
      -webkit-font-smoothing: antialiased;
      text-rendering: geometricPrecision;
    }

    button, input { font: inherit; }

    .app-shell {
      position: relative;
      width: 100vw;
      height: 100svh;
      min-height: 640px;
      overflow: hidden;
      isolation: isolate;
      background:
        radial-gradient(ellipse 76% 88% at 50% 38%, rgba(50, 95, 94, 0.56) 0%, rgba(32, 52, 51, 0.36) 31%, rgba(14, 16, 17, 0.84) 64%, rgba(2, 2, 2, 0.98) 90%),
        linear-gradient(180deg, #071012 0%, #020202 100%);
    }

    /* Vinheta e granulação sutil. */
    .app-shell::before {
      content: "";
      position: absolute;
      inset: 0;
      z-index: 20;
      pointer-events: none;
      background:
        radial-gradient(ellipse at center, transparent 44%, rgba(0, 0, 0, 0.58) 100%),
        repeating-linear-gradient(0deg, rgba(255,255,255,0.012) 0 1px, transparent 1px 3px);
      mix-blend-mode: multiply;
    }

    .app-shell::after {
      content: "";
      position: absolute;
      inset: -20%;
      z-index: -1;
      pointer-events: none;
      background: radial-gradient(circle at 50% 40%, rgba(56, 191, 192, 0.12), transparent 44%);
      filter: blur(30px);
      animation: ambient-breathe 5.2s ease-in-out infinite;
    }

    /* ================================================================
       3. CAMADA DO GRAFO GLOBAL
       ================================================================ */
    .global-network {
      position: absolute;
      inset: 0;
      z-index: 1;
      opacity: 0;
      transform: scale(0.66);
      transform-origin: 50% 44%;
      transition: opacity var(--dur-scene) var(--ease-out), transform 1.1s var(--ease-spring), filter var(--dur-scene) ease;
    }

    body[data-mode="network"] .global-network,
    body[data-mode="analysis"] .global-network {
      opacity: 1;
      transform: scale(1);
    }

    body[data-mode="analysis"] .global-network {
      transform: translate(-10vw, 2vh) scale(1.18);
      filter: brightness(0.88) saturate(0.92);
    }

    .network-svg {
      width: 100%;
      height: 100%;
      display: block;
      overflow: visible;
    }

    .edge {
      fill: none;
      stroke: rgba(166, 176, 179, 0.54);
      stroke-width: 1;
      stroke-linecap: round;
      vector-effect: non-scaling-stroke;
      stroke-dasharray: 3 7;
      animation: edge-flow 7s linear infinite;
    }

    .edge--teal {
      stroke: rgba(131, 211, 207, 0.76);
      stroke-width: 1.35;
      stroke-dasharray: 0;
      filter: url(#glow-teal);
    }

    .edge--gold {
      stroke: rgba(231, 211, 176, 0.88);
      stroke-width: 2.1;
      stroke-dasharray: 0;
      filter: url(#glow-gold);
    }

    .edge--pink { stroke: rgba(206, 136, 165, 0.72); stroke-dasharray: 0; }

    .node {
      cursor: pointer;
      transform-box: fill-box;
      transform-origin: center;
      transition: transform var(--dur-fast) var(--ease-out), opacity var(--dur-fast) ease;
    }

    .node:hover { transform: scale(1.12); }

    .node .ring-outer {
      fill: rgba(2, 2, 2, 0.3);
      stroke: var(--node-color, var(--purple-400));
      stroke-width: 2;
      opacity: 0.62;
      vector-effect: non-scaling-stroke;
      animation: node-ring-pulse 2.8s ease-in-out infinite;
    }

    .node .ring-inner {
      fill: color-mix(in srgb, var(--node-color, var(--purple-400)) 22%, #111 78%);
      stroke: color-mix(in srgb, var(--node-color, var(--purple-400)) 72%, white 28%);
      stroke-width: 1;
      vector-effect: non-scaling-stroke;
      filter: url(#node-glow);
    }

    .node .core {
      fill: var(--node-color, var(--purple-400));
      filter: url(#node-glow);
    }

    .node .node-label {
      fill: var(--text-primary);
      font-size: 17px;
      font-weight: 500;
      paint-order: stroke;
      stroke: rgba(2, 2, 2, 0.9);
      stroke-width: 4px;
      stroke-linejoin: round;
    }

    .node .node-badge {
      fill: rgba(2, 2, 2, 0.8);
      stroke: rgba(255,255,255,0.08);
      stroke-width: 1;
    }

    .node .node-badge-text {
      fill: var(--text-secondary);
      font-size: 10px;
      font-weight: 600;
    }

    .node--center .ring-outer { animation-duration: 2.2s; }
    .node--center .node-label { font-size: 19px; font-weight: 600; }

    .satellite-line {
      stroke: rgba(194, 197, 199, 0.5);
      stroke-width: 0.8;
      stroke-dasharray: 2 4;
      vector-effect: non-scaling-stroke;
    }

    .satellite-dot {
      fill: var(--green-400);
      stroke: rgba(246,246,251,0.78);
      stroke-width: 0.8;
      filter: url(#node-glow);
      vector-effect: non-scaling-stroke;
    }

    .satellite-value {
      fill: var(--text-primary);
      font-size: 9px;
      paint-order: stroke;
      stroke: #020202;
      stroke-width: 3px;
    }

    .moving-particle {
      fill: var(--cyan-300);
      filter: url(#particle-glow);
    }

    /* ================================================================
       4. LINHA DO TEMPO E LEGENDA
       ================================================================ */
    .timeline {
      position: absolute;
      z-index: 4;
      inset: 0 auto 0 0;
      width: 78px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 28px;
      padding-left: 24px;
      border-right: 1px solid rgba(194,197,199,0.12);
      transition: opacity var(--dur-ui) ease, transform var(--dur-ui) var(--ease-out);
    }

    .timeline::before {
      content: "";
      position: absolute;
      inset: 0 auto 0 0;
      width: 16px;
      opacity: 0.56;
      background: repeating-radial-gradient(circle at 100% 4px, rgba(194,197,199,0.55) 0 1px, transparent 1.5px 5px);
    }

    .timeline span {
      color: var(--text-dim);
      font-size: 11px;
      line-height: 1;
    }

    .timeline .is-active {
      position: relative;
      color: var(--text-primary);
      font-size: 17px;
      width: max-content;
      padding: 6px 12px;
      margin-left: -10px;
      border: 1px solid rgba(231,211,176,0.56);
      border-radius: var(--r-pill);
      background: rgba(28,32,33,0.82);
      box-shadow: 0 0 24px rgba(231,211,176,0.12);
    }

    .timeline .is-active::before {
      content: "";
      position: absolute;
      top: 50%;
      right: 100%;
      width: 32px;
      height: 1px;
      background: rgba(231,211,176,0.65);
    }

    .legend-card {
      position: absolute;
      z-index: 5;
      left: 42px;
      bottom: 28px;
      width: 118px;
      padding: 14px 14px 12px;
      border: 1px solid var(--line-subtle);
      border-radius: var(--r-md);
      background: linear-gradient(145deg, rgba(28, 48, 48, 0.8), rgba(7, 12, 14, 0.84));
      box-shadow: 0 14px 38px rgba(0,0,0,0.32), inset 0 1px rgba(255,255,255,0.035);
      backdrop-filter: blur(16px) saturate(116%);
      transition: opacity var(--dur-ui) ease, transform var(--dur-ui) var(--ease-out);
    }

    .legend-card h2 {
      margin: 0 0 10px;
      color: var(--text-secondary);
      font-size: 9px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .legend-row {
      display: flex;
      align-items: center;
      gap: 7px;
      margin: 7px 0;
      color: var(--text-secondary);
      font-size: 9px;
      white-space: nowrap;
    }

    .legend-dot {
      width: 9px;
      height: 9px;
      flex: 0 0 auto;
      border-radius: 50%;
      background: var(--dot);
      box-shadow: 0 0 8px color-mix(in srgb, var(--dot) 70%, transparent);
    }

    .legend-meta {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin-top: 10px;
      padding-top: 9px;
      border-top: 1px solid rgba(255,255,255,0.07);
      color: var(--text-muted);
      font-size: 8px;
    }

    body[data-mode="focus"] .timeline,
    body[data-mode="focus"] .legend-card,
    body[data-mode="analysis"] .timeline,
    body[data-mode="analysis"] .legend-card {
      opacity: 0;
      transform: translateX(-20px);
      pointer-events: none;
    }

    /* ================================================================
       5. VISÃO DE FOCO: ORBE, CARDS E LEQUE DE RELAÇÕES
       ================================================================ */
    .focus-view {
      position: absolute;
      inset: 0;
      z-index: 3;
      opacity: 0;
      transform: scale(1.08);
      transform-origin: 34% 48%;
      pointer-events: none;
      transition: opacity var(--dur-scene) ease, transform 1.1s var(--ease-spring);
    }

    body[data-mode="focus"] .focus-view {
      opacity: 1;
      transform: scale(1);
      pointer-events: auto;
    }

    .focus-entity {
      position: absolute;
      left: 4.5%;
      top: 31%;
      width: 19%;
      min-width: 190px;
      aspect-ratio: 1;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(36,58,58,0.38), rgba(2,2,2,0.06) 63%, transparent 72%);
      border: 1px solid rgba(131,211,207,0.11);
    }

    .focus-copy {
      position: absolute;
      top: 19%;
      left: 7%;
      width: 14rem;
      text-align: center;
    }

    .focus-copy h1 {
      margin: 0;
      font-size: clamp(14px, 1.25vw, 18px);
      line-height: 1.2;
      font-weight: 600;
    }

    .focus-copy p {
      margin: 8px 0 0;
      color: var(--text-muted);
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.07em;
    }

    .orb {
      position: relative;
      width: 92px;
      aspect-ratio: 1;
      border-radius: 50%;
      display: grid;
      place-items: center;
      filter: drop-shadow(0 0 18px rgba(141,115,185,0.42));
    }

    .orb::before,
    .orb::after {
      content: "";
      position: absolute;
      inset: -24px;
      border-radius: 50%;
      border: 1px solid rgba(200,173,243,0.34);
      box-shadow: inset 0 0 24px rgba(100,84,130,0.32), 0 0 22px rgba(131,211,207,0.12);
      animation: orb-spin 16s linear infinite;
    }

    .orb::after {
      inset: -14px;
      border-style: dashed;
      border-color: rgba(131,211,207,0.48);
      animation-duration: 10s;
      animation-direction: reverse;
    }

    .orb-core {
      position: relative;
      width: 64px;
      aspect-ratio: 1;
      border-radius: 50%;
      background:
        radial-gradient(circle at 36% 26%, #efe3ff 0 5%, var(--purple-200) 15%, var(--purple-400) 54%, #44325e 100%);
      border: 1px solid rgba(246,246,251,0.72);
      box-shadow: inset -10px -12px 22px rgba(32,15,58,0.55), 0 0 22px rgba(200,173,243,0.66);
      animation: orb-pulse 2.8s ease-in-out infinite;
    }

    .orb-spikes {
      position: absolute;
      inset: -34px;
      border-radius: 50%;
      background: repeating-conic-gradient(from 8deg, rgba(200,173,243,0.6) 0 1deg, transparent 1deg 7deg);
      -webkit-mask: radial-gradient(circle, transparent 0 46%, #000 48% 54%, transparent 57%);
      mask: radial-gradient(circle, transparent 0 46%, #000 48% 54%, transparent 57%);
      opacity: 0.54;
      animation: orb-spin 22s linear infinite reverse;
    }

    .entity-tags {
      position: absolute;
      left: 50%;
      bottom: 13%;
      translate: -50% 0;
      display: grid;
      justify-items: center;
      gap: 8px;
      color: var(--text-muted);
      font-size: 8px;
    }

    .entity-tags .tag {
      padding: 4px 7px;
      border-radius: 4px;
      background: rgba(21,25,25,0.9);
      border: 1px solid rgba(255,255,255,0.07);
      color: var(--text-secondary);
      letter-spacing: 0.06em;
    }

    .sentiment-mini {
      width: 44px;
      height: 7px;
      border-radius: 3px;
      background: linear-gradient(90deg, rgba(194,197,199,0.22) 0 35%, var(--red-500) 35% 78%, rgba(194,197,199,0.16) 78%);
      box-shadow: 0 0 8px rgba(143,53,65,0.34);
    }

    .metric-stack {
      position: absolute;
      z-index: 4;
      left: 25.2%;
      top: 27.5%;
      width: clamp(142px, 15.7vw, 180px);
      display: grid;
      gap: clamp(10px, 1.5vh, 17px);
    }

    .metric-card {
      position: relative;
      min-height: 50px;
      padding: 9px 13px 9px 38px;
      overflow: hidden;
      border: 1px solid rgba(131,211,207,0.22);
      border-radius: var(--r-sm);
      background: linear-gradient(115deg, rgba(11,19,20,0.92), rgba(32,52,51,0.72));
      box-shadow: 0 10px 24px rgba(0,0,0,0.24), inset 0 1px rgba(255,255,255,0.035);
      backdrop-filter: blur(14px);
      transform: translateX(18px);
      opacity: 0;
      animation: card-enter 520ms var(--ease-spring) forwards;
    }

    .metric-card:nth-child(2) { animation-delay: 80ms; }
    .metric-card:nth-child(3) { animation-delay: 160ms; }
    .metric-card:nth-child(4) { animation-delay: 240ms; }
    .metric-card:nth-child(5) { animation-delay: 320ms; }

    .metric-card::before {
      content: "";
      position: absolute;
      inset: 0;
      background: radial-gradient(circle at 88% 24%, rgba(56,191,192,0.5), transparent 38%);
      opacity: 0;
      transition: opacity var(--dur-fast) ease;
    }

    .metric-card:hover::before { opacity: 1; }

    .metric-card.is-selected {
      border: 2px solid rgba(231,211,176,0.84);
      background:
        radial-gradient(circle at 88% 26%, rgba(248,237,157,0.55), transparent 38%),
        linear-gradient(115deg, rgba(18,24,23,0.96), rgba(75,68,52,0.76));
      box-shadow: 0 0 22px rgba(231,211,176,0.18), inset 0 1px rgba(255,255,255,0.08);
    }

    .metric-icon {
      position: absolute;
      left: 13px;
      top: 14px;
      width: 14px;
      height: 14px;
      color: var(--cyan-300);
    }

    .metric-card.is-selected .metric-icon { color: var(--gold-200); }

    .metric-card strong {
      position: relative;
      z-index: 1;
      display: block;
      font-size: 18px;
      line-height: 1;
      font-weight: 500;
    }

    .metric-card span {
      position: relative;
      z-index: 1;
      display: block;
      margin-top: 5px;
      color: var(--text-muted);
      font-size: 9px;
      white-space: nowrap;
    }

    .relation-fan {
      position: absolute;
      z-index: 2;
      left: 36.5%;
      top: 7%;
      width: 31.5%;
      height: 82%;
      overflow: visible;
    }

    .fan-path {
      fill: none;
      stroke: rgba(194,197,199,0.64);
      stroke-width: 1.2;
      stroke-linecap: round;
      vector-effect: non-scaling-stroke;
      stroke-dasharray: 660;
      stroke-dashoffset: 660;
      animation: draw-fan 1.15s var(--ease-out) forwards;
    }

    .fan-path:nth-of-type(3n) { stroke: rgba(131,211,207,0.82); }
    .fan-path:nth-of-type(4n) { stroke: rgba(231,211,176,0.82); }

    .fan-node {
      fill: var(--gold-300);
      filter: url(#fan-glow);
      opacity: 0;
      animation: fan-dot-in 280ms ease forwards;
    }

    .fan-label {
      fill: var(--text-secondary);
      font-size: 11px;
      paint-order: stroke;
      stroke: rgba(2,2,2,0.86);
      stroke-width: 4px;
      opacity: 0;
      animation: fan-dot-in 360ms ease forwards;
    }

    /* ================================================================
       6. PAINEL DE DETALHES
       ================================================================ */
    .detail-panel {
      position: absolute;
      z-index: 8;
      top: 4.6%;
      right: 1.5%;
      width: min(32%, 390px);
      height: min(79.5%, 620px);
      min-height: 520px;
      padding: 20px;
      overflow: hidden;
      border: 1px solid rgba(131,211,207,0.12);
      border-radius: 24px;
      background:
        linear-gradient(145deg, rgba(41,63,62,0.86), rgba(12,19,20,0.92) 74%),
        radial-gradient(circle at 86% 12%, rgba(56,191,192,0.2), transparent 42%);
      box-shadow: 0 26px 60px rgba(0,0,0,0.4), inset 0 1px rgba(255,255,255,0.04);
      backdrop-filter: blur(22px) saturate(118%);
      opacity: 0;
      transform: translateX(42px);
      pointer-events: none;
      transition: opacity var(--dur-ui) ease 240ms, transform 620ms var(--ease-spring) 180ms;
    }

    body[data-mode="focus"] .detail-panel {
      opacity: 1;
      transform: translateX(0);
      pointer-events: auto;
    }

    .eyebrow {
      display: flex;
      align-items: center;
      gap: 9px;
      margin-bottom: 19px;
      color: var(--text-secondary);
      font-size: 12px;
    }

    .eyebrow-symbol {
      color: var(--gold-300);
      font-size: 18px;
      line-height: 1;
    }

    .detail-title {
      margin: 0 0 18px;
      font-size: clamp(17px, 1.55vw, 22px);
      line-height: 1.28;
      font-weight: 500;
      letter-spacing: -0.018em;
    }

    .status-card {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 8px 12px;
      align-items: center;
      padding: 12px;
      border: 1px solid rgba(131,211,207,0.18);
      border-radius: var(--r-sm);
      background: rgba(11,19,20,0.42);
    }

    .status-badge {
      width: max-content;
      padding: 3px 7px;
      border: 1px solid rgba(131,211,207,0.7);
      border-radius: 4px;
      color: var(--cyan-300);
      font-size: 9px;
      line-height: 1;
    }

    .status-card p {
      grid-column: 1 / 2;
      margin: 0;
      color: var(--text-muted);
      font-size: 9px;
      line-height: 1.35;
    }

    .ghost-button {
      grid-row: 1 / 3;
      grid-column: 2;
      min-height: 38px;
      padding: 0 13px;
      border: 0;
      border-radius: 6px;
      color: var(--text-secondary);
      background: rgba(32,52,51,0.82);
      cursor: pointer;
      transition: background var(--dur-fast) ease, transform var(--dur-fast) ease;
    }

    .ghost-button:hover { background: rgba(56,95,94,0.92); transform: translateY(-1px); }

    .sentiment-card {
      margin-top: 14px;
      padding: 16px;
      border-radius: var(--r-md);
      background:
        radial-gradient(circle at 10% 55%, rgba(143,53,65,0.42), transparent 50%),
        linear-gradient(120deg, rgba(24,15,18,0.97), rgba(8,12,16,0.94));
      box-shadow: inset 0 1px rgba(255,255,255,0.03);
    }

    .sentiment-head {
      display: flex;
      justify-content: space-between;
      color: var(--gold-200);
      font-size: 11px;
    }

    .sentiment-level {
      padding: 2px 5px;
      border: 1px solid rgba(231,211,176,0.6);
      border-radius: 4px;
      color: var(--text-secondary);
      font-size: 8px;
    }

    .sentiment-body {
      display: grid;
      grid-template-columns: auto auto 1fr;
      align-items: end;
      gap: 8px;
      margin-top: 10px;
    }

    .sentiment-value {
      font-size: 34px;
      line-height: 1;
      font-weight: 400;
    }

    .sentiment-change {
      align-self: center;
      color: var(--pink-400);
      font-size: 10px;
    }

    .sparkbars {
      height: 30px;
      display: flex;
      align-items: end;
      justify-content: flex-end;
      gap: 2px;
    }

    .sparkbars i {
      width: 2px;
      height: calc(var(--h) * 1%);
      min-height: 3px;
      border-radius: 1px;
      background: linear-gradient(to top, rgba(231,211,176,0.34), var(--gold-200));
      opacity: 0.8;
    }

    .kpi-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-top: 12px;
    }

    .kpi-tile {
      min-height: 76px;
      padding: 13px;
      border-radius: 8px;
      background: rgba(18,28,29,0.58);
      box-shadow: inset 0 1px rgba(255,255,255,0.02);
    }

    .kpi-number {
      display: block;
      font-size: 19px;
      line-height: 1;
      font-weight: 400;
    }

    .kpi-label {
      display: block;
      margin-top: 8px;
      color: var(--text-muted);
      font-size: 9px;
      line-height: 1.25;
    }

    .detail-link {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 18px;
      padding-top: 14px;
      border-top: 1px solid rgba(255,255,255,0.045);
      color: var(--text-secondary);
      font-size: 11px;
    }

    .detail-link b { color: var(--cyan-300); }

    /* ================================================================
       7. PAINEL DE ANÁLISE POR IA
       ================================================================ */
    .analysis-panel {
      position: absolute;
      z-index: 10;
      left: 50%;
      bottom: 26%;
      width: min(56vw, 710px);
      min-width: 570px;
      padding: 18px 20px 20px;
      border: 7px solid rgba(2,7,8,0.78);
      border-radius: 28px;
      background: linear-gradient(145deg, rgba(24,36,37,0.92), rgba(8,12,14,0.94));
      box-shadow: 0 28px 58px rgba(0,0,0,0.46), inset 0 1px rgba(255,255,255,0.04);
      backdrop-filter: blur(20px) saturate(112%);
      opacity: 0;
      transform: translate(-50%, 30px) scale(0.96);
      pointer-events: none;
      transition: opacity var(--dur-ui) ease, transform 620ms var(--ease-spring);
    }

    body[data-mode="analysis"] .analysis-panel {
      opacity: 1;
      transform: translate(-50%, 0) scale(1);
      pointer-events: auto;
    }

    .analysis-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
    }

    .analysis-header h2 {
      margin: 0;
      color: var(--cyan-300);
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .window-actions { display: flex; gap: 7px; }

    .window-actions span {
      display: grid;
      place-items: center;
      min-width: 24px;
      height: 20px;
      padding: 0 6px;
      border-radius: var(--r-pill);
      color: var(--text-secondary);
      background: rgba(194,197,199,0.24);
      font-size: 10px;
    }

    .insight-list { display: grid; gap: 10px; }

    .insight-card {
      position: relative;
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 7px 18px;
      min-height: 76px;
      padding: 14px 16px;
      overflow: hidden;
      border-radius: 12px;
      background: linear-gradient(105deg, rgba(36,43,44,0.88), rgba(26,30,31,0.88));
      box-shadow: inset 0 1px rgba(255,255,255,0.03);
    }

    .insight-card::before {
      content: "";
      position: absolute;
      inset: 0;
      background: radial-gradient(ellipse at 50% 0%, rgba(206,136,165,0.42), transparent 55%);
      opacity: 0.72;
      pointer-events: none;
    }

    .insight-card:nth-child(2)::before {
      background: radial-gradient(ellipse at 40% 0%, rgba(131,211,207,0.18), transparent 55%);
    }

    .insight-title, .insight-ref, .insight-description { position: relative; z-index: 1; }

    .insight-title {
      font-size: 13px;
      font-weight: 500;
    }

    .insight-title::before {
      content: "[";
      margin-right: 8px;
      color: var(--pink-400);
    }

    .insight-card:nth-child(2) .insight-title::before { color: var(--cyan-300); }

    .insight-ref {
      color: var(--text-secondary);
      font-size: 11px;
      white-space: nowrap;
    }

    .insight-ref::after {
      content: " ↗";
      color: var(--cyan-300);
    }

    .insight-description {
      grid-column: 1 / -1;
      color: var(--text-muted);
      font-size: 10px;
      line-height: 1.35;
    }

    /* ================================================================
       8. DOCK DE COMANDO
       ================================================================ */
    .command-dock {
      position: absolute;
      z-index: 11;
      right: 2.2%;
      bottom: 2.6%;
      width: min(40vw, 570px);
      min-width: 460px;
      padding: 10px;
      overflow: hidden;
      border: 1px solid rgba(131,211,207,0.64);
      border-radius: 26px;
      background:
        linear-gradient(145deg, rgba(41,63,62,0.78), rgba(10,17,18,0.92)),
        radial-gradient(circle at 30% 20%, rgba(56,191,192,0.24), transparent 60%);
      box-shadow: 0 0 22px rgba(33,186,178,0.35), 0 22px 44px rgba(0,0,0,0.4), inset 0 1px rgba(255,255,255,0.08);
      backdrop-filter: blur(22px) saturate(120%);
      transition: left var(--dur-ui) var(--ease-out), right var(--dur-ui) var(--ease-out), bottom var(--dur-ui) var(--ease-out), width var(--dur-ui) var(--ease-out), transform var(--dur-ui) var(--ease-out), opacity var(--dur-ui) ease;
    }

    body[data-mode="focus"] .command-dock {
      width: min(31vw, 390px);
      min-width: 330px;
      right: 1.6%;
      bottom: 2.5%;
      opacity: 0.98;
    }

    body[data-mode="analysis"] .command-dock {
      left: 50%;
      right: auto;
      bottom: 2.7%;
      width: min(56vw, 710px);
      min-width: 570px;
      transform: translateX(-50%);
    }

    .dock-metrics {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 0;
      margin: -2px 0 9px;
    }

    .dock-stat {
      padding: 7px 12px 5px;
      border-right: 1px solid rgba(255,255,255,0.08);
    }

    .dock-stat:last-child { border-right: 0; }

    .dock-stat span {
      display: block;
      color: var(--text-muted);
      font-size: 8px;
      white-space: nowrap;
    }

    .dock-stat strong {
      display: block;
      margin-top: 4px;
      font-size: 16px;
      font-weight: 400;
    }

    .dock-stat strong::first-letter { color: var(--cyan-300); }

    .prompt-row {
      display: grid;
      grid-template-columns: 1fr 42px;
      gap: 8px;
      align-items: center;
      height: 43px;
      padding: 4px 5px 4px 16px;
      border-radius: var(--r-pill);
      background: rgba(246,246,251,0.95);
      box-shadow: inset 0 0 0 1px rgba(255,255,255,0.9), 0 0 0 1px rgba(131,211,207,0.36);
    }

    .prompt-row input {
      width: 100%;
      min-width: 0;
      border: 0;
      outline: 0;
      color: #243031;
      background: transparent;
      font-size: 11px;
    }

    .send-button {
      width: 36px;
      height: 34px;
      border: 0;
      border-radius: 50%;
      color: var(--cyan-300);
      background: linear-gradient(145deg, #274647, #0d1719);
      cursor: pointer;
      box-shadow: 0 0 12px rgba(33,186,178,0.3);
      transition: transform var(--dur-fast) var(--ease-out), filter var(--dur-fast) ease;
    }

    .send-button:hover { transform: scale(1.08); filter: brightness(1.2); }

    .dock-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-top: 7px;
      padding: 0 3px 0 8px;
    }

    .agent-controls { display: flex; align-items: center; gap: 7px; }

    .agent-pill,
    .mini-pill,
    .ri-button {
      border: 0;
      border-radius: var(--r-pill);
      color: var(--text-secondary);
      background: rgba(11,19,20,0.72);
      cursor: pointer;
    }

    .agent-pill { padding: 7px 12px; }
    .mini-pill { min-width: 30px; height: 28px; }

    .ri-button {
      padding: 8px 14px;
      color: #102425;
      font-weight: 600;
      background: linear-gradient(135deg, var(--cyan-300), #a7e5c1);
      box-shadow: 0 0 16px rgba(56,191,192,0.32);
    }

    body[data-mode="focus"] .dock-metrics { display: none; }
    body[data-mode="focus"] .prompt-row { height: 39px; }

    /* ================================================================
       9. CONTROLES EXCLUSIVOS DA DEMONSTRAÇÃO
       Remova este bloco e o HTML correspondente em produção.
       ================================================================ */
    .demo-switcher {
      position: absolute;
      z-index: 50;
      top: 12px;
      left: 50%;
      display: flex;
      gap: 4px;
      padding: 4px;
      translate: -50% 0;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: var(--r-pill);
      background: rgba(2,2,2,0.58);
      backdrop-filter: blur(14px);
      opacity: 0.24;
      transition: opacity var(--dur-fast) ease;
    }

    .demo-switcher:hover,
    .demo-switcher:focus-within { opacity: 1; }

    .demo-switcher button {
      padding: 6px 10px;
      border: 0;
      border-radius: var(--r-pill);
      color: var(--text-muted);
      background: transparent;
      cursor: pointer;
      font-size: 10px;
    }

    .demo-switcher button[aria-pressed="true"] {
      color: #102425;
      background: var(--cyan-300);
    }

    /* ================================================================
       10. ANIMAÇÕES
       ================================================================ */
    @keyframes ambient-breathe {
      0%, 100% { opacity: 0.58; transform: scale(0.98); }
      50% { opacity: 1; transform: scale(1.04); }
    }

    @keyframes edge-flow { to { stroke-dashoffset: -40; } }

    @keyframes node-ring-pulse {
      0%, 100% { opacity: 0.42; transform: scale(0.96); }
      50% { opacity: 0.88; transform: scale(1.08); }
    }

    @keyframes orb-spin { to { transform: rotate(360deg); } }

    @keyframes orb-pulse {
      0%, 100% { transform: scale(0.96); filter: brightness(0.92); }
      50% { transform: scale(1.045); filter: brightness(1.16); }
    }

    @keyframes card-enter { to { opacity: 1; transform: translateX(0); } }
    @keyframes draw-fan { to { stroke-dashoffset: 0; } }
    @keyframes fan-dot-in { to { opacity: 1; } }

    /* ================================================================
       11. RESPONSIVIDADE
       ================================================================ */
    @media (max-width: 1050px) {
      .detail-panel { width: 32%; padding: 16px; }
      .detail-title { font-size: 17px; }
      .status-card p { display: none; }
      .kpi-tile { min-height: 66px; }
      .command-dock { min-width: 390px; }
      .metric-stack { left: 25%; }
    }

    @media (max-width: 820px) {
      .timeline { display: none; }
      .legend-card { left: 14px; bottom: 14px; }
      .global-network { width: 145%; left: -23%; }
      .focus-entity { left: 1%; min-width: 160px; }
      .focus-copy { left: 2%; }
      .metric-stack { left: 28%; width: 145px; }
      .relation-fan { left: 45%; width: 44%; }
      .detail-panel {
        top: auto;
        right: 12px;
        bottom: 108px;
        width: min(480px, calc(100vw - 24px));
        height: 60vh;
        min-height: 420px;
      }
      body[data-mode="focus"] .command-dock,
      .command-dock,
      body[data-mode="analysis"] .command-dock {
        left: 12px;
        right: 12px;
        bottom: 12px;
        width: auto;
        min-width: 0;
        transform: none;
      }
      .analysis-panel {
        left: 12px;
        right: 12px;
        bottom: 126px;
        width: auto;
        min-width: 0;
        transform: translateY(30px) scale(0.96);
      }
      body[data-mode="analysis"] .analysis-panel { transform: translateY(0) scale(1); }
    }

    @media (max-width: 560px) {
      body { font-size: 12px; }
      .focus-view { transform-origin: 20% 40%; }
      .focus-entity { top: 25%; width: 170px; }
      .focus-copy { top: 16%; width: 150px; }
      .metric-stack { left: 48%; top: 21%; width: 145px; }
      .metric-card { min-height: 46px; }
      .relation-fan { display: none; }
      .detail-panel { bottom: 104px; height: 56vh; }
      .detail-panel .kpi-grid { grid-template-columns: repeat(4, 1fr); }
      .kpi-tile { min-height: 58px; padding: 9px; }
      .kpi-label { display: none; }
      .dock-metrics { display: none; }
      .analysis-panel { padding: 14px; border-width: 4px; }
      .insight-card { grid-template-columns: 1fr; }
      .insight-ref { white-space: normal; }
      .demo-switcher { top: 6px; }
    }

    /* Acessibilidade: reduz o movimento sem remover estados visuais. */
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 1ms !important;
        animation-iteration-count: 1 !important;
        scroll-behavior: auto !important;
        transition-duration: 1ms !important;
      }
    }
  </style>
</head>
<body data-mode="focus">
  <main class="app-shell" aria-label="Painel visual de relações regulatórias">

    <!-- Controles apenas para demonstrar os três estados observados no vídeo. -->
    <nav class="demo-switcher" aria-label="Alternar estado da demonstração">
      <button type="button" data-mode-button="focus" aria-pressed="true">Foco</button>
      <button type="button" data-mode-button="network" aria-pressed="false">Rede</button>
      <button type="button" data-mode-button="analysis" aria-pressed="false">Análise</button>
    </nav>

    <!-- ==============================================================
         GRAFO GLOBAL EM SVG
         Em produção, os nós e ligações podem ser gerados por D3, Cytoscape
         ou por um renderer Canvas/WebGL, mantendo as classes abaixo.
         ============================================================== -->
    <section class="global-network" aria-label="Mapa global de relações">
      <svg class="network-svg" viewBox="0 0 1440 900" role="img" aria-labelledby="network-title network-desc">
        <title id="network-title">Rede temática regulatória</title>
        <desc id="network-desc">Grafo de temas ligados a uma constituição, com nós de saúde, educação, segurança, justiça e outros.</desc>

        <defs>
          <filter id="node-glow" x="-200%" y="-200%" width="400%" height="400%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
          <filter id="particle-glow" x="-300%" y="-300%" width="600%" height="600%">
            <feGaussianBlur stdDeviation="7" result="blur" />
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
          <filter id="glow-teal" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
          <filter id="glow-gold" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        <!-- Relações estruturais principais. -->
        <g aria-hidden="true">
          <path id="p-security" class="edge edge--gold" d="M720 390 C865 300 1010 230 1180 175" />
          <path id="p-health" class="edge edge--teal" d="M720 390 C820 405 905 410 980 410" />
          <path id="p-education" class="edge edge--teal" d="M720 390 C860 440 990 500 1120 540" />
          <path id="p-family" class="edge edge--gold" d="M720 390 C900 475 1060 585 1200 665" />
          <path id="p-justice" class="edge edge--gold" d="M720 390 C720 500 700 610 680 700" />
          <path id="p-culture" class="edge edge--pink" d="M720 390 C590 430 480 475 380 520" />
          <path id="p-energy" class="edge edge--gold" d="M720 390 C600 350 505 322 420 300" />
          <path id="p-government" class="edge edge--teal" d="M720 390 C600 300 500 220 400 150" />
          <path id="p-environment" class="edge edge--gold" d="M720 390 C735 290 748 200 760 120" />
          <path id="p-economy" class="edge edge--teal" d="M720 390 C835 275 955 185 1070 120" />

          <!-- Relações secundárias que aumentam a densidade visual. -->
          <path class="edge" d="M400 150 C510 165 650 135 760 120" />
          <path class="edge" d="M760 120 C870 105 970 108 1070 120" />
          <path class="edge" d="M1070 120 C1130 135 1160 150 1180 175" />
          <path class="edge" d="M1180 175 C1120 270 1055 340 980 410" />
          <path class="edge" d="M980 410 C1040 445 1085 490 1120 540" />
          <path class="edge" d="M1120 540 C1160 575 1190 620 1200 665" />
          <path class="edge" d="M1200 665 C1010 710 850 715 680 700" />
          <path class="edge" d="M680 700 C555 650 465 595 380 520" />
          <path class="edge" d="M380 520 C365 430 380 350 420 300" />
          <path class="edge" d="M420 300 C395 245 390 195 400 150" />
          <path class="edge edge--teal" d="M420 300 C600 500 780 585 980 410" />
          <path class="edge" d="M380 520 C650 590 870 590 1120 540" />
          <path class="edge" d="M400 150 C660 270 900 365 1180 175" />

          <!-- Partículas percorrem algumas ligações para sugerir fluxo. -->
          <circle class="moving-particle" r="5">
            <animateMotion dur="2.7s" repeatCount="indefinite" rotate="auto"><mpath href="#p-health" /></animateMotion>
          </circle>
          <circle class="moving-particle" r="4">
            <animateMotion dur="3.4s" begin="-1.3s" repeatCount="indefinite"><mpath href="#p-family" /></animateMotion>
          </circle>
          <circle class="moving-particle" r="4">
            <animateMotion dur="2.9s" begin="-0.8s" repeatCount="indefinite"><mpath href="#p-government" /></animateMotion>
          </circle>
        </g>

        <!-- Nó central. -->
        <g class="node node--center" style="--node-color:#cdb697" transform="translate(720 390)">
          <circle class="ring-outer" r="47" />
          <circle class="ring-outer" r="38" opacity=".35" />
          <circle class="ring-inner" r="29" />
          <circle class="core" r="17" />
          <text class="node-label" x="50" y="6">Constitution</text>
          <rect class="node-badge" x="50" y="14" rx="4" width="32" height="17" />
          <text class="node-badge-text" x="57" y="26">47%</text>
        </g>

        <!-- Nós temáticos maiores. -->
        <g class="node" style="--node-color:#ce88a5" transform="translate(1180 175)">
          <circle class="ring-outer" r="30"/><circle class="ring-inner" r="22"/><circle class="core" r="12"/>
          <text class="node-label" x="38" y="5">Security and safety</text>
          <rect class="node-badge" x="38" y="13" rx="4" width="30" height="16"/><text class="node-badge-text" x="45" y="25">23%</text>
        </g>
        <g class="node" style="--node-color:#ce88a5" transform="translate(980 410)">
          <circle class="ring-outer" r="27"/><circle class="ring-inner" r="20"/><circle class="core" r="11"/>
          <text class="node-label" x="35" y="5">Healthcare</text>
          <rect class="node-badge" x="35" y="13" rx="4" width="29" height="16"/><text class="node-badge-text" x="42" y="25">11%</text>
        </g>
        <g class="node" style="--node-color:#ce88a5" transform="translate(1120 540)">
          <circle class="ring-outer" r="26"/><circle class="ring-inner" r="19"/><circle class="core" r="10"/>
          <text class="node-label" x="34" y="5">Education</text>
          <rect class="node-badge" x="34" y="13" rx="4" width="29" height="16"/><text class="node-badge-text" x="41" y="25">25%</text>
        </g>
        <g class="node" style="--node-color:#ce88a5" transform="translate(1200 665)">
          <circle class="ring-outer" r="28"/><circle class="ring-inner" r="20"/><circle class="core" r="11"/>
          <text class="node-label" x="36" y="5">Family and community</text>
          <rect class="node-badge" x="36" y="13" rx="4" width="30" height="16"/><text class="node-badge-text" x="43" y="25">33%</text>
        </g>
        <g class="node" style="--node-color:#ce88a5" transform="translate(680 700)">
          <circle class="ring-outer" r="29"/><circle class="ring-inner" r="21"/><circle class="core" r="11"/>
          <text class="node-label" x="36" y="5">Justice and Judiciary</text>
          <rect class="node-badge" x="36" y="13" rx="4" width="30" height="16"/><text class="node-badge-text" x="43" y="25">13%</text>
        </g>
        <g class="node" style="--node-color:#ce88a5" transform="translate(380 520)">
          <circle class="ring-outer" r="27"/><circle class="ring-inner" r="20"/><circle class="core" r="11"/>
          <text class="node-label" x="34" y="5">Culture and media</text>
          <rect class="node-badge" x="34" y="13" rx="4" width="30" height="16"/><text class="node-badge-text" x="41" y="25">22%</text>
        </g>
        <g class="node" style="--node-color:#ce88a5" transform="translate(420 300)">
          <circle class="ring-outer" r="27"/><circle class="ring-inner" r="20"/><circle class="core" r="11"/>
          <text class="node-label" x="34" y="5">Energy, transport and infrastructure</text>
          <rect class="node-badge" x="34" y="13" rx="4" width="30" height="16"/><text class="node-badge-text" x="41" y="25">38%</text>
        </g>
        <g class="node" style="--node-color:#8d73b9" transform="translate(400 150)">
          <circle class="ring-outer" r="25"/><circle class="ring-inner" r="18"/><circle class="core" r="10"/>
          <text class="node-label" x="33" y="5">Government affairs</text>
          <rect class="node-badge" x="33" y="13" rx="4" width="29" height="16"/><text class="node-badge-text" x="40" y="25">31%</text>
        </g>
        <g class="node" style="--node-color:#ce88a5" transform="translate(760 120)">
          <circle class="ring-outer" r="28"/><circle class="ring-inner" r="20"/><circle class="core" r="11"/>
          <text class="node-label" x="36" y="5">Environment and natural resources</text>
          <rect class="node-badge" x="36" y="13" rx="4" width="30" height="16"/><text class="node-badge-text" x="43" y="25">17%</text>
        </g>
        <g class="node" style="--node-color:#8d73b9" transform="translate(1070 120)">
          <circle class="ring-outer" r="25"/><circle class="ring-inner" r="18"/><circle class="core" r="10"/>
          <text class="node-label" x="33" y="5">Economy and Business</text>
          <rect class="node-badge" x="33" y="13" rx="4" width="29" height="16"/><text class="node-badge-text" x="40" y="25">15%</text>
        </g>

        <!-- Satélites simplificados. -->
        <g aria-hidden="true">
          <line class="satellite-line" x1="980" y1="410" x2="1045" y2="365"/><circle class="satellite-dot" cx="1045" cy="365" r="7"/><text class="satellite-value" x="1039" y="351">8</text>
          <line class="satellite-line" x1="980" y1="410" x2="1038" y2="445"/><circle class="satellite-dot" cx="1038" cy="445" r="6"/><text class="satellite-value" x="1034" y="432">11</text>
          <line class="satellite-line" x1="1120" y1="540" x2="1180" y2="510"/><circle class="satellite-dot" cx="1180" cy="510" r="6"/><text class="satellite-value" x="1177" y="496">12</text>
          <line class="satellite-line" x1="1200" y1="665" x2="1270" y2="610"/><circle class="satellite-dot" cx="1270" cy="610" r="7"/><text class="satellite-value" x="1265" y="596">27</text>
          <line class="satellite-line" x1="1200" y1="665" x2="1295" y2="700"/><circle class="satellite-dot" cx="1295" cy="700" r="6"/><text class="satellite-value" x="1292" y="686">8</text>
          <line class="satellite-line" x1="680" y1="700" x2="590" y2="745"/><circle class="satellite-dot" cx="590" cy="745" r="6"/><text class="satellite-value" x="586" y="731">13</text>
          <line class="satellite-line" x1="680" y1="700" x2="750" y2="765"/><circle class="satellite-dot" cx="750" cy="765" r="7"/><text class="satellite-value" x="746" y="751">31</text>
          <line class="satellite-line" x1="380" y1="520" x2="300" y2="470"/><circle class="satellite-dot" cx="300" cy="470" r="7"/><text class="satellite-value" x="296" y="456">18</text>
          <line class="satellite-line" x1="420" y1="300" x2="330" y2="250"/><circle class="satellite-dot" cx="330" cy="250" r="6"/><text class="satellite-value" x="326" y="236">19</text>
          <line class="satellite-line" x1="400" y1="150" x2="315" y2="105"/><circle class="satellite-dot" cx="315" cy="105" r="6"/><text class="satellite-value" x="311" y="91">15</text>
          <line class="satellite-line" x1="760" y1="120" x2="690" y2="70"/><circle class="satellite-dot" cx="690" cy="70" r="6"/><text class="satellite-value" x="686" y="56">20</text>
          <line class="satellite-line" x1="1180" y1="175" x2="1260" y2="130"/><circle class="satellite-dot" cx="1260" cy="130" r="6"/><text class="satellite-value" x="1256" y="116">6</text>
        </g>
      </svg>
    </section>

    <!-- Linha do tempo lateral. -->
    <aside class="timeline" aria-label="Linha do tempo">
      <span>2016</span><span>2017</span><span>2018</span><span>2019</span>
      <span class="is-active">2020</span>
      <span>2021</span><span>2022</span><span>2023</span><span>2024</span>
    </aside>

    <!-- Legenda do grafo. -->
    <aside class="legend-card" aria-label="Legenda">
      <h2>Legend</h2>
      <div class="legend-row"><i class="legend-dot" style="--dot:#cdb697"></i>Constitution</div>
      <div class="legend-row"><i class="legend-dot" style="--dot:#ce88a5"></i>Entities</div>
      <div class="legend-row"><i class="legend-dot" style="--dot:#8d73b9"></i>Legislation</div>
      <div class="legend-row"><i class="legend-dot" style="--dot:#88c9a4"></i>Services</div>
      <div class="legend-row"><i class="legend-dot" style="--dot:#8f7e65"></i>Regulations</div>
      <div class="legend-meta"><span>GAPS</span><b>32%</b></div>
      <div class="legend-meta"><span>Updates</span><b>56%</b></div>
    </aside>

    <!-- Visão detalhada com entidade focal e leque de relações. -->
    <section class="focus-view" aria-label="Visão de foco">
      <header class="focus-copy">
        <h1>Federal Decree-Law<br>No. 45 of 2021</h1>
        <p>Healthcare regulation</p>
      </header>

      <div class="focus-entity" aria-label="Entidade selecionada">
        <div class="orb" aria-hidden="true"><div class="orb-spikes"></div><div class="orb-core"></div></div>
        <div class="entity-tags"><span class="tag">GAPS 12</span><span class="sentiment-mini"></span></div>
      </div>

      <div class="metric-stack" aria-label="Métricas relacionadas">
        <article class="metric-card"><span class="metric-icon">▰</span><strong>18</strong><span>Services</span></article>
        <article class="metric-card"><span class="metric-icon">▦</span><strong>3</strong><span>Entities</span></article>
        <article class="metric-card is-selected"><span class="metric-icon">⌁</span><strong>24</strong><span>Related Federal Laws</span></article>
        <article class="metric-card"><span class="metric-icon">⬟</span><strong>32</strong><span>KPIs</span></article>
        <article class="metric-card"><span class="metric-icon">◐</span><strong>12</strong><span>Related Federal Laws</span></article>
      </div>

      <!-- Curvas em SVG: os delays criam a abertura em leque. -->
      <svg class="relation-fan" viewBox="0 0 500 700" aria-label="Relações vinculadas">
        <defs>
          <filter id="fan-glow" x="-300%" y="-300%" width="600%" height="600%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <g>
          <path class="fan-path" style="animation-delay:.05s" d="M15 350 C130 300 220 80 420 55"/>
          <path class="fan-path" style="animation-delay:.10s" d="M15 350 C150 315 245 120 430 98"/>
          <path class="fan-path" style="animation-delay:.15s" d="M15 350 C170 330 265 165 438 142"/>
          <path class="fan-path" style="animation-delay:.20s" d="M15 350 C185 340 285 210 445 190"/>
          <path class="fan-path" style="animation-delay:.25s" d="M15 350 C205 350 300 255 452 236"/>
          <path class="fan-path" style="animation-delay:.30s" d="M15 350 C215 365 315 310 455 285"/>
          <path class="fan-path" style="animation-delay:.35s" d="M15 350 C230 380 325 360 458 335"/>
          <path class="fan-path" style="animation-delay:.40s" d="M15 350 C225 410 330 415 458 388"/>
          <path class="fan-path" style="animation-delay:.45s" d="M15 350 C210 445 315 470 453 442"/>
          <path class="fan-path" style="animation-delay:.50s" d="M15 350 C190 480 295 525 446 500"/>
          <path class="fan-path" style="animation-delay:.55s" d="M15 350 C170 520 270 580 438 558"/>
          <path class="fan-path" style="animation-delay:.60s" d="M15 350 C145 560 240 630 425 620"/>
        </g>
        <g>
          <circle class="fan-node" style="animation-delay:.9s" cx="420" cy="55" r="6"/><text class="fan-label" style="animation-delay:.95s" x="432" y="59">Federal Decree...</text>
          <circle class="fan-node" style="animation-delay:.95s" cx="430" cy="98" r="6"/><text class="fan-label" style="animation-delay:1s" x="442" y="102">Bank of New York...</text>
          <circle class="fan-node" style="animation-delay:1s" cx="438" cy="142" r="6"/><text class="fan-label" style="animation-delay:1.05s" x="450" y="146">Federal Law No...</text>
          <circle class="fan-node" style="animation-delay:1.05s" cx="445" cy="190" r="6"/><text class="fan-label" style="animation-delay:1.1s" x="457" y="194">Capital One Emir...</text>
          <circle class="fan-node" style="animation-delay:1.1s" cx="452" cy="236" r="6"/><text class="fan-label" style="animation-delay:1.15s" x="464" y="240">Emirates Citigro...</text>
          <circle class="fan-node" style="animation-delay:1.15s" cx="455" cy="285" r="6"/><text class="fan-label" style="animation-delay:1.2s" x="467" y="289">Bank of New Yo...</text>
          <circle class="fan-node" style="animation-delay:1.2s" cx="458" cy="335" r="6"/><text class="fan-label" style="animation-delay:1.25s" x="470" y="339">East West Emir...</text>
          <circle class="fan-node" style="animation-delay:1.25s" cx="458" cy="388" r="6"/><text class="fan-label" style="animation-delay:1.3s" x="470" y="392">Federal Decree...</text>
          <circle class="fan-node" style="animation-delay:1.3s" cx="453" cy="442" r="6"/><text class="fan-label" style="animation-delay:1.35s" x="465" y="446">Bank of New Yo...</text>
          <circle class="fan-node" style="animation-delay:1.35s" cx="446" cy="500" r="6"/><text class="fan-label" style="animation-delay:1.4s" x="458" y="504">Emirates Citigro...</text>
          <circle class="fan-node" style="animation-delay:1.4s" cx="438" cy="558" r="6"/><text class="fan-label" style="animation-delay:1.45s" x="450" y="562">Capital One Emi...</text>
          <circle class="fan-node" style="animation-delay:1.45s" cx="425" cy="620" r="6"/><text class="fan-label" style="animation-delay:1.5s" x="437" y="624">East West Emir...</text>
        </g>
      </svg>
    </section>

    <!-- Painel de detalhes que entra pela direita na visão de foco. -->
    <aside class="detail-panel" aria-label="Detalhes da legislação">
      <div class="eyebrow"><span class="eyebrow-symbol">⚕</span><span>Healthcare</span></div>
      <h2 class="detail-title">Federal Decree-Law No. (42) of 2022<br>Promulgating the Civil Procedure Code</h2>

      <div class="status-card">
        <span class="status-badge">Active</span>
        <p>The last update on this law was listed on <strong>01 Oct 2024</strong></p>
        <button class="ghost-button" type="button">Explore details&nbsp; ›</button>
      </div>

      <section class="sentiment-card" aria-label="Sentimento">
        <div class="sentiment-head"><span>Sentiment Rate</span><span class="sentiment-level">Moderate</span></div>
        <div class="sentiment-body">
          <strong class="sentiment-value">45%</strong>
          <span class="sentiment-change">−4%<br><small>Last month</small></span>
          <span class="sparkbars" aria-hidden="true">
            <i style="--h:18"></i><i style="--h:26"></i><i style="--h:31"></i><i style="--h:42"></i><i style="--h:56"></i><i style="--h:49"></i><i style="--h:66"></i><i style="--h:72"></i><i style="--h:58"></i><i style="--h:81"></i><i style="--h:69"></i><i style="--h:92"></i><i style="--h:76"></i><i style="--h:63"></i><i style="--h:51"></i>
          </span>
        </div>
      </section>

      <section class="kpi-grid" aria-label="Indicadores">
        <article class="kpi-tile"><span class="kpi-number">◯ 12</span><span class="kpi-label">Public Complaints<br>& Recommendations</span></article>
        <article class="kpi-tile"><span class="kpi-number">▤ 2</span><span class="kpi-label">Related<br>Regulations</span></article>
        <article class="kpi-tile"><span class="kpi-number">♙ 13</span><span class="kpi-label">Services</span></article>
        <article class="kpi-tile"><span class="kpi-number">◯ 7</span><span class="kpi-label">Entities Involved</span></article>
      </section>

      <div class="detail-link"><b>↗</b><span>RI Analysis</span></div>
    </aside>

    <!-- Painel flutuante da visão de análise. -->
    <section class="analysis-panel" aria-label="Análise de inteligência regulatória">
      <header class="analysis-header">
        <h2>RI Analysis</h2>
        <div class="window-actions" aria-hidden="true"><span>⌃</span><span>+3</span><span>×</span></div>
      </header>
      <div class="insight-list">
        <article class="insight-card">
          <span class="insight-title">Critical Concerns</span>
          <span class="insight-ref">Federal Decree-Law No. (42)</span>
          <span class="insight-description">The following legislations have faced unexpected challenges from multiple entities throughout the implementation process.</span>
        </article>
        <article class="insight-card">
          <span class="insight-title">Propose De-regulation</span>
          <span class="insight-ref">Federal Law on Mental Health</span>
          <span class="insight-description">Multiple regulations were found to be out of date in the following domains.</span>
        </article>
      </div>
    </section>

    <!-- Dock persistente de pergunta e indicadores. -->
    <form class="command-dock" onsubmit="event.preventDefault()" aria-label="Comando de análise">
      <div class="dock-metrics">
        <div class="dock-stat"><span>Compliance Rate</span><strong>↗ 35%</strong></div>
        <div class="dock-stat"><span>Total Laws</span><strong>◉ 65 K</strong></div>
        <div class="dock-stat"><span>Public Engagement</span><strong>▣ 60 K</strong></div>
        <div class="dock-stat"><span>Implementation Rate</span><strong>▮ 19%</strong></div>
      </div>
      <label class="prompt-row">
        <input type="text" value="Analyze Federal Decree-Law No. 45 of 2021 in Healthcare" aria-label="Pergunta" />
        <button class="send-button" type="submit" aria-label="Enviar">▶</button>
      </label>
      <div class="dock-footer">
        <div class="agent-controls">
          <button class="agent-pill" type="button">✦&nbsp; My agent⌄</button>
          <button class="mini-pill" type="button">◌</button>
          <button class="mini-pill" type="button">+3</button>
        </div>
        <button class="ri-button" type="button">⌁&nbsp; RI Analysis</button>
      </div>
    </form>
  </main>

  <script>
    /* Alternância de estados da demonstração.
       Em uma aplicação real, setMode() pode ser acionada pela seleção de nó,
       por rotas ou pelo estado de um framework (React/Vue/Svelte). */
    const modeButtons = [...document.querySelectorAll('[data-mode-button]')];

    function setMode(mode) {
      document.body.dataset.mode = mode;
      modeButtons.forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.modeButton === mode));
      });
    }

    modeButtons.forEach((button) => {
      button.addEventListener('click', () => setMode(button.dataset.modeButton));
    });

    /* Permite abrir diretamente: demo_modelo_layout.html?mode=network */
    const requestedMode = new URLSearchParams(location.search).get('mode');
    if (['focus', 'network', 'analysis'].includes(requestedMode)) setMode(requestedMode);

    /* Atalhos úteis durante prototipação. */
    window.addEventListener('keydown', (event) => {
      if (event.key === '1') setMode('focus');
      if (event.key === '2') setMode('network');
      if (event.key === '3') setMode('analysis');
    });
  </script>
</body>
</html>

```
