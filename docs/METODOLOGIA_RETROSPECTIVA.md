# Metodologia da retrospectiva

Documento público. Descreve como o GeoCurupira reconstruiu alertas sobre o
acervo já ingerido, o que essa reconstrução prova e — sobretudo — o que ela
**não** prova.

Gerado em 2026-08-31. Todos os números foram medidos, não estimados.

## 1. O que foi feito

O motor de alertas do GeoCurupira entrou no ar em **25/08/2026**. O acervo de
focos de calor do INPE, porém, cobre **01/08/2025 a 26/08/2026** — 146.060
focos, 13 meses. Havia portanto um ano inteiro de dado público sobre o qual a
regra nunca tinha sido executada.

A retrospectiva reexecutou a regra `FOCO_PROXIMO_TI` sobre esse acervo, em
janelas mensais fechadas, e gravou o resultado com `origem = 'RETROSPECTIVA'`.

| Medida | Valor |
| --- | ---: |
| Pares (foco, terra indígena) que a regra sustenta | **14.483** |
| Destes, críticos (foco dentro do polígono da TI) | **9.596** |
| Emitidos pelo motor em tempo real | **358** |
| Reconstruídos pela retrospectiva | **14.125** |
| Terras indígenas atingidas | **364** de 664 |
| Focos avaliados | 146.060 |

## 2. Por que a reconstrução é legítima

A regra `FOCO_PROXIMO_TI` avalia cada par (foco, área protegida) de forma
**independente**, sem estado entre execuções: um foco gera alerta se estiver a
até 5 km do polígono de uma TI nas fases Regularizada ou Homologada, e o alerta
é crítico se o foco estiver dentro do polígono.

Dessa independência decorre a propriedade que sustenta tudo: uma execução com
janela fechada `[início, fim)` produz **exatamente** o mesmo conjunto que as
execuções horárias produziriam naquele intervalo. Isso é equivalência, não
aproximação.

A equivalência foi verificada empiricamente. A soma medida por consulta
read-only, antes de qualquer escrita, foi comparada mês a mês com o resultado
do backfill: **13 meses, divergência zero**, no total e no recorte de críticos.

O índice único `uq_alerta_foco_area (tipo, foco_id, area_id)` garante que um par
já emitido em tempo real não seja duplicado — as 358 linhas originais
permanecem intactas e marcadas como `TEMPO_REAL`.

## 3. Limitações conhecidas

### 3.1 A diferença 14.483 × 358 não prova omissão de ninguém

Esta é a ressalva mais importante do documento. A distância entre o que o
acervo sustentava e o que foi emitido existe por uma razão simples e
documentada: **o motor só existe desde 25/08/2026**. Não havia sistema rodando
em setembro de 2025 para deixar de alertar.

A leitura correta é: *este é o volume de sinal que dados públicos federais já
carregavam e que um sistema como este teria classificado, se existisse*. A view
`vw_retrospectiva_kpi` expõe `motor_no_ar_desde` ao lado da razão exatamente
para que o número nunca circule sem esse contexto.

### 3.2 `REINCIDENCIA_H3` está fora da retrospectiva

A regra de reincidência agrega focos numa janela móvel de 30 dias ancorada em
`now()`. Ela **não é temporalmente decomponível**: o resultado de uma execução
em setembro de 2025 dependeria de quais focos estavam carregados naquele
momento, e o acervo atual foi ingerido em dois lotes de agosto de 2026.

Reconstruí-la produziria um número que parece histórico e não é. Ela permanece
no painel apenas em tempo real (152 alertas). Declarar a limitação vale mais do
que escondê-la atrás de um total maior.

### 3.3 Anacronismo dos polígonos da FUNAI

A retrospectiva de 2025 usa as fronteiras de terras indígenas como estão na
camada da FUNAI carregada em 2026. Terras que mudaram de fase administrativa no
período são avaliadas pela fase atual, não pela vigente à época do foco.

Agravante documental: `area_protegida.atualizado_em` está nulo nas 664 linhas,
então não é possível datar a camada com precisão. Corrigir isso depende de
alteração na ingestão da FUNAI (pendente).

### 3.4 A procedência documental do acervo histórico está incompleta

`foco_calor.fonte_arquivo` está nulo nos 146.060 focos: a ingestão descartava a
URL de origem. Alertas reconstruídos carregam o campo vazio, e a interface de
procedência **declara a lacuna** ("Arquivo de origem não registrado nesta
carga") em vez de exibir traço mudo. A correção na ingestão está pendente.

### 3.5 Foco de calor não prova autoria nem origem do fogo

Vale para o painel inteiro, não só para a retrospectiva. Um foco é uma detecção
por satélite de anomalia térmica. Não identifica responsável, não distingue
queimada autorizada de crime ambiental, e não substitui apuração.

## 4. Cobertura e o que fica de fora

A janela coberta é **01/08/2025 a 26/08/2026**, limitada pelo que foi ingerido.
O Programa Queimadas do INPE publica arquivos anuais desde 2019; estendê-los
multiplicaria a série, mas exige baixar e processar os arquivos anuais e não
está no escopo desta rodada.

Contamos apenas focos do satélite de referência **AQUA (sensor MODIS,
`AQUA_M-T`)**, o mesmo critério usado pelo INPE para comparar anos entre si.
Somar todos os satélites produziria número muito maior sem significar mais fogo,
porque vários satélites veem o mesmo incêndio em passagens diferentes.

## 5. Reprodutibilidade

A consulta abaixo, sobre as tabelas públicas, reproduz o total independentemente
do motor — é a verificação que qualquer pessoa pode rodar:

```sql
select count(*) as pares,
       count(*) filter (where dentro) as criticos
from (
  select st_intersects(ap.geom, f.geom) as dentro
  from guardiao.foco_calor f
  join guardiao.area_protegida ap
    on ap.tipo = 'TI'
   and ap.fase in ('Regularizada', 'Homologada')
   and st_dwithin(ap.geom::geography, f.geom::geography, 5000)
) s;
-- 14483 | 9596
```

Migrações correspondentes: `0030_procedencia_e_origem.sql`,
`0031_regra_janela_fechada.sql`, `0032_views_retrospectiva.sql`.
