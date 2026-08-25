"""Ingestão da malha municipal do IBGE (API de Malhas v3 + Localidades v1).

Baixa o FeatureCollection do Brasil inteiro recortado por município na API de
Malhas v3 (SRID nativo 4674, SIRGAS 2000 — não reprojetar) e enriquece cada
polígono com nome, UF e região vindos da API de Localidades v1. Faz upsert em
municipio_ibge chaveado por codigo_ibge.

populacao fica None nesta carga; area_km2 também (será calculada depois via
SQL com st_area sobre a geometria já armazenada).

Uso:
  python scripts/ingest_ibge.py
  python scripts/ingest_ibge.py --qualidade minima --limite 50
  python scripts/ingest_ibge.py --qualidade maxima --dump malha_br.geojson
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
from shapely.geometry import MultiPolygon, shape
from tenacity import retry, stop_after_attempt, wait_exponential

sys.path.insert(0, str(Path(__file__).parent))
from utils.supabase_client import upsert
from utils.geo import geometry_to_ewkt, safe_str

load_dotenv()

logging.basicConfig(
    level=os.environ.get("LOG_LEVEL") or "INFO",
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
log = logging.getLogger("ingest_ibge")

MALHAS_URL = (
    os.environ.get("IBGE_MALHAS_URL")
    or "https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR"
)
LOCALIDADES_URL = (
    os.environ.get("IBGE_LOCALIDADES_URL")
    or "https://servicodados.ibge.gov.br/api/v1/localidades/municipios"
)

QUALIDADES = ("minima", "intermediaria", "maxima")


@retry(stop=stop_after_attempt(4), wait=wait_exponential(multiplier=2, min=2, max=60))
def baixar_malha(qualidade: str) -> dict:
    """Baixa a malha municipal do Brasil inteiro em GeoJSON.

    A resposta em qualidade intermediária tem dezenas de MB (~5.570
    municípios num único FeatureCollection). Mantemos stream=False pela
    simplicidade: o requests carrega o corpo inteiro em memória, o que é
    aceitável para esse volume; por isso o timeout generoso de 600 s.
    """
    params = {
        "formato": "application/vnd.geo+json",
        "intrarregiao": "municipio",
        "qualidade": qualidade,
    }
    log.info("Baixando malha municipal do IBGE (qualidade=%s)...", qualidade)
    resp = requests.get(MALHAS_URL, params=params, timeout=600)
    resp.raise_for_status()
    return resp.json()


@retry(stop=stop_after_attempt(4), wait=wait_exponential(multiplier=2, min=2, max=60))
def baixar_localidades() -> list[dict]:
    log.info("Baixando metadados de municípios (Localidades v1)...")
    resp = requests.get(LOCALIDADES_URL, timeout=120)
    resp.raise_for_status()
    return resp.json()


def montar_metadados(municipios: list[dict]) -> dict[str, tuple[str, str, str | None]]:
    """Monta dict código IBGE (7 dígitos) -> (nome, sigla UF, nome da região).

    A API de Localidades tem duas variantes de aninhamento: o caminho
    clássico microrregiao.mesorregiao.UF e o caminho por regiao-imediata
    .regiao-intermediaria.UF. Algumas entradas trazem só um dos dois, então
    tentamos ambos com .get() defensivo.
    """
    meta: dict[str, tuple[str, str, str | None]] = {}
    for m in municipios:
        codigo = safe_str(m.get("id"))
        nome = safe_str(m.get("nome"))
        if not codigo or not nome:
            continue
        codigo = codigo[:7]

        uf_obj = (
            ((m.get("microrregiao") or {}).get("mesorregiao") or {}).get("UF")
            or ((m.get("regiao-imediata") or {}).get("regiao-intermediaria") or {}).get("UF")
            or {}
        )
        sigla = safe_str(uf_obj.get("sigla"))
        regiao = safe_str((uf_obj.get("regiao") or {}).get("nome"))

        if not sigla:
            log.warning("Município %s (%s) sem UF nos metadados; ignorado no dict.", codigo, nome)
            continue

        meta[codigo] = (nome, sigla, regiao)

    log.info("Metadados montados para %s municípios.", len(meta))
    return meta


def normalizar(gj: dict, meta: dict[str, tuple[str, str, str | None]]) -> list[dict]:
    features = gj.get("features") or []
    log.info("Features retornadas na malha: %s", len(features))

    linhas: list[dict] = []
    descartadas = 0
    for feat in features:
        props = feat.get("properties") or {}
        geom = feat.get("geometry")
        if not geom:
            continue

        codigo = safe_str(props.get("codarea"))
        if not codigo or len(codigo) != 7:
            log.warning("Feature com codarea inválido (%r); descartada.", props.get("codarea"))
            descartadas += 1
            continue

        info = meta.get(codigo)
        if info is None:
            # municipio_ibge exige nome e uf NOT NULL (migração 0002); sem
            # metadado não há UF confiável, então descartamos em vez de
            # inserir lixo.
            log.warning("Feature %s sem metadado na API de Localidades; descartada.", codigo)
            descartadas += 1
            continue
        nome, uf, regiao = info

        # normaliza polígono para multipolígono se preciso (coluna é MultiPolygon)
        g = shape(geom)
        if g.geom_type == "Polygon":
            g = MultiPolygon([g])
        if g.geom_type != "MultiPolygon":
            log.warning("Feature %s com geometria %s; descartada.", codigo, g.geom_type)
            descartadas += 1
            continue

        linhas.append(
            {
                "codigo_ibge": codigo,
                "nome": nome,
                "uf": uf,
                "regiao": regiao,
                "populacao": None,
                "area_km2": None,  # calculada depois via SQL (st_area sobre geography)
                "geom": geometry_to_ewkt(g),
            }
        )

    if descartadas:
        log.warning("Total de features descartadas: %s", descartadas)
    return linhas


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--qualidade", choices=QUALIDADES, default="intermediaria")
    p.add_argument("--dump", help="Salva o GeoJSON bruto da malha em arquivo")
    p.add_argument("--limite", type=int, help="Ingere só as N primeiras features (teste barato)")
    args = p.parse_args()

    gj = baixar_malha(args.qualidade)

    if args.dump:
        Path(args.dump).write_text(json.dumps(gj), encoding="utf-8")
        log.info("GeoJSON salvo em %s", args.dump)

    if args.limite:
        gj = {**gj, "features": (gj.get("features") or [])[: args.limite]}
        log.info("Limitando ingestão às %s primeiras features.", args.limite)

    meta = montar_metadados(baixar_localidades())
    linhas = normalizar(gj, meta)
    log.info("Linhas normalizadas: %s", len(linhas))

    if not linhas:
        log.warning("Nada a inserir.")
        return 0

    total = upsert("municipio_ibge", linhas, on_conflict="codigo_ibge")
    log.info("Upsert concluído: %s municípios", total)
    return 0


if __name__ == "__main__":
    sys.exit(main())
