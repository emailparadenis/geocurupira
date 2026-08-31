# Relatório — Sprint Retrospectiva e Procedência

Executado em 2026-08-31. Todos os números abaixo foram **medidos**, não estimados.

## 1. O que foi executado

### Bloco 0 — Auditoria prévia (read-only)

Antes de qualquer escrita, os números do prompt foram reconferidos contra o
banco. **Todos bateram exatamente**: 14.483 pares (foco, TI), 9.596 críticos, e
a lista das dez TIs mais atingidas idêntica à declarada. Quem escreveu o prompt
mediu de verdade.

Três divergências factuais foram encontradas e corrigidas na execução:

| Item | O prompt dizia | Realidade | O que foi feito |
| --- | --- | --- | --- |
| Numeração | `0009/0010/0011` | Última aplicada é `guardiao_0029` | Migrações foram como **0030/0031/0032** |
| Risco 1 (arquivamento) | `insert ... select *` quebraria | Não há trigger em `alerta_gerado`; o arquivo já tinha 2 colunas a mais | Colunas alinhadas mesmo assim, como seguro |
| Nome da métrica | `razao_silencio` | A diferença não prova omissão: o motor existe desde 25/08/2026 | Renomeado para `razao_acervo_emitido`, com `motor_no_ar_desde` ao lado |

### Bloco A — Migração 0030, origem e procedência

Quatro colunas em `alerta_gerado` (`origem`, `ocorrido_em`, `motor_versao`,
`regra_params`), CHECK de origem, mesmas colunas espelhadas em
`alerta_gerado_arquivo`, índices de `ocorrido_em` e `(origem, tipo)`.

`ocorrido_em` foi preenchido nas 510 linhas existentes: 358 pelo join com
`foco_calor`, 152 pelo `gatilho->>'ultimo_foco'` da reincidência. **Nenhuma
linha caiu no fallback de `criado_em`.**

Na mesma migração, e antes de qualquer linha retroativa existir, o caminho de
notificação inteiro (`fn_digest_email_pendente`, `destinatarios_email_do_alerta`,
`destinatarios_push_do_alerta`) ganhou `and a.origem = 'TEMPO_REAL'`.

### Bloco B — Migração 0031, janela fechada

`regra_foco_proximo_ti(p_ini, p_fim, raio, origem)` criada; a assinatura antiga
`(janela_horas, raio_metros)` virou invólucro e continua sendo chamada por
`executar_todas_regras()` como `regra_foco_proximo_ti(24, 5000)`, posicional,
sem alteração no pg_cron nem na Edge Function.

`REINCIDENCIA_H3` ficou de fora por decisão metodológica documentada.

### Bloco C — Backfill

Executado em cinco lotes mensais. **Divergência zero em 13 de 13 meses**, no
total e no recorte de críticos:

| Mês | Ref. | Medido | Mês | Ref. | Medido |
| --- | ---: | ---: | --- | ---: | ---: |
| 2025-08 | 2.118 | 2.118 | 2026-03 | 209 | 209 |
| 2025-09 | 2.797 | 2.797 | 2026-04 | 116 | 116 |
| 2025-10 | 1.850 | 1.850 | 2026-05 | 307 | 307 |
| 2025-11 | 920 | 920 | 2026-06 | 655 | 655 |
| 2025-12 | 422 | 422 | 2026-07 | 1.386 | 1.386 |
| 2026-01 | 246 | 246 | 2026-08 | 3.244 | 3.244 |
| 2026-02 | 213 | 213 | | | |

Em agosto/2026 o índice único bloqueou exatamente os 358 pares já emitidos em
tempo real: 2.886 novos + 358 existentes = 3.244.

### Bloco D — Migração 0032, quatro views

`vw_retrospectiva_kpi`, `vw_retrospectiva_mensal`, `vw_retrospectiva_ti` e
`vw_alerta_procedencia`, todas `security_invoker=on` (precedente de
`vw_kpi_serie`), todas com `select` para anon e authenticated, nenhuma tocando
tabela de contato. **Testadas por PostgREST com anon key: HTTP 200 nas quatro.**

### Correção não prevista — Migração 0033

Detectada por teste, não por leitura. O backfill gravou 14.125 linhas com
`criado_em` de hoje, e **o painel público filtra por `criado_em`**. Por alguns
minutos o site ao vivo mostrou **14.635 alertas e 9.596 críticos** em vez de
510 e 269 — com alerta reconstruído de 2025 aparecendo como corrente, sem
rótulo. A API GeoJSON pública foi o pior caso: passou a devolver 14 mil
"alertas das últimas 24 horas".

Corrigido em duas frentes:

- **Banco (0033):** `vw_alertas_geojson`, `vw_kpi_cobertura` e `vw_ufs_alertas`
  passaram a filtrar `origem='TEMPO_REAL'`. Efeito imediato, sem republicação.
- **Frontend (commit Lovable `9c9942cd`):** as duas consultas diretas a
  `/alerta_gerado` em `src/lib/api.ts` ganharam `origem=eq.TEMPO_REAL`.

Verificado pelo caminho real da anon key: 269 críticos, 241 alta, 510 total.

## 2. Critérios de aceite

| # | Critério | Resultado |
| --- | --- | --- |
| 1 | `FOCO_PROXIMO_TI` = 14.483 | **14.483** ✅ |
| 2 | Série mensal bate, desvio < 1% | **13/13 exatos, desvio 0** ✅ |
| 3 | `origem='TEMPO_REAL'` continua 510 | **510** ✅ |
| 4 | `fn_digest_email_pendente(60)` não cresceu | **0 → 0** ✅ |
| 5 | `executar_todas_regras()` e pg_cron intactos | `guardiao_motor_sql` 13:05 UTC **succeeded** ✅ |
| 6 | Quatro views por PostgREST/anon, sem dado de contato | **HTTP 200 nas quatro** ✅ |
| 7 | Rota `/retrospectiva` | ❌ **não construída** |
| 8 | Rota `/alerta/:id` | ❌ **não construída** |
| 9 | `docs/METODOLOGIA_RETROSPECTIVA.md` | ✅ criado, 5 limitações declaradas |
| 10 | README/CLAUDE/EDITAL_ALIGNMENT atualizados | ❌ pendente |

Espelho das migrações verificado por **md5 contra o banco**, não por conferência
visual: 0030, 0031, 0032 e 0033 batem byte a byte.

## 3. Ações manuais do Denis, em ordem

1. **Publicar o painel no Lovable** — 1 min. A correção do filtro `origem` já
   está no preview, mas o site público ainda serve o bundle antigo. Enquanto
   não publicar, geocurupira.org mostra 14.635 alertas em vez de 510. **É a
   ação mais urgente desta lista.**
2. **Decidir o recorte: Amazônia Legal ou Brasil** — 10 min de reflexão. Sete
   das dez TIs mais atingidas são de Cerrado (Araguaia 1.698, Parabubure,
   Areões, Kraolândia, Bacurizinho). O `CLAUDE.md` já assumiu recorte nacional;
   o `EDITAL_ALIGNMENT.md` ainda promete Amazônia Legal. As views foram feitas
   **sem filtro geográfico** de propósito, para a decisão continuar reversível.
3. **Revisar o texto de `docs/METODOLOGIA_RETROSPECTIVA.md`** — 15 min. É o
   documento que sustenta o número perante a banca; a redação é minha, o juízo
   editorial é seu.
4. **Cadastro no dados.gov.br** — 30 min. Continua **eliminatório** e continua
   aberto. Nada nesta sprint muda essa prioridade.

## 4. Riscos remanescentes

| Risco | Severidade | Situação |
| --- | --- | --- |
| Site público servindo bundle antigo (14.635 alertas) | **Alta** | Some com a publicação (ação 1) |
| `fonte_arquivo` nulo nos 146.060 focos | Média | Bloco E não executado; procedência exibirá lacuna declarada |
| `atualizado_em` nulo nas 664 TIs | Média | Impede datar o anacronismo dos polígonos |
| Leitura acusatória do número 40,5× | Média | Mitigada por nomenclatura e pela metodologia; depende da redação final da página |

## 5. Fora de escopo, e por quê

- **Blocos F e G (páginas `/retrospectiva` e `/alerta/:id`)** — não construídos.
  São o maior volume de trabalho da sprint (quatro blocos de gráfico, mapa de
  calor H3 com slider, folha de evidência com copiar-procedência e SQL
  reprodutível) e exigem várias rodadas de Lovable com verificação visual a cada
  passo. A fundação de dados que eles consomem está pronta e testada.
- **Bloco E (linhagem na ingestão)** — não executado. Depende de alterar
  `ingest_inpe.py` e `ingest_funai.py` e de uma recarga; sem repositório no
  GitHub, a ingestão automática ainda não roda.
- **`REINCIDENCIA_H3` na retrospectiva** — excluída por desenho, não por falta
  de tempo. Razão em `METODOLOGIA_RETROSPECTIVA.md` §3.2.
- **Acervo INPE anterior a 08/2025** — exigiria baixar os arquivos anuais desde
  2019. Multiplicaria a série; não estava no escopo.
