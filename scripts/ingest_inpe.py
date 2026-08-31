"""Ingestão de focos de calor do INPE.

Baixa o CSV do satélite de referência para o Brasil e faz upsert em
foco_calor. A deduplicação natural acontece via constraint uk (satelite,
data_hora, h3_res8) definida no schema.

O arquivo MENSAL fica cerca de um dia atrás do presente (medido em 26/08/2026
23h10 UTC: registro mais recente de 25/08 20h12). Como a regra FOCO_PROXIMO_TI
olha uma janela de 24h sobre data_hora, carga feita só pelo mensal entra velha
demais para a própria janela e não gera alerta de proximidade. Para o dado do
dia corrente existe o arquivo DIÁRIO, que é o que --dia baixa.

Uso:
  python scripts/ingest_inpe.py --dia hoje
  python scripts/ingest_inpe.py --dia 20260826
  python scripts/ingest_inpe.py --mes atual
  python scripts/ingest_inpe.py --mes 202608
  python scripts/ingest_inpe.py --ano 2026 --incremento 24h
"""

from __future__ import annotations

import argparse
import io
import logging
import os
import sys
import zipfile
from datetime import datetime, timezone, timedelta
from pathlib import Path

import h3
import pandas as pd
import requests
from dotenv import load_dotenv
from tenacity import retry, stop_after_attempt, wait_exponential

sys.path.insert(0, str(Path(__file__).parent))
from utils.supabase_client import rpc, upsert
from utils.geo import point_to_ewkt, safe_float, safe_int, safe_str

load_dotenv()

logging.basicConfig(
    level=os.environ.get("LOG_LEVEL") or "INFO",
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
log = logging.getLogger("ingest_inpe")

INPE_BASE = (
    os.environ.get("INPE_QUEIMADAS_BASE")
    or "https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv"
)


class ArquivoAindaNaoPublicado(Exception):
    """O arquivo diário do dia corrente ainda não existe no dataserver."""


@retry(stop=stop_after_attempt(4), wait=wait_exponential(multiplier=2, min=2, max=30))
def baixar_csv(url: str) -> pd.DataFrame:
    log.info("Baixando %s", url)
    resp = requests.get(url, timeout=180)
    # 404 no diário é estado normal logo depois da virada do dia UTC, não falha:
    # sobe como exceção própria para não gastar as quatro tentativas do retry.
    if resp.status_code == 404 and "/diario/" in url:
        raise ArquivoAindaNaoPublicado(url)
    resp.raise_for_status()

    conteudo = resp.content

    if url.endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(conteudo)) as z:
            nome_csv = next(n for n in z.namelist() if n.endswith(".csv"))
            with z.open(nome_csv) as f:
                return pd.read_csv(f, low_memory=False)

    return pd.read_csv(io.BytesIO(conteudo), low_memory=False)


def normalizar(df: pd.DataFrame, filtro_desde: datetime | None, satelites: list[str] | None,
               fonte: str | None = None) -> list[dict]:
    """Converte o DataFrame do INPE em linhas prontas para foco_calor.

    Colunas comuns do BDQueimadas (podem variar por ano):
      data_hora_gmt, satelite, pais, estado, municipio, bioma, latitude,
      longitude, frp
    """
    cols = {c.lower().strip(): c for c in df.columns}

    def col(*nomes: str) -> str | None:
        for n in nomes:
            if n in cols:
                return cols[n]
        return None

    c_data = col("data_hora_gmt", "datahora")
    c_sat = col("satelite")
    c_lat = col("latitude", "lat")
    c_lng = col("longitude", "lon", "lng")
    c_mun_id = col("municipio_id")   # código IBGE de 7 dígitos, presente no CSV atual
    c_bioma = col("bioma")

    if not all([c_data, c_sat, c_lat, c_lng]):
        raise RuntimeError(
            f"Colunas obrigatórias ausentes. Disponíveis: {list(df.columns)}"
        )

    df[c_data] = pd.to_datetime(df[c_data], errors="coerce", utc=True)
    df = df.dropna(subset=[c_data, c_lat, c_lng])

    if filtro_desde is not None:
        antes = len(df)
        df = df[df[c_data] >= filtro_desde]
        log.info("Filtro temporal >= %s: %s → %s registros", filtro_desde, antes, len(df))

    if satelites:
        antes = len(df)
        df = df[df[c_sat].isin(satelites)]
        log.info("Filtro de satélites %s: %s → %s registros", satelites, antes, len(df))

    # Dedup intra-lote pela chave (satelite, data_hora, h3_res8): dois pixels
    # adjacentes do mesmo satélite/timestamp caem com frequência na mesma
    # célula H3 res 8, e chave repetida no MESMO insert do PostgREST aborta
    # com "cannot affect row a second time" (o upsert só resolve conflitos
    # contra linhas já existentes na tabela).
    vistos: dict[tuple, dict] = {}
    processadas = 0
    for _, r in df.iterrows():
        lat = safe_float(r[c_lat])
        lng = safe_float(r[c_lng])
        if lat is None or lng is None:
            continue
        processadas += 1

        mun = None
        if c_mun_id:
            mun_int = safe_int(r[c_mun_id])
            if mun_int is not None and len(str(mun_int)) == 7:
                mun = str(mun_int)

        vistos.setdefault(
            (safe_str(r[c_sat]) or "DESCONHECIDO", r[c_data].isoformat(), h3.latlng_to_cell(lat, lng, 8)),
            {
                "data_hora": r[c_data].isoformat(),
                "satelite": safe_str(r[c_sat]) or "DESCONHECIDO",
                "geom": point_to_ewkt(lat, lng),
                # As builds PG17 do Supabase nao oferecem h3-pg; a celula H3
                # res 8 e calculada aqui e gravada como texto. h3.latlng_to_cell
                # recebe (lat, lng) nesta ordem — validado por roundtrip no T1.
                "h3_res8": h3.latlng_to_cell(lat, lng, 8),
                "municipio_ibge": mun,
                "uf": None,  # backfill via rpc enriquecer_focos (o CSV traz nome, não sigla)
                "bioma": safe_str(r[c_bioma]) if c_bioma else None,
                "fonte_arquivo": fonte,
            },
        )

    linhas = list(vistos.values())
    if processadas > len(linhas):
        log.info("Dedup intra-lote (satelite, data_hora, h3): %s linhas colapsadas", processadas - len(linhas))
    return linhas


def montar_url(dia: str | None, mes: str | None, ano: str | None) -> str:
    if dia:
        return f"{INPE_BASE}/diario/Brasil/focos_diario_br_{dia}.csv"
    if mes:
        return f"{INPE_BASE}/mensal/Brasil/focos_mensal_br_{mes}.csv"
    if ano:
        return f"{INPE_BASE}/anual/Brasil/focos_br_ref_{ano}.zip"
    raise ValueError("Informe --dia, --mes ou --ano")


def main() -> int:
    p = argparse.ArgumentParser(description="Ingestão de focos de calor do INPE")
    p.add_argument("--dia", help="YYYYMMDD, 'hoje' ou 'ontem' (arquivo diário)")
    p.add_argument("--mes", help="YYYYMM ou 'atual'")
    p.add_argument("--ano", help="YYYY")
    p.add_argument(
        "--incremento",
        help="Filtra apenas registros mais recentes que esta janela (ex.: 24h, 3h, 7d)",
    )
    p.add_argument(
        "--satelites",
        default=os.environ.get("INPE_SATELITES") or "AQUA_M-T",
        help="Lista separada por vírgula (default: satélite de referência AQUA_M-T). "
             "'todos' desliga o filtro — atenção: GOES-19 redetecta o mesmo fogo a "
             "cada 10 min e infla alertas.",
    )
    args = p.parse_args()

    agora = datetime.now(timezone.utc)

    dia = args.dia
    if dia == "hoje":
        dia = agora.strftime("%Y%m%d")
    elif dia == "ontem":
        dia = (agora - timedelta(days=1)).strftime("%Y%m%d")

    mes = args.mes
    if mes == "atual":
        mes = agora.strftime("%Y%m")

    url = montar_url(dia, mes, args.ano)
    try:
        df = baixar_csv(url)
    except ArquivoAindaNaoPublicado:
        log.warning("Arquivo diário ainda não publicado: %s. Nada a fazer.", url)
        return 0
    log.info("CSV carregado: %s linhas", len(df))

    filtro_desde: datetime | None = None
    if args.incremento:
        unidade = args.incremento[-1]
        valor = int(args.incremento[:-1])
        delta = {"h": timedelta(hours=valor), "d": timedelta(days=valor)}[unidade]
        filtro_desde = datetime.now(timezone.utc) - delta

    sats = None if args.satelites.strip().lower() == "todos" else [
        x.strip() for x in args.satelites.split(",") if x.strip()
    ]
    # Linhagem: o nome do arquivo baixado acompanha cada linha (0030 criou a
    # coluna; os alertas da 0031 a copiam para o gatilho como foco_fonte_arquivo).
    linhas = normalizar(df, filtro_desde, sats, fonte=url.rsplit("/", 1)[-1])
    log.info("Linhas normalizadas: %s", len(linhas))

    if not linhas:
        log.warning("Nada a inserir.")
        return 0

    total = upsert(
        "foco_calor",
        linhas,
        on_conflict="satelite,data_hora,h3_res8",
    )
    log.info("Upsert concluído: %s linhas", total)

    resultado = rpc("enriquecer_focos")
    log.info("Enriquecimento municipio/uf: %s", resultado)
    return 0


if __name__ == "__main__":
    sys.exit(main())
