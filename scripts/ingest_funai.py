"""Ingestão de terras indígenas — cascata de fontes com diagnóstico.

Plano A: GeoServer da FUNAI (WFS paginado, com retry e diagnóstico detalhado).
Plano B: Fonte alternativa via dados.gov.br (GeoJSON estático da FUNAI).
Plano C: Cache local (último GeoJSON bem-sucedido salvo em disco).

A cascata tenta A, B, C nessa ordem. Se nenhuma fonte retorna dados, o
script encerra com exit 0 e emite um resumo-diagnóstico legível no log do
GitHub Actions, evitando status "failure" para indisponibilidade externa.

Uso:
  python scripts/ingest_funai.py
  python scripts/ingest_funai.py --typename Funai:tis_poligonais
  python scripts/ingest_funai.py --skip-cache          # ignora cache local
  python scripts/ingest_funai.py --force-source cache   # força fonte específica
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import NamedTuple

import requests
from dotenv import load_dotenv
from shapely.geometry import shape, MultiPolygon
from tenacity import (
    retry,
    stop_after_attempt,
    wait_exponential,
    retry_if_exception_type,
    before_sleep_log,
)

sys.path.insert(0, str(Path(__file__).parent))
from utils.supabase_client import upsert
from utils.geo import geometry_to_ewkt, safe_float, safe_int, safe_str

load_dotenv()

logging.basicConfig(
    level=os.environ.get("LOG_LEVEL") or "INFO",
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
log = logging.getLogger("ingest_funai")

# ---------------------------------------------------------------------------
# Configuração
# ---------------------------------------------------------------------------
WFS_URL = os.environ.get("FUNAI_WFS_URL") or "https://geoserver.funai.gov.br/geoserver/wfs"
TYPENAME = os.environ.get("FUNAI_WFS_TYPENAME") or "Funai:tis_poligonais"

# Fonte alternativa: INFRASA (Infraestrutura Nacional de Dados Espaciais),
# mantida pelo governo federal, publica TIs via ArcGIS REST com GeoJSON nativo.
# Servidor independente do GeoServer FUNAI.
INFRASA_URL = os.environ.get("FUNAI_INFRASA_URL") or (
    "https://geo.infrasa.gov.br/server/rest/services/"
    "Terras_Ind%C3%ADgenas/MapServer/0/query"
)
INFRASA_PAGE_SIZE = 2000  # MaxRecordCount do serviço

# Typenames alternativos para tentar caso o principal retorne erro.
# O GeoServer da FUNAI já renomeou o layer no passado.
TYPENAMES_ALTERNATIVOS = [
    "Funai:tis_poligonais",
    "Funai:ti_poligonais",
    "Funai:terras_indigenas",
    "Funai:indigenas_terras_indigenas",
]

# Diretório de cache persistente (dentro do repo, no .gitignore).
CACHE_DIR = Path(os.environ.get("FUNAI_CACHE_DIR") or Path(__file__).parent / ".cache")
CACHE_FILE = CACHE_DIR / "funai_tis_ultimo.geojson"
CACHE_META = CACHE_DIR / "funai_tis_ultimo.meta.json"

# Headers para contornar o WAF da FUNAI.
_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "guardiao-floresta/1.0 (reuso de dados abertos; Edital CGU 46/2026)"
    )
}
PAGINA = int(os.environ.get("FUNAI_WFS_PAGINA") or "50")

# Limite mínimo de features para aceitar um resultado como válido.
MIN_FEATURES = int(os.environ.get("FUNAI_MIN_FEATURES") or "100")


# ---------------------------------------------------------------------------
# Estrutura de resultado de fonte
# ---------------------------------------------------------------------------
class FonteResultado(NamedTuple):
    geojson: dict | None
    fonte_nome: str
    erro: str | None
    diagnostico: dict  # informações para o log


# ---------------------------------------------------------------------------
# PLANO A: GeoServer FUNAI (WFS)
# ---------------------------------------------------------------------------
@retry(
    stop=stop_after_attempt(4),
    wait=wait_exponential(multiplier=2, min=2, max=60),
    retry=retry_if_exception_type((requests.ConnectionError, requests.Timeout)),
    before_sleep=before_sleep_log(log, logging.WARNING),
    reraise=True,
)
def _baixar_pagina(url: str, typename: str, sort_by: str, start: int) -> dict:
    params = {
        "service": "WFS",
        "version": "2.0.0",
        "request": "GetFeature",
        "typeNames": typename,
        "outputFormat": "application/json",
        "srsName": "EPSG:4674",
        "sortBy": sort_by,
        "count": str(PAGINA),
        "startIndex": str(start),
    }
    resp = requests.get(url, params=params, headers=_HEADERS, timeout=120)
    resp.raise_for_status()
    return resp.json()


def _testar_capabilities(url: str) -> dict:
    """Faz GetCapabilities para diagnosticar o GeoServer."""
    diag: dict = {"capabilities_ok": False, "typenames_disponiveis": []}
    try:
        resp = requests.get(
            url,
            params={"service": "WFS", "request": "GetCapabilities"},
            headers=_HEADERS,
            timeout=60,
        )
        diag["capabilities_http"] = resp.status_code
        if resp.status_code == 200:
            diag["capabilities_ok"] = True
            # Busca rápida por typenames no XML (sem dependência de lxml).
            import re
            nomes = re.findall(r'<Name>(Funai:[^<]+)</Name>', resp.text)
            diag["typenames_disponiveis"] = sorted(set(nomes))
    except requests.RequestException as e:
        diag["capabilities_erro"] = f"{type(e).__name__}: {e}"
    return diag


def baixar_wfs(url: str, typename: str, sort_by: str = "terrai_codigo") -> FonteResultado:
    """Plano A: tenta o WFS com o typename principal e, se falhar, alterna."""
    typenames_a_tentar = [typename]
    for alt in TYPENAMES_ALTERNATIVOS:
        if alt != typename and alt not in typenames_a_tentar:
            typenames_a_tentar.append(alt)

    diag: dict = {"url": url, "typenames_tentados": []}

    for tn in typenames_a_tentar:
        log.info("[Plano A] Tentando WFS com typename=%s", tn)
        diag["typenames_tentados"].append(tn)
        try:
            features: list[dict] = []
            start = 0
            total_esperado = None
            while True:
                gj = _baixar_pagina(url, tn, sort_by, start)
                lote = gj.get("features") or []
                if total_esperado is None:
                    total_esperado = gj.get("numberMatched")
                    log.info("numberMatched: %s", total_esperado)
                features.extend(lote)
                log.info(
                    "pagina startIndex=%s: %s features (acumulado %s)",
                    start, len(lote), len(features),
                )
                if len(lote) < PAGINA:
                    break
                start += PAGINA
                if total_esperado and start > int(total_esperado) + PAGINA:
                    log.warning("Guarda anti-loop: parando em startIndex=%s", start)
                    break

            if len(features) >= MIN_FEATURES:
                diag["typename_sucesso"] = tn
                diag["features"] = len(features)
                return FonteResultado(
                    geojson={"type": "FeatureCollection", "features": features,
                             "numberMatched": total_esperado},
                    fonte_nome=f"FUNAI GeoServer (WFS {tn})",
                    erro=None,
                    diagnostico=diag,
                )
            else:
                log.warning(
                    "WFS retornou %s features (minimo %s) — typename pode estar errado",
                    len(features), MIN_FEATURES,
                )
                diag[f"features_{tn}"] = len(features)

        except requests.HTTPError as e:
            status = e.response.status_code if e.response is not None else "?"
            corpo = (e.response.text[:300] if e.response is not None else "")
            log.warning("[Plano A] HTTP %s para typename=%s: %s", status, tn, corpo)
            diag[f"http_erro_{tn}"] = f"{status}: {corpo[:200]}"
        except requests.ConnectionError as e:
            log.warning("[Plano A] Conexão recusada para %s: %s", url, e)
            diag["conexao_erro"] = str(e)[:200]
            break  # Se não conecta, não adianta tentar outros typenames.
        except requests.Timeout as e:
            log.warning("[Plano A] Timeout para %s: %s", url, e)
            diag["timeout_erro"] = str(e)[:200]
            break
        except Exception as e:
            log.warning("[Plano A] Erro inesperado para typename=%s: %s", tn, e)
            diag[f"erro_{tn}"] = f"{type(e).__name__}: {e}"

    # Se nenhum typename funcionou, tenta GetCapabilities para diagnóstico.
    log.info("[Plano A] Nenhum typename funcionou — rodando GetCapabilities para diagnóstico")
    diag.update(_testar_capabilities(url))

    resumo = "GeoServer FUNAI indisponível ou typename alterado"
    if diag.get("typenames_disponiveis"):
        resumo += f". Typenames encontrados: {diag['typenames_disponiveis']}"

    return FonteResultado(geojson=None, fonte_nome="FUNAI GeoServer", erro=resumo, diagnostico=diag)


# ---------------------------------------------------------------------------
# PLANO B: INFRASA ArcGIS REST (servidor independente do GeoServer FUNAI)
# ---------------------------------------------------------------------------
def _baixar_pagina_arcgis(base_url: str, offset: int, page_size: int) -> dict:
    """Baixa uma página do ArcGIS REST em GeoJSON."""
    params = {
        "where": "1=1",
        "outFields": "*",
        "outSR": "4674",
        "f": "geojson",
        "resultOffset": str(offset),
        "resultRecordCount": str(page_size),
    }
    resp = requests.get(base_url, params=params, headers=_HEADERS, timeout=120)
    resp.raise_for_status()
    return resp.json()


def baixar_alternativa(url: str) -> FonteResultado:
    """Plano B: ArcGIS REST do INFRASA, paginado."""
    diag: dict = {"url": url}
    log.info("[Plano B] Tentando INFRASA ArcGIS REST: %s", url)

    try:
        features: list[dict] = []
        offset = 0
        while True:
            gj = _baixar_pagina_arcgis(url, offset, INFRASA_PAGE_SIZE)
            lote = gj.get("features") or []
            features.extend(lote)
            log.info(
                "[Plano B] offset=%s: %s features (acumulado %s)",
                offset, len(lote), len(features),
            )
            # ArcGIS indica que há mais registros com exceededTransferLimit.
            if gj.get("exceededTransferLimit") or len(lote) >= INFRASA_PAGE_SIZE:
                offset += len(lote)
            else:
                break
            # Guarda anti-loop.
            if offset > 50_000:
                log.warning("[Plano B] Guarda anti-loop: parando em offset=%s", offset)
                break

        diag["features"] = len(features)

        if len(features) < MIN_FEATURES:
            log.warning("[Plano B] Apenas %s features (minimo %s)", len(features), MIN_FEATURES)
            return FonteResultado(
                geojson=None,
                fonte_nome="INFRASA ArcGIS REST",
                erro=f"Poucas features: {len(features)}",
                diagnostico=diag,
            )

        log.info("[Plano B] Obtidas %s features do INFRASA", len(features))
        result_gj = {"type": "FeatureCollection", "features": features}
        return FonteResultado(geojson=result_gj, fonte_nome="INFRASA ArcGIS REST", erro=None, diagnostico=diag)

    except requests.HTTPError as e:
        status = e.response.status_code if e.response is not None else "?"
        log.warning("[Plano B] HTTP %s: %s", status, url)
        diag["erro"] = f"HTTP {status}"
    except requests.RequestException as e:
        log.warning("[Plano B] Erro de rede: %s", e)
        diag["erro"] = f"{type(e).__name__}: {e}"
    except json.JSONDecodeError as e:
        log.warning("[Plano B] Resposta não é JSON válido: %s", e)
        diag["erro"] = f"JSON inválido: {e}"
    except Exception as e:
        log.warning("[Plano B] Erro inesperado: %s", e)
        diag["erro"] = f"{type(e).__name__}: {e}"

    return FonteResultado(geojson=None, fonte_nome="INFRASA ArcGIS REST", erro=diag.get("erro", "desconhecido"), diagnostico=diag)


# ---------------------------------------------------------------------------
# PLANO C: Cache local
# ---------------------------------------------------------------------------
def salvar_cache(gj: dict, fonte: str) -> None:
    """Salva GeoJSON e metadados no cache local."""
    try:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        CACHE_FILE.write_text(json.dumps(gj, ensure_ascii=False), encoding="utf-8")
        meta = {
            "salvo_em": datetime.now(timezone.utc).isoformat(),
            "fonte": fonte,
            "features": len(gj.get("features") or []),
        }
        CACHE_META.write_text(json.dumps(meta, indent=2), encoding="utf-8")
        log.info("[Cache] Salvo: %s features de '%s'", meta["features"], fonte)
    except OSError as e:
        log.warning("[Cache] Falha ao salvar: %s", e)


def carregar_cache() -> FonteResultado:
    """Plano C: carrega último GeoJSON do cache local."""
    diag: dict = {"cache_file": str(CACHE_FILE)}

    if not CACHE_FILE.exists():
        log.info("[Plano C] Arquivo de cache não encontrado")
        diag["erro"] = "cache inexistente"
        return FonteResultado(geojson=None, fonte_nome="cache local", erro=diag["erro"], diagnostico=diag)

    try:
        meta = {}
        if CACHE_META.exists():
            meta = json.loads(CACHE_META.read_text(encoding="utf-8"))
        diag["meta"] = meta

        gj = json.loads(CACHE_FILE.read_text(encoding="utf-8"))
        n_features = len(gj.get("features") or [])
        diag["features"] = n_features

        salvo_em = meta.get("salvo_em", "desconhecido")
        log.info("[Plano C] Cache carregado: %s features, salvo em %s", n_features, salvo_em)

        if n_features < MIN_FEATURES:
            log.warning("[Plano C] Cache com apenas %s features (minimo %s)", n_features, MIN_FEATURES)
            return FonteResultado(
                geojson=None,
                fonte_nome="cache local",
                erro=f"Cache com poucas features: {n_features}",
                diagnostico=diag,
            )

        return FonteResultado(
            geojson=gj,
            fonte_nome=f"cache local (salvo em {salvo_em})",
            erro=None,
            diagnostico=diag,
        )
    except (json.JSONDecodeError, OSError) as e:
        log.warning("[Plano C] Cache corrompido: %s", e)
        diag["erro"] = f"{type(e).__name__}: {e}"
        return FonteResultado(geojson=None, fonte_nome="cache local", erro=diag["erro"], diagnostico=diag)


# ---------------------------------------------------------------------------
# Normalização (preservada do original, com import movido para o topo)
# ---------------------------------------------------------------------------
def normalizar(gj: dict) -> list[dict]:
    features = gj.get("features") or []
    log.info("Features retornadas: %s", len(features))

    linhas: list[dict] = []
    for feat in features:
        props = feat.get("properties") or {}
        geom = feat.get("geometry")
        if not geom:
            continue

        # Nomes de campo variam entre GeoServer FUNAI, INFRASA e versões do layer.
        # A ordem dos gets reflete prioridade: nome canônico primeiro, alias depois.
        nome = (
            props.get("terrai_nome")
            or props.get("nome")
            or props.get("nome_ti")
            or props.get("terrai_nom")
            or props.get("NOME")         # INFRASA ArcGIS usa maiúsculas
            or props.get("NOME_TI")
        )
        fase = (
            props.get("fase_ti")
            or props.get("modalidade")
            or props.get("modalidade_ti")
            or props.get("fase")
            or props.get("FASE_TI")
            or props.get("MODALIDADE")
        )
        etnia = (
            props.get("etnia_nome")
            or props.get("etnia")
            or props.get("etnias")
            or props.get("ETNIA_NOME")
            or props.get("ETNIAS")
        )
        pop = (
            props.get("populacao")
            or props.get("populacao_ti")
            or props.get("POPULACAO")
        )
        area = (
            props.get("superficie_perimetro_ha")
            or props.get("superficie_hectare")
            or props.get("area_ha")
            or props.get("superficie")
            or props.get("SUPERFICIE")
            or props.get("AREA_HA")
        )

        g = shape(geom)
        if g.geom_type == "Polygon":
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
                "area_km2": (safe_float(area) / 100.0) if safe_float(area) is not None else None,
                "geom": geometry_to_ewkt(g),
                "fonte": "FUNAI GeoServer",
            }
        )

    return linhas


# ---------------------------------------------------------------------------
# Deduplicação
# ---------------------------------------------------------------------------
def deduplicar(linhas: list[dict]) -> list[dict]:
    vistos: dict[tuple, dict] = {}
    for linha in linhas:
        vistos.setdefault((linha["tipo"], linha["nome"], linha["fase"]), linha)
    if len(vistos) < len(linhas):
        log.warning(
            "Dedup intra-lote (tipo, nome, fase): %s linhas colapsadas",
            len(linhas) - len(vistos),
        )
    return list(vistos.values())


# ---------------------------------------------------------------------------
# Resumo-diagnóstico para o log do Actions
# ---------------------------------------------------------------------------
def _imprimir_diagnostico(resultados: list[FonteResultado]) -> None:
    log.info("=" * 60)
    log.info("DIAGNÓSTICO DA INGESTÃO FUNAI")
    log.info("=" * 60)
    for r in resultados:
        status = "OK" if r.geojson else "FALHA"
        log.info("  [%s] %s", status, r.fonte_nome)
        if r.erro:
            log.info("         Erro: %s", r.erro)
        for k, v in r.diagnostico.items():
            if k not in ("url",):
                log.info("         %s: %s", k, v)
    log.info("=" * 60)


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main() -> int:
    p = argparse.ArgumentParser(description="Ingestão de TIs da FUNAI — cascata A/B/C")
    p.add_argument("--typename", default=TYPENAME)
    p.add_argument("--dump", help="Salva o GeoJSON bruto em arquivo")
    p.add_argument("--skip-cache", action="store_true", help="Não usa cache como fallback")
    p.add_argument(
        "--force-source",
        choices=["wfs", "alt", "cache"],
        help="Força uma fonte específica (pula a cascata)",
    )
    args = p.parse_args()

    resultados: list[FonteResultado] = []
    gj: dict | None = None
    fonte_usada: str = ""

    t0 = time.monotonic()

    # -- Cascata de fontes --------------------------------------------------

    if args.force_source == "wfs" or args.force_source is None:
        resultado_a = baixar_wfs(WFS_URL, args.typename)
        resultados.append(resultado_a)
        if resultado_a.geojson:
            gj = resultado_a.geojson
            fonte_usada = resultado_a.fonte_nome

    if gj is None and (args.force_source == "alt" or args.force_source is None):
        resultado_b = baixar_alternativa(INFRASA_URL)
        resultados.append(resultado_b)
        if resultado_b.geojson:
            gj = resultado_b.geojson
            fonte_usada = resultado_b.fonte_nome

    if gj is None and not args.skip_cache and (args.force_source == "cache" or args.force_source is None):
        resultado_c = carregar_cache()
        resultados.append(resultado_c)
        if resultado_c.geojson:
            gj = resultado_c.geojson
            fonte_usada = resultado_c.fonte_nome

    elapsed = time.monotonic() - t0

    # -- Diagnóstico --------------------------------------------------------
    _imprimir_diagnostico(resultados)

    if gj is None:
        log.warning(
            "Nenhuma fonte retornou dados válidos (%.1fs). "
            "Os dados de TI no banco permanecem inalterados. "
            "Verifique o GeoServer FUNAI manualmente em: %s",
            elapsed, WFS_URL,
        )
        # exit 0: a indisponibilidade de fonte externa não é uma falha
        # do pipeline. O workflow fica verde, mas o log registra o problema.
        # Para forçar falha em indisponibilidade, defina FUNAI_FAIL_ON_EMPTY=1.
        if os.environ.get("FUNAI_FAIL_ON_EMPTY") == "1":
            log.error("FUNAI_FAIL_ON_EMPTY=1: encerrando com exit 1")
            return 1
        return 0

    log.info("Fonte utilizada: %s (%.1fs)", fonte_usada, elapsed)

    # -- Dump opcional ------------------------------------------------------
    if args.dump:
        Path(args.dump).write_text(json.dumps(gj), encoding="utf-8")
        log.info("GeoJSON salvo em %s", args.dump)

    # -- Normalização e dedup -----------------------------------------------
    linhas = normalizar(gj)
    log.info("Linhas normalizadas: %s", len(linhas))

    linhas = deduplicar(linhas)

    if not linhas:
        log.warning("Nada a inserir após normalização.")
        return 0

    # -- Upsert no Supabase -------------------------------------------------
    total = upsert("area_protegida", linhas, on_conflict="tipo,nome,fase")
    log.info("Upsert concluído: %s TIs (fonte: %s)", total, fonte_usada)

    # -- Salvar cache para futuros Planos C ---------------------------------
    salvar_cache(gj, fonte_usada)

    return 0


if __name__ == "__main__":
    sys.exit(main())
