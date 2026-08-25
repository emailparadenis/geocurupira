# Sessão de 25/08/2026, tarde — retomada pós-Sprint 4

**Comece por aqui se estiver voltando ao projeto.** Este documento é a trilha do
que foi feito depois que a Sprint 4 fechou, o porquê de cada decisão, e o que
está esperando você. O retrato de estado vive em `CLAUDE.md` §4 e o confronto
com o banco em `ESTADO_REAL.md`.

## Onde o trabalho parou

Três commits, nesta ordem:

| Commit | O quê |
| --- | --- |
| `fadc2dc` | Modo claro removido, satélite vira padrão, espelho `frontend/` ressincronizado |
| `347f72b` | Item 13 — `notificacao.detalhe_erro` sanitizado (migração 0023) |
| `287b96f` | Build do espelho verificado por execução |

Árvore de trabalho limpa. Ramo `master`, sem remoto — é onde estão todos os
commits do projeto.

## O que mudou no painel

O **modo claro saiu do produto**. Não foi escondido: saiu o valor `"claro"` de
`CamadaBase`, o estilo Positron do OpenFreeMap, a paleta clara, a máquina de
fallback que existia só por causa dela e as 61 ocorrências de
`[data-camada="claro"]` no CSS. A citação ao OpenFreeMap saiu também da seção de
licenças do painel e do `teste_links_fontes.py`, que caiu de 26 para 24
verificações — atribuição de fonte que não é mais consumida é informação errada,
não zelo.

Detalhe que evita um bug chato: `lerCamada()` trata um `"claro"` gravado em
`localStorage` como valor inválido. Sem isso, quem já tinha usado o modo ficaria
presa num estado que não existe mais.

**Satélite virou a camada padrão**, e o painel lateral foi de 326 para 424 px.
Essa largura tem **três valores acoplados** que precisam mudar juntos: a largura
do painel, o `right` dos controles do MapLibre (`456px = 16 + 424 + 16`) e a
largura da pilha superior esquerda (`calc(100% - 472px)`). Mexer só no primeiro
põe os controles do mapa por baixo do painel.

As **estatísticas saíram da barra lateral** para um card de vidro na pilha do
mapa, recolhido por padrão em todos os tamanhos. Isso conserta de quebra o
defeito que dois auditores independentes tinham apontado na Sprint 4: o painel
"Alertas" abria mostrando estatística, com a lista de alertas abaixo da dobra no
celular.

`/como-funciona` ganhou o conector animado dos quatro passos, com `draw-fan` e
`fan-dot-in` do arquivo de referência em `midias/`. O `edge-flow` é a **única
animação contínua do painel** e está registrada em comentário como exceção
deliberada: ali o movimento *é* o conteúdo — o dado atravessando as etapas.
Sobre alerta de fogo continua proibida.

## Defeitos encontrados na revisão, e o que eles ensinam

Três da primeira entrega do agente do Lovable, dois anteriores a esta sessão.
Todos corrigidos.

**O aviso da camada clara cobria a atribuição obrigatória.** Tinha ido para
`left:12px / bottom:16px`, exatamente onde vivem o controle de atribuição e a
escala. Isso é problema de licença, não de layout: OSM, CARTO e NASA exigem
atribuição legível.

**O fallback não avisava o componente pai.** Quando a camada clara falhava, o
`MapView` voltava ao escuro internamente, mas a interface seguia pintada de
claro sobre basemap escuro, e o botão "Claro" mantinha `aria-pressed="true"`,
anunciando a leitores de tela um estado que não era o real.

**O `ambient-breathe` foi parar onde nunca seria visto.** Num `body::before`
atrás do `<main>` opaco da rota do mapa — e o próprio CSS já registrava, em
comentário, que aquele fundo só aparece fora do mapa. Seria animação infinita,
com blur de 38 px em elemento de viewport inteira, recompondo a cada quadro sem
ninguém ver: custo de bateria puro num painel feito para celular em campo. Foi
removido, não realocado: nas rotas documentais, onde apareceria, seria fundo
respirando atrás de texto de leitura, que a especificação proíbe.

**Dois defeitos anteriores a esta sessão**, achados de raspão e corrigidos:
quatro regras apontavam para `--accent-cyan`, variável que não existe, com
hexadecimal fixo no fallback — três renderizavam por acaso e a quarta, a seta
das Estatísticas, caía em `currentColor` e nem ficava ciano. E o mesmo padrão
com `--acento-dourado` continuava em `.form-pendencia`, apesar de uma auditoria
anterior já o ter reprovado.

O quinto é o mais instrutivo: **o ponto de status seguia pulsando depois de
resolvido**. `.status-dot--ok` e `.status-dot--erro` só trocavam a cor de fundo,
sem cancelar a animação. Era exatamente a violação que o parecer C mandou
remover e que se **acreditava corrigida**. Lição: correção que não é verificada
no artefato final não está feita.

## O espelho `frontend/`, e a armadilha que disparou de novo

O espelho estava **sete commits atrás** do painel vivo, e isso já vinha de antes
desta sessão.

O método que economizou o trabalho: em vez de baixar os 42 arquivos às cegas,
uma varredura por marcadores mediu quais estavam de fato defasados — cinco com
resquício de modo claro, dois sem correções da auditoria. Isso reduziu a
sincronização a treze arquivos. **Use o mesmo método na próxima vez.**

E a armadilha do log da Sprint 4 aconteceu outra vez: `InscricaoForm.tsx` contém
o escape literal `"\u00a0"` como texto de reserva, e a gravação transformou nos
bytes `C2 A0` — um NBSP real. Foi detectado com `cat -A`, corrigido, e conferido
de novo. **Espelho que "conserta" o original deixa de ser espelho.** Confira
sempre esse ponto específico depois de qualquer sincronização.

Verificação de integridade que passou: LF em todos os arquivos, UTF-8 sem
mojibake, símbolos de severidade (`▲ ● ◆ ■ ✓ ⚠ × km² —`) intactos, nenhum import
relativo quebrado. O único "quebrado" é `routeTree.gen`, gerado no build e
excluído de propósito.

## Item 13 — `detalhe_erro` sanitizado (migração 0023)

O ponto que mais importa do desenho: **a trava entrou antes do código que a
violaria**. Hoje o `registrarNotificacao()` do motor nem preenche essa coluna —
ela só será escrita quando o provedor de email entrar. Proteção que depende de
alguém lembrar de chamar um sanitizador não é proteção.

| Trava | O que faz | Vale mesmo se… |
| --- | --- | --- |
| Gatilho `trg_notificacao_sanitiza` | **Redige** em vez de recusar: `550 5.1.1 <fulano@org.br>: Recipient address rejected` vira `550 5.1.1 <[email removido]>: Recipient address rejected` | — |
| `CHECK ..._sem_email` | Recusa a linha se um email sobreviver | …o gatilho for desligado (testado com `DISABLE TRIGGER`) |
| `CHECK ..._tamanho` | Máximo de 300 caracteres | …a mensagem do provedor vier enorme |
| `CHECK ..._hash_formato` | Só sha256 em hex ou `removido:<id>` | …alguém escrever o email na coluna de hash |

A quarta trava não estava no item e foi acrescentada porque `destinatario_hash`
era a outra porta pela qual um email chegaria em claro à mesma tabela.

Redigir em vez de recusar é decisão consciente: o código e o motivo da falha são
o que serve para diagnóstico, e recusar a linha perderia o registro inteiro.

**Sutileza que quase passou:** o padrão de `%40` precisa vir **antes** do de
email comum, porque `%` é caractere válido de local-part e a ordem inversa
deixaria `user%40example.com` escapar.

Verificado com dez casos adversariais — SMTP clássico, maiúsculas, JSON do
provedor, `%40`, endereço sem TLD entre `<>`, dois emails na mesma mensagem,
truncamento em 300. Nenhum vazou, e sem falso positivo: `550 mailbox full` sai
intacto. Zero avisos novos no advisor do Supabase, porque as duas funções
declaram `search_path` explícito.

## O build deixou de ser inferência

A Sprint 4 **afirmou** que `frontend/` compila fora da Lovable sem nunca ter
rodado o build — a evidência era uma consulta ao registro do npm. Agora há prova
direta:

| Etapa | Resultado |
| --- | --- |
| Node instalado do zero (a máquina não tinha) | v24.19.0 LTS, npm 11.17.0 |
| `npm install` **sem nenhum lockfile** | 321 pacotes, resolvidos só do `package.json` |
| `npm run build` | **código de saída 0**, `✓ built in 1.28s` |
| Saída | cliente + SSR completos, 4,3 MB em `.output/` |

Não haver lockfile torna o teste **mais duro**, não mais frouxo: a resolução
partiu apenas das faixas declaradas, que é a situação de quem clona hoje.

`package-lock.json` e `.wrangler/` foram para o `.gitignore`. O primeiro é
gerado pelo npm local e o projeto de origem usa `bun.lock` — espelho que ganha
arquivo que o original não tem deixa de ser espelho, pela mesma regra que já
mantinha o `bun.lock` de fora.

## Ambiente da máquina do Denis

**Node 24.19.0 LTS e npm 11.17.0 instalados** via `winget install
OpenJS.NodeJS.LTS`, em `C:\Program Files\nodejs\`, já no PATH da máquina.

O Git Bash não tem PATH próprio: herda o do Windows e converte na hora. **Mas o
processo precisa renascer** — abrir uma aba nova de terminal no VS Code não
resolve, porque as abas herdam o ambiente que o VS Code capturou quando foi
aberto. Feche o VS Code inteiro e reabra.

`python-dotenv==1.0.1` também foi instalado (estava na `requirements.txt` e
faltava). **Não há venv** neste ambiente; os testes rodam no Python do sistema.

Para carregar o `.env` no Git Bash: ele tem BOM, e sourcear direto quebra a
primeira linha. Use `set -a; . <(sed '1s/^\xEF\xBB\xBF//' .env); set +a`.

## Estado verificado do banco

Conferido por consulta direta nesta sessão; **nada divergiu** do que a
documentação afirma. 143.978 focos, 664 TIs, 5.570 municípios, 13.692 autos,
246 alertas (109 + 137, 81 críticos), zero falhas de cron em 24 h, último foco
em 24/08/2026 19h36 UTC. `inscricao_alerta` e `notificacao` em zero — resultado
esperado, porque a suíte do Bloco A limpa o que cria.

`envio_email_ativo` segue **false**. Enquanto for, **nenhum email sai** — nem
alerta, nem o de confirmação do double opt-in. Quem se cadastrar não recebe
nada, e a tela de sucesso do formulário diz isso porque lê essa mesma view.

Suítes ao fim da sessão: **20/20** no Bloco A, **24/24** nos links, **254,7 KB**
de 700 KB no payload.

## O que espera você

Na ordem em que vale a pena. A tabela completa está em `CLAUDE.md` §8.

1. **dados.gov.br** — ELIMINATÓRIO para a admissibilidade. Manual, item 6.3 do
   edital.
2. **Repositório público e push** — o código está pronto e compila; falta só o
   ato externo.
3. **Email (item 7)** — depende da chave do provedor, que só você contrata. A
   trava de PII que faltava (item 13) já está pronta, então o caminho está
   pavimentado.
4. **Rotacionar a `SUPABASE_SERVICE_ROLE_KEY`** (item 10) — a chave passou pela
   área de transferência; só a rotação desfaz isso, e não exige mexer em código.

DETER (item 4) e ICMBio (item 5) **não foram começados de propósito**: a §9 do
`CLAUDE.md` manda não ampliar escopo antes da versão mínima inscrita. As duas
regras já existem no motor e acordam sozinhas no dia em que o dado entrar.

## Coisas que seriam erro fazer na volta

- **Reescrever o espelho inteiro sem medir a defasagem antes.** Custa caro e a
  varredura por marcadores resolve em uma chamada.
- **Confiar que uma correção anterior está feita.** Duas desta sessão eram
  regressões de itens dados como corrigidos.
- **Acrescentar animação contínua.** A lista é fechada: esqueleto de
  carregamento, barra indeterminada de verificação e o `edge-flow` do conector
  de `/como-funciona`. Nada sobre dado de fogo, nada sobre estado já resolvido.
- **Fixar número no código.** O total de alertas já mudou sozinho durante um
  sprint, quando o cron rodou depois da carga histórica.
- **Dizer "Amazônia Legal"** para descrever o conjunto de dados. É nacional, e o
  Cerrado tem mais focos que a Amazônia.
