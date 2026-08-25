"""Ingestão de autos de infração do IBAMA (base SIFISC).

O IBAMA publica o dataset completo semanalmente. A base tem observação
importante no dicionário: autos lavrados a partir de outubro de 2019 podem
aparecer duplicados por conta da forma de transformação de dados (associação
com múltiplos polígonos de autuação). A chave primária seq_auto lida com
isso via upsert idempotente.

Uso:
  python scripts/ingest_ibama.py --full          # baixa e reprocessa tudo
  python scripts/ingest_ibama.py --delta 90d     # apenas autos dos últimos 90 dias
"""

from __future__ import annotations

import argparse
import io
import logging
import os
import sys
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
import requests
from dotenv import load_dotenv
from tenacity import retry, stop_after_attempt, wait_exponential

sys.path.insert(0, str(Path(__file__).parent))
from utils.supabase_client import upsert
from utils.geo import point_to_ewkt, safe_float, safe_int, safe_str

load_dotenv()

logging.basicConfig(
    level=os.environ.get("LOG_LEVEL") or "INFO",
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
log = logging.getLogger("ingest_ibama")

IBAMA_URL = (
    os.environ.get("IBAMA_AUTOS_URL")
    or "https://stibamadadosabertosprd.blob.core.windows.net/dados-abertos/dados/SIFISC/auto_infracao/auto_infracao/auto_infracao_csv.zip"
)


@retry(stop=stop_after_attempt(4), wait=wait_exponential(multiplier=2, min=2, max=60))
def baixar_zip(url: str) -> pd.DataFrame:
    log.info("Baixando %s", url)
    resp = requests.get(url, timeout=300, stream=True)
    resp.raise_for_status()

    buf = io.BytesIO()
    for chunk in resp.iter_content(chunk_size=1024 * 1024):
        buf.write(chunk)
    buf.seek(0)

    with zipfile.ZipFile(buf) as z:
        # O dump vem particionado em VARIOS CSVs (um por ano). Ler so o
        # primeiro devolvia 2 linhas; concatenamos todos.
        nomes = sorted(n for n in z.namelist() if n.lower().endswith(".csv"))
        log.info("CSVs no zip: %s", nomes)
        partes = []
        for nome in nomes:
            with z.open(nome) as f:
                df = pd.read_csv(f, sep=";", encoding="latin-1", low_memory=False)
            log.info("  %s: %s linhas", nome, len(df))
            partes.append(df)
        return pd.concat(partes, ignore_index=True)


def normalizar(df: pd.DataFrame, desde: datetime | None) -> list[dict]:
    cols = {c.upper().strip(): c for c in df.columns}

    def col(nome: str) -> str | None:
        return cols.get(nome.upper())

    # Nomes reais observados no dump de 2026-08 (dicionário SIFISC muda):
    # DAT_HORA_AUTO_INFRACAO (não DT_HORA_), NUM_AUTO_INFRACAO (não CD_),
    # DS_BIOMAS_ATINGIDOS (não DES_BIOMA). Cadeias de fallback cobrem ambos.
    c_seq = col("SEQ_AUTO_INFRACAO")
    c_cd = col("NUM_AUTO_INFRACAO") or col("CD_AUTO_INFRACAO")
    c_dt = col("DAT_HORA_AUTO_INFRACAO") or col("DT_HORA_AUTO_INFRACAO")

    faltando = [n for n, c in [("SEQ_AUTO_INFRACAO", c_seq),
                               ("NUM/CD_AUTO_INFRACAO", c_cd),
                               ("DAT/DT_HORA_AUTO_INFRACAO", c_dt)] if not c]
    if faltando:
        raise RuntimeError(f"Colunas obrigatórias ausentes: {faltando}. Disponíveis: {list(df.columns)}")
    c_val = col("VAL_AUTO_INFRACAO")
    c_tipo = col("TIPO_AUTO")
    c_multa = col("TIPO_MULTA")
    c_mun_cod = col("COD_MUNICIPIO") or col("CD_MUNICIPIO_IBGE")
    c_mun_nome = col("MUNICIPIO")
    c_uf = col("UF")
    c_autuado = col("NOME_INFRATOR")
    c_cpfcnpj = col("CPF_CNPJ_INFRATOR")
    c_situacao = col("DES_STATUS_FORMULARIO")
    c_bioma = col("DS_BIOMAS_ATINGIDOS") or col("DES_BIOMA") or col("BIOMA")
    c_lat = col("NUM_LATITUDE_AUTO") or col("LATITUDE")
    c_lng = col("NUM_LONGITUDE_AUTO") or col("LONGITUDE")

    # O SIFISC publica ISO 8601 ("2026-01-02 12:02:27"). dayfirst=True aqui
    # era um bug duplo: falhava em ~43% e TROCAVA mes/dia silenciosamente
    # quando dia <= 12. format="ISO8601" e estrito e barato.
    df[c_dt] = pd.to_datetime(df[c_dt], errors="coerce", format="ISO8601")
    df = df.dropna(subset=[c_seq, c_dt])

    if desde is not None:
        antes = len(df)
        df = df[df[c_dt] >= desde]
        log.info("Filtro data_auto >= %s: %s → %s", desde, antes, len(df))

    # deduplica pelo seq_auto (a base pode ter linhas repetidas)
    df = df.drop_duplicates(subset=[c_seq])
    log.info("Após dedup: %s linhas únicas", len(df))

    linhas: list[dict] = []
    for _, r in df.iterrows():
        lat = safe_float(r[c_lat]) if c_lat else None
        lng = safe_float(r[c_lng]) if c_lng else None

        linhas.append(
            {
                "seq_auto": safe_int(r[c_seq]),
                "cd_auto": safe_str(r[c_cd]),
                "data_auto": r[c_dt].date().isoformat() if pd.notna(r[c_dt]) else None,
                "valor_auto": safe_float(r[c_val]) if c_val else None,
                "tipo_auto": safe_str(r[c_tipo]) if c_tipo else None,
                "tipo_multa": safe_str(r[c_multa]) if c_multa else None,
                "municipio_ibge": safe_str(r[c_mun_cod], 7) if c_mun_cod else None,
                "municipio_nome": safe_str(r[c_mun_nome]) if c_mun_nome else None,
                "uf": safe_str(r[c_uf], 2) if c_uf else None,
                "autuado_nome": safe_str(r[c_autuado]) if c_autuado else None,
                "autuado_cpfcnpj": safe_str(r[c_cpfcnpj]) if c_cpfcnpj else None,
                "situacao": safe_str(r[c_situacao]) if c_situacao else None,
                "bioma": safe_str(r[c_bioma]) if c_bioma else None,
                "geom": point_to_ewkt(lat, lng) if (lat is not None and lng is not None) else None,
            }
        )

    return linhas


def main() -> int:
    p = argparse.ArgumentParser(description="Ingestão de autos de infração do IBAMA")
    p.add_argument("--full", action="store_true", help="Reprocessa toda a base")
    p.add_argument("--delta", help="Filtra últimos N dias (ex.: 30d, 90d, 365d)")
    args = p.parse_args()

    # Limiar naive: o SIFISC publica DT_HORA_AUTO_INFRACAO em horário local
    # sem offset, e pd.to_datetime(dayfirst=True) devolve datetime64[ns] sem
    # timezone. Comparar com um datetime tz-aware levantava
    # `TypeError: Invalid comparison between dtype=datetime64[ns] and Timestamp`.
    # Uma defasagem de até 3h numa janela de 30-90 dias é irrelevante, e assim
    # data_auto é gravada exatamente como a fonte publicou.
    agora = datetime.now(timezone.utc).replace(tzinfo=None)

    desde: datetime | None = None
    if args.delta:
        if not args.delta.endswith("d"):
            raise SystemExit(f"--delta deve terminar em 'd' (ex.: 90d), recebido: {args.delta}")
        desde = agora - timedelta(days=int(args.delta[:-1]))
    elif not args.full:
        # default: últimos 90 dias
        desde = agora - timedelta(days=90)

    df = baixar_zip(IBAMA_URL)
    log.info("CSV carregado: %s linhas", len(df))

    linhas = normalizar(df, desde)
    log.info("Linhas normalizadas: %s", len(linhas))

    if not linhas:
        log.warning("Nada a inserir.")
        return 0

    total = upsert("auto_infracao_ibama", linhas, on_conflict="seq_auto")
    log.info("Upsert concluído: %s autos", total)
    return 0


if __name__ == "__main__":
    sys.exit(main())
