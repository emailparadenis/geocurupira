-- Backfill da retrospectiva (Sprint Retrospectiva/Procedência, Bloco C).
--
-- NÃO é migração: é operação de DADO, idempotente por construção. O índice
-- único uq_alerta_foco_area (tipo, foco_id, area_id) faz cada par existir no
-- máximo uma vez, então reexecutar este script não duplica nada e não
-- reconverte linha TEMPO_REAL em RETROSPECTIVA.
--
-- PRÉ-REQUISITO OBRIGATÓRIO: a migração 0030 precisa estar aplicada, porque é
-- ela que põe `and a.origem = 'TEMPO_REAL'` no caminho de notificação. Sem
-- isso, as ~14 mil linhas retroativas (criado_em = now()) cairiam todas no
-- digest de email e tentariam notificar gente sobre incêndios de 2025.
--
-- Rode em LOTES. A execução dos 13 meses de uma vez estoura o timeout do MCP
-- (medido em 31/08/2026). Blocos de 2 a 5 meses passam com folga; os meses de
-- pico (2026-07 e 2026-08) convém rodar sozinhos.

-- Lote 1 — pico da seca de 2025
select to_char(m.ini,'YYYY-MM') as mes,
       guardiao.regra_foco_proximo_ti(m.ini, m.ini + interval '1 month', 5000, 'RETROSPECTIVA') as inseridos
from generate_series(timestamptz '2025-08-01', timestamptz '2025-12-01', interval '1 month') as m(ini);
-- medido: 2118, 2797, 1850, 920, 422

-- Lote 2 — estação chuvosa, volume baixo
select to_char(m.ini,'YYYY-MM') as mes,
       guardiao.regra_foco_proximo_ti(m.ini, m.ini + interval '1 month', 5000, 'RETROSPECTIVA') as inseridos
from generate_series(timestamptz '2026-01-01', timestamptz '2026-04-01', interval '1 month') as m(ini);
-- medido: 246, 213, 209, 116

-- Lote 3
select to_char(m.ini,'YYYY-MM') as mes,
       guardiao.regra_foco_proximo_ti(m.ini, m.ini + interval '1 month', 5000, 'RETROSPECTIVA') as inseridos
from generate_series(timestamptz '2026-05-01', timestamptz '2026-06-01', interval '1 month') as m(ini);
-- medido: 307, 655

-- Lote 4 — julho sozinho
select guardiao.regra_foco_proximo_ti(timestamptz '2026-07-01', timestamptz '2026-08-01', 5000, 'RETROSPECTIVA');
-- medido: 1386

-- Lote 5 — agosto sozinho. Os 358 pares já emitidos em tempo real são
-- bloqueados pelo índice único: 2886 novos + 358 existentes = 3244.
select guardiao.regra_foco_proximo_ti(timestamptz '2026-08-01', timestamptz '2026-09-01', 5000, 'RETROSPECTIVA');
-- medido: 2886

-- ---------------------------------------------------------------------------
-- Aceite. Os cinco valores abaixo foram verificados em 31/08/2026.
select
  (select count(*) from guardiao.alerta_gerado where tipo='FOCO_PROXIMO_TI')            as total,        -- 14483
  (select count(*) from guardiao.alerta_gerado where tipo='FOCO_PROXIMO_TI'
     and prioridade='CRITICA')                                                          as criticas,     -- 9596
  (select count(*) from guardiao.alerta_gerado where origem='TEMPO_REAL')               as tempo_real,   -- 510
  (select count(*) from guardiao.fn_digest_email_pendente(60))                          as digest,       -- 0, não pode crescer
  (select count(distinct area_id) from guardiao.alerta_gerado
     where tipo='FOCO_PROXIMO_TI')                                                      as tis_atingidas; -- 364
