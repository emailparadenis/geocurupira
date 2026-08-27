# Estado real do sistema — 2026-08-26 (23h30 UTC)

Levantado por consulta direta ao banco (queries em `docs/SPRINT4_LOG.md`).
Substitui a versão de 2026-08-25 12h, que as duas ingestões da noite de 26/08
tornaram obsoleta em focos e alertas. As seções de reverificação anteriores
ficam como histórico, e o que mudou nesta rodada está em
**Reverificação — 2026-08-26** ao final.

Este documento existe para uma finalidade só: **conferir o que a documentação
afirma contra o que o banco mostra**. Um doc de auditoria desatualizado é pior
do que doc nenhum, porque é citado como evidência.

## Contagens

| Tabela | Linhas | Faixa temporal |
| --- | --- | --- |
| `foco_calor` | **146.060** | 2025-08-01 → 2026-08-26 19:15 UTC (13 meses) |
| `area_protegida` | **664** (todas TI) | Regularizada 494, Declarada 73, Delimitada 45, Encaminhada RI 28, Homologada 17, Em Estudo 7 |
| `municipio_ibge` | **5.570** | malha IBGE 2022 |
| `alerta_gerado` | **510** | FOCO_PROXIMO_TI 358 (269 CRÍTICA + 89 ALTA) · REINCIDENCIA_H3 152 (ALTA) |
| `auto_infracao_ibama` | **13.692** | data_auto 2025-08-25 → 2026-08-22; 13.572 com geometria, 120 sem |
| `alerta_desmatamento` | **0** | DETER/PRODES não ingerido |
| `inscricao_alerta` | **0** | tabela nova (0016/0018); em produção, sem linha real ainda |
| `inscricao_push` | **0** | tabela nova (0024–0027); nada escreve nela ainda, porque o painel não assina |
| `tentativa_cadastro` | **0** | livro-caixa do rate-limit (0018) |
| `comunidade` / `notificacao` | 0 / 0 | — |

## Cobertura geográfica — o dado é NACIONAL, não amazônico

Este é o achado que mais muda a comunicação do projeto (parecer A, ALTA-2). Com
13 meses de série, o bioma com mais focos **não é a Amazônia**:

| Bioma | Focos | % |
| --- | --- | --- |
| Cerrado | 58.079 | **39,8%** |
| Amazônia | 49.928 | 34,2% |
| Caatinga | 24.150 | 16,5% |
| Mata Atlântica | 12.536 | 8,6% |
| Pantanal | 905 | 0,6% |
| Pampa | 462 | 0,3% |

As 664 terras indígenas são a camada **nacional** `tis_poligonais` da FUNAI, não
um recorte amazônico. Consequência prática, já aplicada no painel: nenhum rótulo
de dado pode dizer "Amazônia" ou "Amazônia Legal". O mapa abre centrado na
Amazônia porque é onde há mais alertas — isso é enquadramento inicial, não
escopo do dado, e o texto tem de deixar isso explícito.

Nota adicional: recortar por UF inteira (9 UFs) daria 84.149 focos, mas **não é**
a Amazônia Legal — MA e TO entram só parcialmente. Sem a máscara oficial, esse
número não deve ser publicado com esse nome.

## Documentação × banco

| Afirmação documental | Banco mostra | Situação |
| --- | --- | --- |
| README: "PostgreSQL 15 + PostGIS + h3-pg" | PG 17.6; h3-pg inexistente, H3 na ingestão Python | Corrigido na Sprint 4 |
| CLAUDE.md §8: "TIs ≈ 780" | 664 no layer `tis_poligonais` | Corrigido |
| DEPLOYMENT §3-bis "PENDENTE" | Schema exposto e funcionando | Corrigido |
| ARCHITECTURE: "coluna gerada stored" para H3 | `h3_res8 text not null` preenchida na ingestão | Corrigido |
| README: "13.590 focos (agosto/2026)" | 143.978 focos, 13 meses | Corrigido |
| README/EDITAL: "228 alertas" | **246** | Corrigido. E nunca fixar no código: mudou sozinho durante o próprio sprint, quando o cron rodou depois da carga histórica |
| ESTADO_REAL anterior: "`auto_infracao_ibama` = 0" | 13.692 | Corrigido nesta versão |
| ESTADO_REAL anterior: "FOCO_PROXIMO_TI em investigação, 0 alertas" | Regra ATIVA, 109 alertas | Corrigido nesta versão |
| "cruza cinco camadas federais" | 4 com dado (INPE, FUNAI, IBGE, IBAMA), 2 com regra pronta e sem dado | Corrigido: são 4 carregadas de 6 previstas. `CLAUDE.md` §1 ainda dizia "cinco" e foi acertado no mesmo dia |
| "motor roda de hora em hora" | 5 jobs `guardiao_*` ativos, sem falha | Sem divergência |
| "RLS protege dados de contato" | anon negado em `comunidade`, `notificacao`, `inscricao_alerta`, `desafio_pow`, `tentativa_cadastro` | Sem divergência — e endurecido na 0018 |

## Regras do motor × dados disponíveis

| Regra | Código | Dados | Estado |
| --- | --- | --- | --- |
| FOCO_PROXIMO_TI | pronto | focos + TIs | **ATIVA** — 358 alertas, 269 com fogo dentro da TI, em 50 TIs distintas |
| REINCIDENCIA_H3 | pronto | focos | **ATIVA** — 152 alertas |
| FOCO_EM_UC_INTEGRAL | pronto | **0 UCs carregadas** | DORMENTE por ausência de dado |
| DESMAT_EM_TI | pronto | **0 alertas DETER** | DORMENTE por ausência de dado |
| (nenhuma regra usa autos do IBAMA) | inexistente | 13.692 carregados | Camada de apoio, sem regra própria |

## Armadilha de janela que o painel precisa respeitar

Os 510 alertas **não** foram gerados sobre os 13 meses de série. A regra
FOCO_PROXIMO_TI opera em janela de 24 horas (migração 0010) e a
REINCIDENCIA_H3 em 30 dias; a série retroativa nunca foi processada pelo motor,
por desenho. Justapor "510 alertas" e "146.060 focos em 13 meses" sem dizer a
janela de cada um leva o leitor a concluir que o motor varreu a série inteira.
Não varreu (parecer A, ALTA-3). O foco mais antigo referenciado por um alerta é
de 2026-08-24 19h32 UTC — dois dias de cobertura, não treze meses.

Pelo mesmo motivo, `vw_kpi_serie` compara o mês corrente com a **janela
equivalente** do ano anterior (dia 1 até o mesmo dia), nunca com o mês fechado —
e desde a migração 0019 os campos de 12 meses usam a **mesma** janela de
calendário, para que a razão entre eles seja legítima.

## Reverificação — 2026-08-25, 17h UTC

Consulta única ao banco, para conferir se alguma linha acima envelheceu no
mesmo dia. **Nenhuma envelheceu**: todas as contagens desta versão continuam
exatas.

| Item | Documentado acima | Banco hoje |
| --- | --- | --- |
| `foco_calor` | 143.978 | **143.978** |
| `area_protegida` | 664 | **664** |
| `municipio_ibge` | 5.570 | **5.570** |
| `auto_infracao_ibama` | 13.692 | **13.692** |
| `alerta_gerado` | 246 (109 + 137, 81 críticos) | **246 (109 + 137, 81 críticos)** |
| `alerta_desmatamento` | 0 | **0** |
| `inscricao_alerta` / `notificacao` | 0 / 0 | **0 / 0** |
| Último foco carregado | 2026-08-24 19:36 UTC | **2026-08-24 19:36 UTC** |
| Falhas de cron em 24 h | 0 | **0** |

`inscricao_alerta` voltar a zero é resultado esperado, não ausência de teste: a
suíte do Bloco A rodou nesta data (20 de 20) e a rotina de limpeza apagou as 11
linhas que ela mesma criou.

`envio_email_ativo` segue **false** em `vw_estado_envio`. Enquanto for, nenhum
email sai — nem alerta, nem o de confirmação do double opt-in. Quem se cadastrar
não recebe nada, e a tela de sucesso do formulário diz isso com todas as letras
porque lê essa mesma view.

### Mudanças de produto do dia que a documentação teve de acompanhar

Nenhuma delas toca o banco; todas mudam o que a documentação afirmava.

| Mudança | Onde foi acertado |
| --- | --- |
| **Modo claro removido** do painel (decisão de produto) | `DESIGN_TOKENS.md` §10.1 e §11 marcadas como histórico; `CLAUDE.md` §8 |
| Camada base padrão passou a ser **satélite** | `DESIGN_TOKENS.md` §11 |
| Painel lateral de 326 px para **424 px** | `DESIGN_TOKENS.md` §7 |
| OpenFreeMap deixou de ser consumido | `teste_links_fontes.py` (26 → 24 verificações) e seção de licenças do painel |
| Espelho `frontend/` ressincronizado com o commit `2809c334` | Este documento |

### Migração 0023 — `notificacao.detalhe_erro` sanitizado

Item 13 do backlog, fechado. A coluna passa a ser impossível de sujar com email
em claro, e a trava entrou **antes** do código que a preencheria — hoje
`registrarNotificacao()` nem escreve nela. Protecão que depende de alguém
lembrar de chamar um sanitizador não é proteção.

| Trava | O que faz | Vale mesmo se… |
| --- | --- | --- |
| Gatilho `trg_notificacao_sanitiza` | Redige o endereço e mantém código e motivo (`550 5.1.1 <[email removido]>: Recipient address rejected`) | — |
| `CHECK notificacao_detalhe_erro_sem_email` | Recusa a linha se um email sobreviver | …o gatilho for desligado (testado com `DISABLE TRIGGER`) |
| `CHECK notificacao_detalhe_erro_tamanho` | Máximo de 300 caracteres | …a mensagem do provedor vier enorme |
| `CHECK notificacao_destinatario_hash_formato` | Só sha256 em hex ou `removido:<id>` | …alguém escrever o email na coluna de hash |

Verificado com 10 casos adversariais, todos redigidos sem falso positivo —
`550 mailbox full` sai intacto. O total de migrações passa de 22 para **23**,
com o arquivo em `supabase/migrations/0023_sanitiza_detalhe_erro.sql` conferido
por md5 contra o texto do próprio banco (`9c42965…`).

### O build do espelho deixou de ser inferência

A Sprint 4 afirmou que `frontend/` compila fora da Lovable **sem nunca ter
rodado o build** — a evidência era uma consulta ao registro do npm. Hoje o
build rodou de verdade, e é a primeira vez.

| Etapa | Resultado |
| --- | --- |
| Node instalado do zero (máquina não tinha) | v24.19.0 LTS, npm 11.17.0 |
| `npm install` sem nenhum lockfile presente | **321 pacotes**, resolvidos só do `package.json` |
| `npm run build` | **código de saída 0**, `✓ built in 1.28s` |
| Saída | cliente + SSR completos, 4,3 MB em `.output/` |

Não haver lockfile torna o teste mais duro, não mais frouxo: a resolução
partiu apenas das faixas declaradas no `package.json`, que é a situação de
quem clona o repositório hoje. `package-lock.json` e `.wrangler/` foram para o
`.gitignore` — são gerados, e o projeto de origem não os tem.

## Reverificação — 2026-08-26, 23h30 UTC

A rodada da noite mexeu no banco, e por isso as contagens do topo deste
documento foram reescritas em vez de reconfirmadas. O que mudou, e por quê.

| Item | Em 25/08 | Em 26/08 |
| --- | --- | --- |
| `foco_calor` | 143.978 | **146.060** (+2.082) |
| Último foco carregado | 2026-08-24 19:36 UTC | **2026-08-26 19:15 UTC** |
| `alerta_gerado` | 246 (109 + 137, 81 críticos) | **510 (358 + 152, 269 críticos)** |
| TIs distintas com alerta | 21 | **50** |
| `area_protegida` / `municipio_ibge` / `auto_infracao_ibama` | 664 / 5.570 / 13.692 | **iguais** |
| `alerta_desmatamento` | 0 | **0** |
| `inscricao_alerta` / `inscricao_push` / `notificacao` | 0 / — / 0 | **0 / 0 / 0** |
| Falhas de cron em 48 h | 0 | **0** |
| `envio_email_ativo` / `envio_push_ativo` | false / — | **false / false** |

### O achado que explica o salto de alertas

A ingestão estava parada desde 25/08 — o `ingest_inpe.yml` só roda no GitHub, e
o repositório não tem remoto. A primeira carga manual usou o arquivo **mensal** e
produziu **zero** alerta de proximidade, apesar de trazer 931 focos inéditos. A
causa não é o motor: o arquivo mensal do INPE fica cerca de um dia atrás do
presente, e a `FOCO_PROXIMO_TI` só olha 24 horas. O dado entrou velho demais
para a própria janela.

Medição, em 26/08 23h10 UTC: registro mais recente do mensal, 25/08 20h12 —
27 horas atrás. Só a `REINCIDENCIA_H3`, que olha 30 dias, teve o que fazer
(5 alertas).

A segunda carga usou o arquivo **diário** (`--dia hoje`, implementado nesta
sessão): 1.151 focos do AQUA_M-T, o mais recente de 26/08 19h15 — quatro horas
antes da consulta. Aí sim a janela de 24 h ficou povoada, e a mesma
`executar_todas_regras()` devolveu **249 alertas de proximidade e 10 de
reincidência**.

Os alertas conferem geograficamente com o pico da estação seca: Parque do
Araguaia e Inawebohona na Ilha do Bananal (TO), Pimentel Barbosa e Areões (MT),
Kayapó e Apyterewa (PA).

### Um bug que o achado revelou, e que o push do repositório não teria resolvido

O workflow agendado rodava `--mes atual --incremento 6h`. Como nenhum registro
do arquivo mensal é mais novo que 6 horas, **toda execução de 3 em 3 horas teria
ingerido zero linhas**, registrando "Nada a inserir" e saindo com código 0 — uma
automação verde que não automatiza nada. Corrigido na mesma sessão: a rotina
passa a ler o diário, sem `--incremento`, e as entradas do `workflow_dispatch`
trafegam por variáveis de ambiente em vez de serem interpoladas no shell.

### Verificações que continuaram passando

| Suíte | Resultado |
| --- | --- |
| `teste_links_fontes.py` | **24/24**, três redirecionamentos cosméticos (FUNAI GeoServer, MPF Serviços, Fala.BR) |
| `teste_payload_api.py` | **255,0 KB** de 700 KB — o salto para 510 alertas não pesou, porque a lista é limitada a 100 linhas |
| `npm run build` no espelho ressincronizado | **código de saída 0** |

### Espelho `frontend/` ressincronizado com `c8b688f7`

Onze commits de defasagem, catorze arquivos: dez editados e quatro novos
(`MenuLateral.tsx`, `NotificacoesAparelho.tsx`, `TransmissaoAoVivo.tsx`,
`lib/painel-context.tsx`). Aplicados por script a partir do diff acumulado, o
que torna a cópia byte-exata por construção. Três arquivos não aceitaram os
hunks — `HeaderGlass.tsx`, `__root.tsx` e `index.tsx` já divergiam da base
`2809c334`, sinal de que a sincronização anterior não tinha sido byte-exata — e
foram baixados inteiros. Conferido depois: nenhum NBSP real no espelho, o
escape literal `\u00a0` do `InscricaoForm.tsx` preservado, só LF, sem CRLF.


## Reverificação — 2026-08-27, 05h UTC (Sprint 05)

O que mudou no banco nesta madrugada, tudo por migração aditiva:

| Item | Antes | Agora |
| --- | --- | --- |
| Migrações guardiao | 27 | **29** (0028 plano de envio, 0029 grants corretivos) |
| `supressao_email` | não existia | **0 linhas** (tabela nova, RLS, sem PII) |
| Edge Functions | motor_alertas | + **enviar_digest** (inerte por 3 portões) e **resend_webhook** (503 sem segredo) |
| Suítes | 20 + 24 + payload | + **teste_envio_email.py 10/10**; Bloco A re-executado 20/20 |
| Idempotência do motor | declarada | **provada**: dupla execução → 510 = 510 |

Correção que só o teste achou: o `revoke from public` derruba o EXECUTE do
service_role — a 0029 conserta o plano de envio E o defeito gêmeo latente da
função push (0024), que havia sido validada só pelo SQL Editor.
