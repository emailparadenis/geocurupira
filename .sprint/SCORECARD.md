# SCORECARD — Sprint 05

Júri executor (R4), 27/08/2026 ~05h UTC. Anti-conluio cumprido: 4 agentes,
78 execuções de ferramenta, 15 minutos — cada jurado rodou as próprias provas
(suítes, curls com a anon key na API pública, build, leitura de código).
Pesos do Edital 8.2: apresentação 1 · inovação 1 · relevância 2 · benefício 2 ·
replicabilidade 1. Consolidado bruto do júri em `EVIDENCIAS/juri_r4.json`.

## Rodada única do painel (o sprint teve uma rodada de julgamento)

| Critério | J1 (controle) | J2 (socioamb.) | J3 (produto) | Média |
| --- | --- | --- | --- | --- |
| Apresentação | 6,5 | 6,0 | 6,5 | 6,3 |
| Inovação | 8,0 | 7,0 | 7,0 | 7,3 |
| Relevância | 8,0 | 8,0 | 7,5 | 7,8 |
| Benefício | 6,0 | 6,0 | 6,5 | 6,2 |
| Replicabilidade | 5,0 | 6,0 | 6,0 | 5,7 |
| **Ponderada** | **6,79** | **6,71** | **6,79** | **6,76** |

## Vetos (uma frase por jurado)

1. **J1 e J3 (o mesmo veto, independente):** sem o cadastro do caso de reúso
   no dados.gov.br (item 6.3, eliminatório), a inscrição sequer é admitida —
   e hoje ele não existe. → **BLOQUEIOS #7**, texto pronto.
2. **J2:** o formulário público coletava email de população de risco exibindo
   "[EMAIL DE CONTATO A DEFINIR]" como canal de direitos (LGPD art. 9º, IV).
   → **SANADO na rodada R5**: contato@geocurupira.org no painel vivo (commit
   Lovable `f4897cec`), no TEXTO_LGPD e no espelho (ADR-008). O recebimento
   depende do MX — BLOQUEIOS #2, 5 minutos.

## Leitura honesta da nota

O critério de parada do sprint (≥ 8,0 ponderada, nenhum critério < 7,0) **não
foi atingido**, e o motivo é estrutural, não de engenharia: os três jurados
convergiram em que benefício e replicabilidade estão tetados por ações que só
o Denis pode executar — sem GitHub não há ingestão autônoma nem clone possível
(J1 deu 5,0 em replicabilidade por isso, e está certo); sem envio ligado o
benefício é "potencial demonstrado, não entregue a ninguém" (J2); e o site
público ainda serve o commit anterior ao rebranding (J3 tetou apresentação em
7 por não ter navegador, e deu 6,5 porque o que o público vê não é o que o
repositório descreve).

Traduzindo em delta: os itens #1, #7 e #12 do BLOQUEIOS (~45 minutos de ação
humana) destravam sozinhos as três notas represadas. O que era código, o
sprint entregou com prova.

## O que cada jurado executou (amostra)

- **J1**: suíte de envio (10/10), payload (255 KB/700), recontagem pública via
  curl — 510 alertas, 269 críticos, 146.060 focos, todos batendo; anon → 401
  na Edge Function; detectou pela API que o último foco entrou por ingestão
  manual.
- **J2**: 5 tabelas sensíveis negando com 401 por fora; grep provando ausência
  de coordenada no email e presença do descadastro em um clique; achou a
  ausência do List-Unsubscribe-Post (RFC 8058) — registrada como melhoria
  futura, exige endpoint POST que a SPA não tem hoje.
- **J3**: build do espelho (código 0), payload por execução, leitura do
  Sobrevoo confirmando reduced-motion equivalente, cancelamento por gesto e
  estado vazio honesto; mediu geocurupira.org respondendo em 0,3 s.
