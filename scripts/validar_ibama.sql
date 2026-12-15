-- Executar via ingest_ibama.py. Requer psql. Sem --apply termina em ROLLBACK.
-- Nao imprime nomes/CPF/CNPJ; os objetos temporarios duram somente a transacao.
\set ON_ERROR_STOP on
\if :{?apply}
\else
  \set apply false
\endif
\if :{?horizonte_modo}
\else
  \set horizonte_modo banco
\endif
\if :{?horizonte_data}
\else
  \set horizonte_data 1900-01-01
\endif
BEGIN ISOLATION LEVEL REPEATABLE READ;
SET LOCAL search_path = guardiao, extensions, pg_catalog, pg_temp;
SET LOCAL lock_timeout = '15s';
SET LOCAL statement_timeout = '30min';
-- Em modo escrita, serializa escritores durante toda a conciliacao.
-- O LOCK vem antes de qualquer consulta: o snapshot REPEATABLE READ nasce depois dele.
\if :apply
LOCK TABLE guardiao.auto_infracao_ibama IN SHARE ROW EXCLUSIVE MODE;
\endif
CREATE TEMP TABLE ibama_stage ON COMMIT DROP AS
SELECT seq_auto, cd_auto, data_auto, valor_auto, tipo_auto, tipo_multa, municipio_ibge, municipio_nome, uf, autuado_nome, autuado_cpfcnpj, situacao, bioma, geom
FROM guardiao.auto_infracao_ibama WITH NO DATA;
-- Coordenada incompleta ou invalida na fonte: o auto e conciliado, a geometria gravada fica.
ALTER TABLE pg_temp.ibama_stage ADD COLUMN geom_invalida boolean NOT NULL DEFAULT false;
\copy pg_temp.ibama_stage (seq_auto, cd_auto, data_auto, valor_auto, tipo_auto, tipo_multa, municipio_ibge, municipio_nome, uf, autuado_nome, autuado_cpfcnpj, situacao, bioma, geom, geom_invalida) FROM 'ibama_snapshot.csv' WITH (FORMAT csv, HEADER true, NULL '\N', ENCODING 'UTF8')
ALTER TABLE pg_temp.ibama_stage ADD PRIMARY KEY(seq_auto);
ANALYZE pg_temp.ibama_stage;
-- Horizonte de insercao: autos novos anteriores a esta data nao entram.
-- Atualizacoes valem para todo auto ja gravado, de qualquer data.
-- horizonte_data e sempre uma data valida (o Python valida), o que evita erro
-- de avaliacao antecipada do CASE.
CREATE TEMP TABLE ibama_param ON COMMIT DROP AS
SELECT CASE :'horizonte_modo'
         WHEN 'integral' THEN NULL::date
         WHEN 'banco' THEN (SELECT min(data_auto) FROM guardiao.auto_infracao_ibama)
         ELSE :'horizonte_data'::date
       END AS inserir_desde;
SELECT :'horizonte_modo' AS horizonte_modo, inserir_desde FROM pg_temp.ibama_param;
-- O conjunto de elegiveis exclui chaves em quarentena; nao deletar ausentes.
CREATE TEMP VIEW ibama_diff AS
SELECT s.seq_auto, s.data_auto, s.geom_invalida, b.seq_auto IS NULL AS novo,
       b.seq_auto IS NULL AND p.inserir_desde IS NOT NULL AND s.data_auto < p.inserir_desde AS fora_horizonte,
       b.seq_auto IS NOT NULL AND (ROW(b.cd_auto, b.data_auto, b.valor_auto, b.tipo_auto, b.tipo_multa, b.municipio_ibge, b.municipio_nome, b.uf, b.autuado_nome, b.autuado_cpfcnpj, b.situacao, b.bioma, st_asewkb(b.geom)) IS DISTINCT FROM ROW(s.cd_auto, s.data_auto, s.valor_auto, s.tipo_auto, s.tipo_multa, s.municipio_ibge, s.municipio_nome, s.uf, s.autuado_nome, s.autuado_cpfcnpj, s.situacao, s.bioma, CASE WHEN s.geom_invalida THEN st_asewkb(b.geom) ELSE st_asewkb(s.geom) END)) AS alterado,
       b.seq_auto IS NOT NULL AND b.valor_auto IS DISTINCT FROM s.valor_auto AS valor_dif,
       b.seq_auto IS NOT NULL AND b.situacao IS DISTINCT FROM s.situacao AS situacao_dif,
       b.seq_auto IS NOT NULL AND NOT s.geom_invalida AND st_asewkb(b.geom) IS DISTINCT FROM st_asewkb(s.geom) AS geom_dif
FROM pg_temp.ibama_stage s CROSS JOIN pg_temp.ibama_param p
LEFT JOIN guardiao.auto_infracao_ibama b ON b.seq_auto = s.seq_auto;
SELECT count(*) AS elegiveis, count(*) FILTER (WHERE novo) AS novos,
       count(*) FILTER (WHERE novo AND NOT fora_horizonte) AS novos_no_horizonte,
       count(*) FILTER (WHERE fora_horizonte) AS novos_fora_horizonte,
       count(*) FILTER (WHERE alterado) AS alterados,
       count(*) FILTER (WHERE NOT novo AND NOT alterado) AS inalterados,
       count(*) FILTER (WHERE novo AND data_auto < current_date-30) AS novos_antigos,
       count(*) FILTER (WHERE alterado AND data_auto < current_date-30) AS alterados_antigos,
       count(*) FILTER (WHERE valor_dif) AS valores_divergentes,
       count(*) FILTER (WHERE situacao_dif) AS situacoes_divergentes,
       count(*) FILTER (WHERE geom_dif) AS geometrias_divergentes,
       count(*) FILTER (WHERE geom_invalida) AS geometrias_indisponiveis_na_fonte,
       count(*) FILTER (WHERE valor_dif AND data_auto < current_date-30) AS valores_antigos,
       count(*) FILTER (WHERE situacao_dif AND data_auto < current_date-30) AS situacoes_antigas,
       count(*) FILTER (WHERE geom_dif AND data_auto < current_date-30) AS geometrias_antigas
FROM pg_temp.ibama_diff;
SELECT count(*) AS banco_sem_correspondencia_elegivel
FROM guardiao.auto_infracao_ibama b WHERE NOT EXISTS (SELECT 1 FROM pg_temp.ibama_stage s WHERE s.seq_auto=b.seq_auto);
SELECT extract(year FROM data_auto)::int AS ano, count(*) FILTER (WHERE novo AND NOT fora_horizonte) AS novos_no_horizonte,
       count(*) FILTER (WHERE fora_horizonte) AS novos_fora_horizonte, count(*) FILTER (WHERE alterado) AS alterados
FROM pg_temp.ibama_diff GROUP BY 1 HAVING count(*) FILTER (WHERE novo OR alterado) > 0 ORDER BY 1;
\if :apply
-- Somente novos no horizonte e alterados sao enviados ao upsert. Sem esse filtro,
-- ON CONFLICT DO UPDATE ... WHERE bloqueia (e marca xmax em) TODA linha
-- inalterada, gerando WAL e paginas sujas a cada execucao diaria.
CREATE TEMP TABLE ibama_escrever ON COMMIT DROP AS
SELECT seq_auto FROM pg_temp.ibama_diff WHERE alterado OR (novo AND NOT fora_horizonte);
-- Preserva o instante original de entrada dos autos existentes.
CREATE TEMP TABLE ibama_ingest_antes ON COMMIT DROP AS
SELECT b.seq_auto,b.ingest_at FROM guardiao.auto_infracao_ibama b JOIN pg_temp.ibama_escrever e USING(seq_auto);
CREATE TEMP TABLE ibama_gravados (seq_auto bigint) ON COMMIT DROP;
WITH gravados AS (
 INSERT INTO guardiao.auto_infracao_ibama AS b (seq_auto, cd_auto, data_auto, valor_auto, tipo_auto, tipo_multa, municipio_ibge, municipio_nome, uf, autuado_nome, autuado_cpfcnpj, situacao, bioma, geom)
 SELECT s.seq_auto, s.cd_auto, s.data_auto, s.valor_auto, s.tipo_auto, s.tipo_multa, s.municipio_ibge, s.municipio_nome, s.uf, s.autuado_nome, s.autuado_cpfcnpj, s.situacao, s.bioma,
        CASE WHEN s.geom_invalida THEN atual.geom ELSE s.geom END
 FROM pg_temp.ibama_stage s LEFT JOIN guardiao.auto_infracao_ibama atual ON atual.seq_auto = s.seq_auto
 WHERE s.seq_auto IN (SELECT seq_auto FROM pg_temp.ibama_escrever)
 ON CONFLICT (seq_auto) DO UPDATE SET
 cd_auto=excluded.cd_auto, data_auto=excluded.data_auto, valor_auto=excluded.valor_auto, tipo_auto=excluded.tipo_auto, tipo_multa=excluded.tipo_multa, municipio_ibge=excluded.municipio_ibge, municipio_nome=excluded.municipio_nome, uf=excluded.uf, autuado_nome=excluded.autuado_nome, autuado_cpfcnpj=excluded.autuado_cpfcnpj, situacao=excluded.situacao, bioma=excluded.bioma, geom=excluded.geom
 WHERE ROW(b.cd_auto, b.data_auto, b.valor_auto, b.tipo_auto, b.tipo_multa, b.municipio_ibge, b.municipio_nome, b.uf, b.autuado_nome, b.autuado_cpfcnpj, b.situacao, b.bioma, st_asewkb(b.geom)) IS DISTINCT FROM ROW(excluded.cd_auto, excluded.data_auto, excluded.valor_auto, excluded.tipo_auto, excluded.tipo_multa, excluded.municipio_ibge, excluded.municipio_nome, excluded.uf, excluded.autuado_nome, excluded.autuado_cpfcnpj, excluded.situacao, excluded.bioma, st_asewkb(excluded.geom))
 RETURNING seq_auto
) INSERT INTO pg_temp.ibama_gravados SELECT seq_auto FROM gravados;
SELECT count(*) AS linhas_efetivamente_gravadas FROM pg_temp.ibama_gravados;
-- Qualquer falha de integridade aborta TODA a transacao.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_temp.ibama_diff WHERE alterado OR (novo AND NOT fora_horizonte)) THEN
   RAISE EXCEPTION 'Ainda existem divergencias apos conciliacao';
 END IF;
 IF (SELECT count(*) FROM pg_temp.ibama_gravados) <> (SELECT count(*) FROM pg_temp.ibama_escrever) THEN
   RAISE EXCEPTION 'Linhas gravadas diferem das linhas selecionadas para escrita';
 END IF;
 IF EXISTS (SELECT 1 FROM pg_temp.ibama_ingest_antes a JOIN guardiao.auto_infracao_ibama b USING(seq_auto)
            WHERE a.ingest_at IS DISTINCT FROM b.ingest_at) THEN
   RAISE EXCEPTION 'ingest_at original foi modificado';
 END IF;
END $$;
SELECT count(*) FILTER (WHERE alterado OR (novo AND NOT fora_horizonte)) AS divergencias_pos_carga,
       count(*) FILTER (WHERE fora_horizonte) AS novos_fora_horizonte_nao_inseridos
FROM pg_temp.ibama_diff;
COMMIT;
\else
ROLLBACK;
\endif
