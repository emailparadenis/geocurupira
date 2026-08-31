# Bloco A — Cadastro público "Seja um Guardião"

Registro de decisão escrito ANTES da implementação do formulário, conforme
exigido no prompt de ajustes de produto. Migração: `0016_cadastro_guardiao.sql`.
Suíte de verificação: `scripts/testes/teste_bloco_a_cadastro.py` (17/17 em
2026-08-25). Parecer de segurança: auditoria independente derrubou duas propriedades declaradas; ambas foram corrigidas na migração `0018`.

## 1. Para que serve

Quem quiser receber os alertas por email se inscreve aqui. Nada mais. O painel
público continua funcionando inteiro, sem cadastro — a inscrição é só o canal
de entrega ativa.

## 2. Três perfis, não um

| Perfil | O que cadastra | Verificação | O que recebe |
| --- | --- | --- | --- |
| `cidadao` | Município(s) ou UF de interesse + email | Double opt-in por email | Alerta agregado por município |
| `lideranca` | Idem + organização (opcional) | Double opt-in; sem exigir documento nesta fase | Igual ao cidadão nesta fase; elevar depois |
| `instituicao` | Órgão, email institucional, área de atuação | Domínio institucional quando existir; caso contrário `pendente_manual` | Detalhe adicional do alerta (regra que disparou, coordenadas) |

A verificação institucional é decidida pelo servidor, no gatilho, a partir do
domínio do email (`gov.br`, `mp.br`, `jus.br`, `leg.br`, `mil.br`, `edu.br`).
Domínio fora dessa lista NÃO reprova o cadastro: marca `pendente_manual`. Nunca
há auto-elevação por autodeclaração — o campo `verificacao` não é gravável pelo
cliente (não há grant de insert nele).

## 3. Granularidade geográfica: município, jamais coordenada

`docs/EDITAL_ALIGNMENT.md` justifica o projeto pelo risco FÍSICO a defensores
ambientais. Seria incoerente criar, para atendê-los, uma base que localiza a
casa deles. Por isso:

- A tabela `inscricao_alerta` **não tem coluna de geometria**, e o teste A17
  verifica isso a cada execução — a ausência é um invariante testado, não um
  esquecimento.
- Aceita-se OU uma UF inteira OU até 10 códigos IBGE de município, validados
  contra `municipio_ibge` no gatilho. Código inexistente é recusado (teste A7).

## 4. Escrita só pela anon key, sob RLS explícita

O navegador escreve com a chave publicável (anon), como o resto do painel.
Três trancas independentes, em camadas:

1. **Policy RLS de INSERT com `with check`** — exige consentimento LGPD, versão
   do consentimento, perfil válido, `status='pendente'`, abrangência coerente,
   limites de tamanho. Não existe policy de SELECT, UPDATE nem DELETE.
2. **Grant por COLUNA** — `anon` só tem `insert` em 12 colunas. `status`,
   `verificacao`, `token_confirmacao`, `token_gestao`, `ip_hash`,
   `confirmado_em`, `email_hash` e os demais campos de controle são
   inalcançáveis pelo cliente (testes A4 e A5).
3. **Gatilho `BEFORE INSERT`** — reescreve todo campo de controle no servidor,
   independentemente do que o cliente enviou.

Sem grant de SELECT, o PostgREST obriga `Prefer: return=minimal`: mesmo o
`RETURNING` implícito do insert é negado. Testes A1 e A2 confirmam que `anon`
recebe 401/42501 ao tentar ler `inscricao_alerta` e `desafio_pow`.

## 5. Anti-abuso: prova de trabalho + rate-limit, sem terceiros

O prompt admitia "captcha OU rate-limit". Implementamos os dois, e a escolha do
captcha merece registro:

**Não usamos Cloudflare Turnstile nem reCAPTCHA.** Ambos exigiriam conta em
terceiro, um secret novo no Vault (bloqueando o bloco até o Denis provisionar) e
uma dependência externa que enfraquece o critério de replicabilidade do edital
(item 8.2, peso 1) — exatamente o argumento que já levou o projeto a escolher
MapLibre em vez de Mapbox.

Em vez disso, **prova de trabalho (PoW) sha256**, inteira dentro do Postgres:

- `guardiao.novo_desafio()` emite `{id, salt, dificuldade}` com validade de 15
  minutos e uso único.
- O cliente procura um `nonce` tal que `sha256(salt || ':' || nonce)` comece com
  4 zeros hexadecimais — cerca de 65 mil hashes, décimos de segundo para uma
  pessoa, custo real e multiplicado para quem quer cadastrar em massa.
- O gatilho confere com `pgcrypto`, marca o desafio como usado sob `for update`
  e recusa replay (teste A11) e nonce inválido (teste A12).

**Rate-limit em três faixas**, por hash do IP (`x-forwarded-for` do PostgREST,
com sal — o IP cru nunca é gravado): 3 por hora, 20 por dia, e um disjuntor
global de 200 por hora. Estouro devolve erro explícito e legível, nunca sucesso
simulado (teste A13).

**Campo-isca (honeypot)**: input escondido que só um robô preenche. Preenchido,
o gatilho devolve `NULL` — o registro não entra e a resposta é idêntica à de
sucesso (teste A10).

Limitação conhecida e registrada: `x-forwarded-for` pode ser rotacionado por
quem tem uma botnet. A PoW é a defesa que continua custando caro nesse cenário;
o rate-limit por IP é atrito, não muralha.

## 6. Anti-enumeração

Cadastrar um email já inscrito **não** devolve 409. O gatilho devolve `NULL` e o
cliente recebe o mesmo `201` de um cadastro novo (teste A9). Sem isso, o
formulário viraria um oráculo: "este email está na base de defensores?".

## 7. Double opt-in

O registro nasce `pendente`. Só `confirmado` recebe
notificação. `guardiao.confirmar_inscricao(token)` é chamável pela anon key e
devolve mensagem genérica para token inválido (testes A14 e A15). A rotina
`guardiao.expurgar_inscricoes()` roda no cron `guardiao_expurgo_inscricoes`
(03:17 diário) e apaga o que não confirmou.

## 8. LGPD (Lei 13.709/2018)

- **Base legal**: consentimento (art. 7º, I), coletado de forma destacada,
  versionado em `consentimento_versao` (hoje `v1-2026-08`) e carimbado em
  `consentimento_em`. A policy RLS recusa insert sem consentimento (teste A3).
- **Minimização** (art. 6º, III): email, perfil, abrangência municipal e, para
  instituições, órgão e área de atuação. Nada além.
- **Retenção**: pendente não confirmado, **90 dias enquanto não houver remetente de
  email**, e 72 horas depois que houver — a janela curta do double opt-in só faz
  sentido quando existe alguém para enviar o convite. Confirmado, enquanto durar a
  inscrição.
- **Eliminação** (art. 18, VI): `guardiao.descadastrar_inscricao(token_gestao)`
  apaga email, organização, órgão e área de atuação NA HORA. Sobra o registro
  sem PII, com `email_hash`, para auditoria e integridade do histórico de
  notificação (teste A16).
- **Texto de consentimento** exibido no formulário — o que se coleta, para quê,
  por quanto tempo, como sair — em `docs/TEXTO_LGPD_CADASTRO.md`.

## 9. Dependência bloqueante declarada

O envio de email **não funciona** sem `RESEND_API_KEY` no Vault e sem o job de
notificação ativo. Enquanto isso não existir, o formulário entra em produção com
aviso visível na tela de sucesso:

> Cadastro recebido. Confirme pelo link que enviamos ao seu email. O envio
> automático de alertas ainda está sendo ativado junto ao provedor de email —
> avisaremos você assim que o primeiro alerta sair.

O que é proibido, e vale como invariante do projeto: qualquer texto que sugira
que o alerta já está sendo enviado. Dono da pendência: Denis. Critério de
desbloqueio: chave do Resend no Vault + verificação de domínio remetente.

## 10. "Aplicativo" nesta fase

Notificação push via **PWA** (service worker + Web Push), não app nativo. App
nativo é outro projeto, outro prazo e outro prompt. Nesta entrega o PWA ainda
não está implementado: o canal é email. Registrado como item de backlog, não
como promessa de tela.
