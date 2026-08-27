# Brief Bloco 5 — Linguagem luminosa (NÃO enviado; aplicar com olhos humanos)

Por que este brief não foi enviado automaticamente (ADR-005): o item 5.1
inverte a superfície da página (base clara com painéis de dado escuros — 
referência Felt) num produto que hoje é integralmente escuro e cuja remoção do
modo claro foi decisão auditada de 25/08. É um pivô que precisa de verificação
visual humana a cada passo. Tudo abaixo está pronto para colar na conversa do
Lovable, em três mensagens sequenciais.

---

## Mensagem 1 — Tokens e superfície de dados

Crie o sistema de intensidade luminosa como TOKENS, sem aplicar ainda em
nenhum componente. Em src/styles.css (bloco :root):

```css
/* Superfície de dados escura — todo container de dado usa esta família,
   independentemente do fundo da página. */
--gc-surface-data: #14191e;
--gc-surface-data-2: #1a2129;

/* Intensidade do glow por token: calibrar = mudar um valor, nunca refatorar. */
--gc-glow-blur: 6px;
--gc-glow-opacity: 0.55;
--gc-glow-spread: 1.5px;
--gc-glow-enabled: 1; /* 0 desliga tudo (reduced-motion/saveData) */

/* Severidade NÃO é teal: escala quente própria, monotônica em luminância,
   idêntica no mapa e nos gráficos. */
--gc-sev-baixa: #E7C979;
--gc-sev-media: #E39A5B;
--gc-sev-alta:  #D96A4E;
--gc-sev-critica: #C43D4B;
```

Com `prefers-reduced-motion` e `navigator.connection.saveData`:
`--gc-glow-enabled: 0` e `--gc-glow-blur: 2px` — o pulso zera, a identidade
não desliga.

## Mensagem 2 — Hierarquia do glow

Aplicar glow SÓ onde significa "isto está ativo ou em foco":

- forte → marcador do alerta em foco no sobrevoo; borda esquerda do card de
  alerta CRÍTICA; série destaque do gráfico principal (quando houver gráfico).
- médio → ponto ativo de tooltip; KPI em destaque; wordmark sobre superfície
  escura.
- ausente → séries secundárias, grades, eixos, texto corrido.

Card de alerta: cor de severidade na borda esquerda (4px) e no rótulo — nunca
no fundo inteiro. Severidade sempre redundante: rótulo textual (▲ CRÍTICO já
existe) além da cor.

Implementação de glow em SVG: feGaussianBlur + feMerge com IDs prefixados por
useId(); acima de 60 pontos numa série, trocar por filter: drop-shadow() (mais
barato). Medir custo de frame com o sobrevoo rodando e um gráfico visível.

## Mensagem 3 — O pivô de superfície (SÓ com aprovação visual de Denis)

A página base fica clara (família Felt) e TODO container de dado — card de
gráfico, painel lateral, card de alerta, header — usa --gc-surface-data.
Contraste AA exigido em cada par texto/superfície; deuteranopia simulada nos
quatro tons de severidade; foco de teclado visível também sobre superfície
escura. Screenshot dos dois extremos de calibragem do glow (token no mínimo e
no máximo) como evidência.

## Aceite (do sprint)

Contraste AA medido em cada superfície; deuteranopia aprovada; zero literal de
cor fora de tokens; frame budget documentado; um único ajuste de token
demonstra a calibragem para cima e para baixo.
