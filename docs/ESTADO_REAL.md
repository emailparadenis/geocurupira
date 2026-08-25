# Estado real do sistema — 2026-08-25 (12h UTC)

Levantado por consulta direta ao banco (queries em `docs/SPRINT4_LOG.md`).
Substitui integralmente a versão de 2026-08-25 00h, que a carga da série
histórica e a ingestão do IBAMA tornaram obsoleta em cinco linhas — apontado
pelo parecer do agente A (achado ALTA-4).

Este documento existe para uma finalidade só: **conferir o que a documentação
afirma contra o que o banco mostra**. Um doc de auditoria desatualizado é pior
do que doc nenhum, porque é citado como evidência.

## Contagens

| Tabela | Linhas | Faixa temporal |
| --- | --- | --- |
| `foco_calor` | **143.978** | 2025-08-01 → 2026-08-24 19:36 UTC (13 meses) |
| `area_protegida` | **664** (todas TI) | Regularizada 494, Declarada 73, Delimitada 45, Encaminhada RI 28, Homologada 17, Em Estudo 7 |
| `municipio_ibge` | **5.570** | malha IBGE 2022 |
| `alerta_gerado` | **246** | FOCO_PROXIMO_TI 109 (81 CRÍTICA + 28 ALTA) · REINCIDENCIA_H3 137 (ALTA) |
| `auto_infracao_ibama` | **13.692** | data_auto 2025-08-25 → 2026-08-22; 13.572 com geometria, 120 sem |
| `alerta_desmatamento` | **0** | DETER/PRODES não ingerido |
| `inscricao_alerta` | **0** | tabela nova (0016/0018); em produção, sem linha real ainda |
| `tentativa_cadastro` | **0** | livro-caixa do rate-limit (0018) |
| `comunidade` / `notificacao` | 0 / 0 | — |

## Cobertura geográfica — o dado é NACIONAL, não amazônico

Este é o achado que mais muda a comunicação do projeto (parecer A, ALTA-2). Com
13 meses de série, o bioma com mais focos **não é a Amazônia**:

| Bioma | Focos | % |
| --- | --- | --- |
| Cerrado | 57.100 | **39,7%** |
| Amazônia | 49.219 | 34,2% |
| Caatinga | 23.967 | 16,6% |
| Mata Atlântica | 12.337 | 8,6% |
| Pantanal | 900 | 0,6% |
| Pampa | 455 | 0,3% |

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
| FOCO_PROXIMO_TI | pronto | focos + TIs | **ATIVA** — 109 alertas, 81 com fogo dentro da TI, em 21 TIs distintas |
| REINCIDENCIA_H3 | pronto | focos | **ATIVA** — 137 alertas |
| FOCO_EM_UC_INTEGRAL | pronto | **0 UCs carregadas** | DORMENTE por ausência de dado |
| DESMAT_EM_TI | pronto | **0 alertas DETER** | DORMENTE por ausência de dado |
| (nenhuma regra usa autos do IBAMA) | inexistente | 13.692 carregados | Camada de apoio, sem regra própria |

## Armadilha de janela que o painel precisa respeitar

Os 246 alertas **não** foram gerados sobre os 13 meses de série. A regra
FOCO_PROXIMO_TI opera em janela de 24 horas (migração 0010) e a
REINCIDENCIA_H3 em 30 dias; a série retroativa nunca foi processada pelo motor,
por desenho. Justapor "246 alertas" e "143.978 focos em 13 meses" sem dizer a
janela de cada um leva o leitor a concluir que o motor varreu a série inteira.
Não varreu (parecer A, ALTA-3).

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
