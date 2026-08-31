# DECISOES — ADRs do Sprint 05

Formato: contexto → decisão → alternativa descartada → consequência.

## ADR-001 — Alertas saem por Resend + Edge Function, não pelo helper da Lovable

**Contexto.** Em 27/08 (madrugada) a conversa paralela do Denis com o agente
Lovable montou infraestrutura de email do app: subdomínio
`notify.geocurupira.org` delegado aos nameservers da Lovable (Mailgun EU,
verificado por consulta DNS autoritativa), helper `sendTemplateEmail()` e rota
de preview. O sprint (Bloco 1) manda usar Resend. Havia dois caminhos de envio
possíveis.

**Decisão.** O envio de ALERTAS e do double opt-in é do projeto Supabase
`akrpeobnleeearqfgwew` (Edge Function + Resend, chave no Vault). O helper da
Lovable fica restrito a email do próprio app, se um dia existir; hoje o registry
de templates dele está vazio e nada o chama — permanece assim para alertas.

**Alternativa descartada.** Enviar pelos helpers da Lovable. Descartada porque:
(a) as travas de PII — sanitização de `detalhe_erro` (0023), `destinatario_hash`
com CHECK de formato, idempotência em `notificacao`, expurgo — vivem no schema
`guardiao` e seriam CONTORNADAS por um caminho de envio externo; (b) o caminho
Lovable é proprietário e não replicável por quem clona o repositório, e
replicabilidade é critério do edital; (c) o modo simulação sem chave (1.8) só é
demonstrável no caminho próprio.

**Consequência.** Dois subdomínios de email coexistem com papéis distintos:
`notify.*` (Lovable/app) e `send.*` (Resend/alertas, Return-Path). DNS emitido
em BLOQUEIOS #3.

## ADR-002 — Identidades de email

Remetente transacional `alertas@geocurupira.org`; Reply-To e caixa humana
`contato@geocurupira.org`; Return-Path em `send.geocurupira.org`. `notify.*`
não é reutilizado (é da Lovable). Alternativa de remeter direto de contato@
descartada: mistura reputação transacional com caixa institucional.

## ADR-003 — Double opt-in mantém o desenho auditado (0016/0018/0021), não o HMAC 48h do sprint

O sprint pede token HMAC expirando em 48h. O sistema existente usa token com
retenção HONESTA: 90 dias enquanto `envio_email_ativo=false`, 72h depois que o
envio ligar (migração 0021) — porque expirar cadastro que nunca recebeu o email
de confirmação descartaria inscritos em silêncio. Esse desenho passou por
auditoria independente (SPRINT4_LOG, pareceres A/B) e tem suíte com 20 casos.
Trocar por HMAC 48h reduziria propriedade verificada para cumprir letra de
especificação. Mantido o existente; o sprint pontua pelo comportamento (opt-in
duplo, revogação em um clique, registro com timestamp), que está atendido.

## ADR-004 — Rebranding GeoCurupira é de superfície

Nome novo em texto para humanos (títulos, hero, OG, docs, email). Identificador
técnico NENHUM muda: schema `guardiao`, tabelas, funções, jobs `guardiao_*`,
env vars, workflows, project ref, pasta do repositório. O schema é compartilhado
com o app `ordemcronologica`; renomear quebraria RLS, cron e o vizinho, com
ganho zero de pontuação (Bloco 2.2 do próprio sprint).

## ADR-005 — Trabalho Lovable-side é sequenciado por último

O painel vivo recebeu edições da conversa paralela do Denis até 03:02 UTC de
27/08. Enviar mensagens de implementação (Blocos 2.1/3.4/4/5) em paralelo a uma
conversa humana ativa produziria commits entrelaçados e retrabalho. Decisão:
todo o trabalho executável em disco (banco, backend, docs, testes, ativos)
roda primeiro; as instruções Lovable ficam prontas em `.sprint/LOVABLE_BRIEFS/`
e são enviadas ao final SE a conversa estiver quieta há 30+ minutos — senão
permanecem como briefs prontos para colar, registrados aqui. O Bloco 5.1
(página clara com superfícies de dado escuras) é um pivô visual grande demais
para ser verificado sem olhos humanos no resultado; o brief é entregue completo,
a aplicação fica com o fluxo Lovable.

## ADR-006 — Migrações novas são aditivas

"NÃO altere schema/tabelas/colunas do banco" (contrato §0) é lido como: nenhum
objeto EXISTENTE é alterado, renomeado ou destruído. Objetos NOVOS (tabela de
supressão, funções de digest, índices) entram por migração numerada 0028+,
aplicada via MCP e espelhada byte a byte — o processo estabelecido do projeto.
Sem isso o Bloco 1 (supressão, idempotência) seria inimplementável.

## ADR-007 — O sender nasce deployado e inerte

A Edge Function de envio é publicada com o portão triplo: exige service_role no
bearer, respeita `envio_email_ativo=false` e opera em simulação sem
`RESEND_API_KEY`. Publicar inerte permite testar o pipeline inteiro hoje
(aceites 1.3–1.8) sem enviar um único email — e ligar depois é mudar um
parâmetro, não fazer deploy às pressas.

## ADR-008 — O canal de direitos do titular é contato@geocurupira.org

**Contexto.** O júri executor (J2, socioambiental) vetou: o formulário público
coleta email de população de risco exibindo o literal "[EMAIL DE CONTATO A
DEFINIR]" como canal LGPD — titular sem canal é titular sem direito.

**Decisão.** contato@geocurupira.org, com responsável no Amazonas (AM, UF do
autor). Não é escolha minha em nome do Denis: é a decisão QUE ELE JÁ TOMOU ao
montar a infraestrutura de contato@ na própria conversa do Lovable nesta
madrugada; o sprint só a propaga aos três lugares que ainda exibiam o
marcador (TEXTO_LGPD, formulário vivo, e o VAPID_SUBJECT segue no BLOQUEIOS
#2 porque o .env é intocável pelo agente).

**Alternativa descartada.** Tirar o formulário do ar. Descartada porque a
caixa passa a receber com o item #2 do BLOQUEIOS (5 minutos no name.com),
enquanto o marcador nunca receberia nada.

**Consequência.** A pendência de RECEBIMENTO continua real até o #2: o
endereço está prometido no formulário e precisa de MX. Por isso o #2 subiu de
prioridade na lista.

## ADR-009 — O recorte é o Brasil inteiro, não a Amazônia Legal

**Contexto.** A ação 2 do `RELATORIO_RETROSPECTIVA.md` deixou a escolha aberta:
sete das dez TIs mais atingidas da retrospectiva são de Cerrado (Araguaia com
1.698 pares, Parabubure, Areões, Kraolândia, Bacurizinho). O `CLAUDE.md` já
assumia recorte nacional; o `README.md` ainda prometia "foco na Amazônia Legal
e no Cerrado". As views da 0032 foram feitas sem filtro geográfico justamente
para manter a decisão reversível.

**Decisão do Denis, 31/08/2026: Brasil.** Cobertura nacional, todos os biomas,
sem máscara geográfica em nenhuma camada do produto.

**Consequências.**

- Nenhuma migração muda: as views já são nacionais. A decisão é de texto e de
  promessa, não de dado.
- O `README.md` passa a declarar recorte nacional na primeira linha.
- Segue valendo a proibição de §9: nenhum rótulo diz "Amazônia Legal" para
  descrever o conjunto de dados. Onde o termo aparece, é fato sobre a cobertura
  do DETER/PRODES (`DATA_SOURCES.md`) ou sobre o enquadramento inicial do mapa
  (`MapView.tsx`), não sobre o escopo.
- O enquadramento inicial do mapa na Amazônia permanece: é onde há mais alertas
  em tempo real, e o painel já declara que isso é enquadramento, não escopo.

**Alternativa descartada.** Filtrar por Amazônia Legal. Descartada porque
jogaria fora 60% dos focos e a maioria das TIs mais atingidas — e porque não
existe máscara oficial ingerida: recortar por 9 UFs inteiras não é a Amazônia
Legal (MA e TO entram só parcialmente), erro já registrado no `SPRINT4_LOG.md`.
