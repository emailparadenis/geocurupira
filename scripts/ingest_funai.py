"""Ingestão de terras indígenas do GeoServer da FUNAI.

Consome o WFS em GeoJSON e faz upsert em area_protegida com tipo = 'TI'.
O typename correto pode variar. Verifique em:
  https://geoserver.funai.gov.br/geoserver/web/

Uso:
  python scripts/ingest_funai.py
  python scripts/ingest_funai.py --typename Funai:tis_poligonais
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
from pathlib import Path

import requests
from dotenv import load_dotenv
from shapely.geometry import shape
from tenacity import retry, stop_after_attempt, wait_exponential

sys.path.insert(0, str(Path(__file__).parent))
from utils.supabase_client import upsert
from utils.geo import geometry_to_ewkt, safe_float, safe_int, safe_str

load_dotenv()

logging.basicConfig(
    level=os.environ.get("LOG_LEVEL") or "INFO",
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
log = logging.getLogger("ingest_funai")

WFS_URL = os.environ.get("FUNAI_WFS_URL") or "https://geoserver.funai.gov.br/geoserver/wfs"
TYPENAME = os.environ.get("FUNAI_WFS_TYPENAME") or "Funai:tis_poligonais"


# O WAF na frente do GeoServer da FUNAI: (a) devolve 403 para o User-Agent
# default do python-requests; (b) devolve 403 para GetFeature SEM paginacao,
# com qualquer UA. Por isso o download e paginado (count + startIndex) com
# sortBy obrigatorio — o GeoServer exige ordenacao explicita para paginar
# ("Cannot do natural order without a primary key").
_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) guardiao-floresta/1.0 (reuso de dados abertos; Edital CGU 46/2026)"
}
PAGINA = int(os.environ.get("FUNAI_WFS_PAGINA") or "50")


@retry(stop=stop_after_attempt(4), wait=wait_exponential(multiplier=2, min=2, max=60))
def _baixar_pagina(url: str, typename: str, sort_by: str, start: int) -> dict:
    params = {
        "service": "WFS",
        "version": "2.0.0",  # exige typeNames no plural; o singular da 400
        "request": "GetFeature",
        "typeNames": typename,
        "outputFormat": "application/json",
        "srsName": "EPSG:4674",
        "sortBy": sort_by,
        "count": str(PAGINA),
        "startIndex": str(start),
    }
    resp = requests.get(url, params=params, headers=_HEADERS, timeout=300)
    resp.raise_for_status()
    return resp.json()


def baixar_wfs(url: str, typename: str, sort_by: str = "terrai_codigo") -> dict:
    log.info("Consultando WFS %s?typeNames=%s (paginas de %s)", url, typename, PAGINA)
    features: list[dict] = []
    start = 0
    total_esperado = None
    while True:
        gj = _baixar_pagina(url, typename, sort_by, start)
        lote = gj.get("features") or []
        if total_esperado is None:
            total_esperado = gj.get("numberMatched")
            log.info("numberMatched informado pelo servidor: %s", total_esperado)
        features.extend(lote)
        log.info("pagina startIndex=%s: %s features (acumulado %s)", start, len(lote), len(features))
        if len(lote) < PAGINA:
            break
        start += PAGINA
        if total_esperado and start > int(total_esperado) + PAGINA:
            log.warning("Guarda anti-loop: interrompendo em startIndex=%s", start)
            break
    return {"type": "FeatureCollection", "features": features, "numberMatched": total_esperado}


def normalizar(gj: dict) -> list[dict]:
    features = gj.get("features") or []
    log.info("Features retornadas: %s", len(features))

    linhas: list[dict] = []
    for feat in features:
        props = feat.get("properties") or {}
        geom = feat.get("geometry")
        if not geom:
            continue

        # nomes de campo variam entre versões do layer
        nome = (
            props.get("terrai_nome")
            or props.get("nome")
            or props.get("nome_ti")
            or props.get("terrai_nom")
        )
        fase = (
            props.get("fase_ti")
            or props.get("modalidade")
            or props.get("modalidade_ti")
            or props.get("fase")
        )
        etnia = (
            props.get("etnia_nome")
            or props.get("etnia")
            or props.get("etnias")
        )
        pop = (
            props.get("populacao")
            or props.get("populacao_ti")
        )
        area = (
            props.get("superficie_perimetro_ha")   # nome real no layer atual (2026)
            or props.get("superficie_hectare")
            or props.get("area_ha")
            or props.get("superficie")
        )

        # normaliza polígono para multipolígono; outros tipos (o WFS pode
        # devolver GeometryCollection) não cabem na coluna MultiPolygon
        g = shape(geom)
        if g.geom_type == "Polygon":
            from shapely.geometry import MultiPolygon
            g = MultiPolygon([g])
        elif g.geom_type != "MultiPolygon":
            log.warning("Geometria %s ignorada para %r", g.geom_type, nome)
            continue

        linhas.append(
            {
                "tipo": "TI",
                "codigo_fonte": safe_str(props.get("terrai_codigo")),
                "nome": safe_str(nome) or "TI sem nome",
                "fase": safe_str(fase),
                "esfera": "federal",
                "etnia": safe_str(etnia),
                "populacao_est": safe_int(pop),
                "area_km2": (safe_float(area) / 100.0) if safe_float(area) is not None else None,  # ha → km²
                "geom": geometry_to_ewkt(g),
                "fonte": "FUNAI GeoServer",
            }
        )

    return linhas


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--typename", default=TYPENAME)
    p.add_argument("--dump", help="Salva o GeoJSON bruto em arquivo")
    args = p.parse_args()

    gj = baixar_wfs(WFS_URL, args.typename)

    if args.dump:
        Path(args.dump).write_text(json.dumps(gj), encoding="utf-8")
        log.info("GeoJSON salvo em %s", args.dump)

    linhas = normalizar(gj)
    log.info("Linhas normalizadas: %s", len(linhas))

    # Dedup intra-lote pela chave (tipo, nome, fase): TIs homônimas na mesma
    # fase (ou o fallback "TI sem nome") no MESMO insert do PostgREST abortam
    # com "cannot affect row a second time". Mantém a primeira ocorrência.
    vistos: dict[tuple, dict] = {}
    for linha in linhas:
        vistos.setdefault((linha["tipo"], linha["nome"], linha["fase"]), linha)
    if len(vistos) < len(linhas):
        log.warning(
            "Dedup intra-lote (tipo, nome, fase): %s linhas colapsadas — "
            "considere capturar terrai_codigo como chave natural",
            len(linhas) - len(vistos),
        )
    linhas = list(vistos.values())

    if not linhas:
        log.warning("Nada a inserir.")
        return 0

    total = upsert("area_protegida", linhas, on_conflict="tipo,nome,fase")
    log.info("Upsert concluído: %s TIs", total)
    return 0


if __name__ == "__main__":
    sys.exit(main())
