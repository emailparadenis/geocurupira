#!/usr/bin/env bash
# SOMENTE PostgreSQL/PostGIS local descartável, sem credenciais de produção.
# Com PGHOST=localhost (TCP) roda também o teste ponta a ponta Python -> psql.
set -euo pipefail
[[ "${PGHOST:-}" == '' || "${PGHOST:-}" == localhost || "${PGHOST:-}" == 127.0.0.1 || "${PGHOST:-}" == /var/run/postgresql ]] || { echo 'Host nao local'; exit 1; }
[[ -z "${PGSERVICE:-}" && -z "${PGHOSTADDR:-}" ]] || { echo 'Remova PGSERVICE/PGHOSTADDR'; exit 1; }
SCRIPTS=$(cd "$(dirname "$0")/.." && pwd)
SQL=$SCRIPTS/validar_ibama.sql
DB="ibama_teste_$$_${RANDOM}"
DIR=$(mktemp -d)
createdb "$DB"
trap 'dropdb "$DB"; rm -rf "$DIR"' EXIT
cd "$DIR"
q() { psql -XAt -d "$DB" -c "$1"; }
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" <<'SQL'
CREATE SCHEMA extensions;
CREATE EXTENSION postgis SCHEMA extensions;
CREATE SCHEMA guardiao;
CREATE TABLE guardiao.auto_infracao_ibama (
seq_auto bigint PRIMARY KEY, cd_auto text, data_auto date, valor_auto numeric(14,2),
tipo_auto text, tipo_multa text, municipio_ibge char(7), municipio_nome text,
uf char(2), autuado_nome text, autuado_cpfcnpj text, situacao text, bioma text,
geom extensions.geometry(Point,4674), ingest_at timestamptz DEFAULT now());
INSERT INTO guardiao.auto_infracao_ibama(seq_auto,data_auto,valor_auto,situacao,geom,ingest_at)
VALUES (123,'2010-12-12',100,'Ativo','SRID=4674;POINT(-60 -3)','2020-01-01T00:00:00Z'),
(999,'2000-01-01',20,'Ativo',NULL,'2020-01-01T00:00:00Z'),
(127,'2012-05-05',10,'Ativo','SRID=4674;POINT(-50 -5)','2020-01-01T00:00:00Z');
SQL
# 123: correcao retroativa; 124: novo dentro do horizonte 'banco' (>= 2000-01-01);
# 125: novo anterior ao horizonte 'banco' (so entra com horizonte integral).
# 127: valor corrigido com coordenada invalida na fonte (geometria gravada fica);
# 128: novo com coordenada invalida (entra sem geometria).
cat > ibama_snapshot.csv <<'CSV'
seq_auto,cd_auto,data_auto,valor_auto,tipo_auto,tipo_multa,municipio_ibge,municipio_nome,uf,autuado_nome,autuado_cpfcnpj,situacao,bioma,geom,geom_invalida
123,0004,2010-12-12,2501.23,A,B,1302603,Manaus,AM,Teste,0000123,Cancelado,Amazônia,SRID=4674;POINT(-61.2 -3.1),f
124,0005,2009-12-12,100.00,A,B,1302603,Manaus,AM,Teste,0000124,Ativo,Amazônia,\N,f
125,0006,1999-06-01,50.00,A,B,1302603,Manaus,AM,Teste,0000125,Ativo,Amazônia,\N,f
127,0008,2012-05-05,77.00,,,,,,,,Ativo,,\N,t
128,0009,2013-03-03,88.00,A,B,1302603,Manaus,AM,Teste,0000128,Ativo,Amazônia,\N,t
CSV
run() { psql -X -q -d "$DB" -v apply="$1" -v horizonte_modo="$2" -v horizonte_data=1900-01-01 -f "$SQL" >/dev/null; }
run false banco
[[ $(q 'SELECT valor_auto FROM guardiao.auto_infracao_ibama WHERE seq_auto=123') == 100.00 ]] || { echo 'audit gravou'; exit 1; }
run true banco
psql -X -q -d "$DB" -v ON_ERROR_STOP=1 <<'SQL'
DO $$ BEGIN
IF NOT EXISTS (SELECT 1 FROM guardiao.auto_infracao_ibama WHERE seq_auto=123 AND data_auto='2010-12-12' AND valor_auto=2501.23 AND situacao='Cancelado' AND extensions.st_x(geom)=-61.2 AND ingest_at='2020-01-01T00:00:00Z') THEN RAISE EXCEPTION 'correcao retroativa falhou'; END IF;
IF NOT EXISTS (SELECT 1 FROM guardiao.auto_infracao_ibama WHERE seq_auto=124) THEN RAISE EXCEPTION 'novo no horizonte ausente'; END IF;
IF EXISTS (SELECT 1 FROM guardiao.auto_infracao_ibama WHERE seq_auto=125) THEN RAISE EXCEPTION 'novo fora do horizonte inserido'; END IF;
IF NOT EXISTS (SELECT 1 FROM guardiao.auto_infracao_ibama WHERE seq_auto=127 AND valor_auto=77 AND extensions.st_x(geom)=-50) THEN RAISE EXCEPTION 'geometria gravada nao preservada'; END IF;
IF NOT EXISTS (SELECT 1 FROM guardiao.auto_infracao_ibama WHERE seq_auto=128 AND geom IS NULL) THEN RAISE EXCEPTION 'novo sem geometria ausente'; END IF;
IF (SELECT count(*) FROM guardiao.auto_infracao_ibama) <> 5 THEN RAISE EXCEPTION 'registro antigo removido'; END IF;
END $$;
SQL
# Segunda carga do mesmo snapshot: nenhuma versao nova nem bloqueio de linha inalterada.
# ctid igual: sem versao nova. xmax igual: sem bloqueio de linha (ON CONFLICT
# bloquearia a linha e trocaria o xmax mesmo sem atualiza-la).
BEFORE=$(q 'SELECT ctid, xmax FROM guardiao.auto_infracao_ibama WHERE seq_auto=123')
run true banco
AFTER=$(q 'SELECT ctid, xmax FROM guardiao.auto_infracao_ibama WHERE seq_auto=123')
[[ "$BEFORE" == "$AFTER" ]] || { echo "linha identica regravada ou bloqueada: $BEFORE -> $AFTER"; exit 1; }
run true integral
[[ $(q 'SELECT count(*) FROM guardiao.auto_infracao_ibama WHERE seq_auto=125') == 1 ]] || { echo 'horizonte integral falhou'; exit 1; }
echo 'Integracao SQL: OK'
# Ponta a ponta: ZIP sintetico -> ingest_ibama.py -> psql (exige TCP local, sem TLS).
if [[ "${PGHOST:-}" == localhost || "${PGHOST:-}" == 127.0.0.1 ]]; then
python3 - "$DIR/fonte.zip" <<'PY'
import csv, io, sys, zipfile
h = ['SEQ_AUTO_INFRACAO','NUM_AUTO_INFRACAO','DAT_HORA_AUTO_INFRACAO','VAL_AUTO_INFRACAO','TIPO_AUTO','TIPO_MULTA','COD_MUNICIPIO','MUNICIPIO','UF','NOME_INFRATOR','CPF_CNPJ_INFRATOR','DES_STATUS_FORMULARIO','DS_BIOMAS_ATINGIDOS','NUM_LATITUDE_AUTO','NUM_LONGITUDE_AUTO']
rows = [['123','0004','2010-12-12 01:02:03','3.000,10','A','B','1302603','Manaus','AM','Teste "aspas"; ponto e virgula','0000123','Quitado','Amazônia','-3,10','-61,20'],
        ['126','0007','2011-01-01 00:00:00','','A','B','1302603','São Gabriel','AM','Linha\nquebrada','0000126','Ativo','Amazônia','','']]
s = io.StringIO(); w = csv.writer(s, delimiter=';'); w.writerow(h); w.writerows(rows)
with zipfile.ZipFile(sys.argv[1], 'w') as z: z.writestr('2010.csv', s.getvalue().encode('latin-1'))
PY
IBAMA_DATABASE_URL="postgresql://${PGUSER:-$(whoami)}:${PGPASSWORD:-local}@${PGHOST}:${PGPORT:-5432}/${DB}?sslmode=disable" \
  python3 "$SCRIPTS/ingest_ibama.py" --zip "$DIR/fonte.zip" --min-autos 1 --apply >/dev/null
[[ $(q "SELECT valor_auto||'|'||situacao FROM guardiao.auto_infracao_ibama WHERE seq_auto=123") == '3000.10|Quitado' ]] || { echo 'e2e: atualizacao falhou'; exit 1; }
[[ $(q "SELECT municipio_nome||'|'||(autuado_nome LIKE 'Linha%quebrada')::text||'|'||(geom IS NULL)::text FROM guardiao.auto_infracao_ibama WHERE seq_auto=126") == 'São Gabriel|true|true' ]] || { echo 'e2e: insercao/codificacao falhou'; exit 1; }
echo 'Ponta a ponta: OK'
else
echo 'Ponta a ponta: pulado (use PGHOST=localhost)'
fi
