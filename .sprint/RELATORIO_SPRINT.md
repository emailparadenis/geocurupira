# RELATORIO_SPRINT — Sprint 05 GeoCurupira

Executado em 2026-08-27, 03h30–05h30 UTC, na branch `sprint-05-geocurupira`
(6 commits sobre `master`; 78 arquivos, +3.262/−300 linhas). Retomada: leia
`.sprint/ESTADO.json`. Este relatório é o único retorno da execução, como o
contrato de autonomia manda.

## O que mudou, bloco a bloco

### Bloco 0 — Verdade sobre o estado ✅

Tudo provado por execução nesta rodada, nada por leitura: contagens (146.060
focos, 664 TIs, 510 alertas), RLS com `set role anon` negada nas 5 tabelas
sensíveis, `explain analyze` com os dois índices em uso, **V4 provado** (motor
executado 2× → 510 = 510), 6 jobs de cron sem falha em 48h. Chave com escopo:
código, workflows e `.env.example` já preferem `SUPABASE_SECRET_KEY` com
fallback para a legada. Validação obsoleta de "≈780 TIs" corrigida para 664.
Evidência: `EVIDENCIAS/bloco0_inventario.md`.

### Bloco 1 — Email e DNS ✅ (prioridade declarada)

DNS emitido em BLOQUEIOS.md às 03:35, dentro da janela de 15 minutos.

O pipeline de envio **existe inteiro e está inerte por desenho** (ADR-007):

- **Migração 0028**: hash canônico do plano de envio, tabela `supressao_email`
  (só hash, nunca PII), índice único de idempotência em `notificacao`,
  `destinatarios_email_do_alerta`, `fn_digest_email_pendente` (um email por
  destinatário com TODOS os alertas da janela, CRITICA primeiro, depois
  distância) e `registrar_envio_email` (retry não duplica, enviado nunca
  regride).
- **Migração 0029** — correção achada POR TESTE: `revoke from public` derruba
  também o EXECUTE do service_role (403 no PostgREST), e o mesmo defeito
  estava latente na função push da 0024, validada só pelo SQL Editor. As duas
  corrigidas.
- **Edge Function `enviar_digest`** (ACTIVE, verify_jwt): três portões
  independentes — service_role no bearer, `envio_email_ativo`, chave presente.
  Provado por curl em produção: anon → 401; service → `{"status":"simulacao"}`
  sem gravar nada. List-Unsubscribe no header, descadastro em um clique pelo
  `token_gestao`, Reply-To contato@, minimização (sem coordenada, sem PII).
- **Edge Function `resend_webhook`** (ACTIVE): bounce/reclamação → supressão,
  assinatura Svix verificada em tempo constante com janela anti-replay; sem
  segredo configurado responde 503 e não processa — provado por curl.
- **Suítes**: `teste_envio_email.py` **10/10** (fluxo público completo,
  abrangência, ordenação, idempotência V5, supressão, muros de permissão);
  regressão Bloco A **20/20**. O banco termina como começou.

Advisors do Supabase depois das migrações: **um único lint novo, INFO e
deliberado** (RLS sem policy em `supressao_email` = ninguém além do
service_role). Zero WARN/ERROR novos.

O que falta para o primeiro email real é 100% externo e está em BLOQUEIOS
(#2–#5): domínio no Resend, chave no Vault, caixa contato@, DMARC.

### Bloco 2 — Nome ✅

GeoCurupira em toda superfície humana: README, CLAUDE.md (com nota de
histórico), DESIGN_TOKENS, EDITAL_ALIGNMENT, e no painel vivo (h1, títulos,
OG, textos — commit Lovable `66e8fe8c`). `rg -i "guardião da floresta"` fora
das trilhas de auditoria devolve só o subtítulo intencional e a nota de
histórico. **Nenhum identificador técnico mudou** (ADR-004); os logs de
sprint anteriores mantêm o nome da época — log não se reescreve.

### Bloco 3 — Identidade visual ✅ com decisão pendente

Achado importante: **você criou um logo próprio na sua conversa paralela**
(hexágono verde com a pegada invertida do Curupira + wordmark Poppins, em
`public/logo/` do painel). O sprint produziu em paralelo a marca provisória
(hexágono H3 + foco, `midias/marca/`, com favicons 16–512, ICO, OG 1200×630 e
licença/titularidade declaradas em `LICENCA_DA_MARCA.md`). As duas são
coerentes entre si (ambas hexagonais), mas favicon e header precisam contar a
mesma história — **decisão sua, BLOQUEIOS #9**. A regra de não ilustrar o
Curupira figurativamente foi respeitada nas duas: a sua pegada é abstrata.

### Bloco 4 — Sobrevoo dos alertas ✅ (pendente de olhos humanos)

Implementado no painel vivo pelo agente Lovable sob especificação minha,
verificado linha a linha depois: `flyTo` encadeado por `moveend` (nunca
setTimeout cego), seleção de até 6 paradas geograficamente dispersas (≥150 km,
nunca dois alertas do mesmo município), legendas com o dado REAL de cada
alerta por regra (reincidência mostra célula H3 e contagem — nunca campo
maquiado), cancelamento imediato por qualquer gesto no mapa, cascata
30d → 90d → "demonstração indisponível" rotulada (jamais dado sintético),
reduced-motion/saveData com os 4 cards estáticos equivalentes, cleanup total.
Entrada: /como-funciona → "Ver na prática". **Falta o teste visual no
navegador (BLOQUEIOS #11) e a republicação (#12)** — o site público ainda
serve o commit anterior.

### Bloco 5 — Linguagem luminosa 📋 brief pronto, não aplicado

Decisão registrada (ADR-005): o item 5.1 inverte a superfície da página num
produto hoje integralmente escuro — pivô que não se aplica sem verificação
visual humana a cada passo. O brief completo, em 3 mensagens prontas para
colar (tokens de glow, hierarquia forte/médio/ausente, escala quente de
severidade que nunca é teal, superfície de dados escura), está em
`LOVABLE_BRIEFS/bloco5_linguagem_luminosa.md`.

### Bloco 6 — Fechamento ✅

- `SUBMISSAO_DADOS_GOV.md`: texto do cadastro eliminatório pronto para colar.
- Espelho `frontend/` ressincronizado com `66e8fe8c` pelo método de hunks;
  build local com código 0; bundle varrido — só o JWT anon, nenhum segredo.
- `docs/ESTADO_REAL.md` com a reverificação de 27/08.
- SCORECARD abaixo, com o júri executor (anti-conluio: cada jurado rodou as
  próprias provas).

## A lista exata do que você faz com as mãos

Está em `.sprint/BLOQUEIOS.md`, 12 itens em ordem, com tempo estimado e
comando de verificação. Os três que destravam mais: **#1 GitHub** (sem ele a
ingestão não roda sozinha amanhã e os alertas congelam), **#7 dados.gov.br**
(eliminatório, texto pronto), **#12 republicar o painel** (um clique — o
sobrevoo e o rebranding já estão no preview, mas não no ar).

## Aprendizado que fica

1. `revoke from public` em função do guardiao exige o `grant ... to
   service_role` par — e validar função só no SQL Editor não vale: o caminho
   real é o PostgREST com a role real. Foi teste, não leitura, que pegou.
2. Espelho que "conserta" o origem deixa de ser espelho — de novo: desta vez
   foram nomes de arquivo com acento que pareciam mojibake e não eram.
3. Trabalho Lovable em paralelo com conversa humana ativa exige sequenciar:
   os briefs viraram artefato durável em `.sprint/LOVABLE_BRIEFS/` justamente
   para sobreviver a esse revezamento.


## SCORECARD e a rodada R5

Painel de três jurados executores + auditor do edital (workflow de 4 agentes,
78 execuções): **ponderada 6,76** — detalhe, vetos e leitura honesta em
`SCORECARD.md`, consolidado bruto em `EVIDENCIAS/juri_r4.json`.

O critério de parada (≥ 8,0) não foi atingido, e os três jurados apontaram a
mesma causa: **benefício e replicabilidade estão tetados por ação humana**
(GitHub, dados.gov.br, republicação), não por engenharia. O que era código,
está entregue com prova.

A rodada R5 corrigiu o único veto acionável por código: o formulário público
exibia "[EMAIL DE CONTATO A DEFINIR]" como canal LGPD — agora mostra
contato@geocurupira.org no painel vivo (commit Lovable `f4897cec`), no
TEXTO_LGPD (com a UF do responsável: Amazonas) e no espelho. ADR-008 registra
que o endereço é a decisão que você mesmo materializou ao montar o contato@
na sua conversa. **O endereço só passa a RECEBER com o BLOQUEIOS #2** — cinco
minutos no name.com, e agora com urgência de conformidade, não só de
conveniência.

Achado do J2 registrado como melhoria futura (não bloqueia): falta o
List-Unsubscribe-Post (RFC 8058), que exige um endpoint POST de descadastro —
a SPA hoje só tem a página; entra quando houver endpoint.
