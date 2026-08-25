"""Utilidades geoespaciais.

Converte lat/lng em WKT/EWKT no SRID 4674. Converte GeoDataFrames em payloads
prontos para o PostgREST.
"""

from typing import Any

from shapely.geometry import Point, shape
from shapely.geometry.base import BaseGeometry


SRID = 4674  # SIRGAS 2000


def point_to_ewkt(lat: float, lng: float) -> str:
    """Ponto em EWKT no SRID SIRGAS 2000."""
    return f"SRID={SRID};POINT({lng} {lat})"


def geometry_to_ewkt(geom: BaseGeometry | dict) -> str:
    """Aceita shapely geometry ou GeoJSON dict, retorna EWKT."""
    if isinstance(geom, dict):
        geom = shape(geom)
    return f"SRID={SRID};{geom.wkt}"


def safe_float(v: Any) -> float | None:
    """Converte para float aceitando notação decimal brasileira.

    O SIFISC do IBAMA publica `-3,123456` e `1.500,00`; o INPE publica
    `-3.123456`. Sem isso, `float("-3,123456")` levantava ValueError e o
    valor virava None silenciosamente — o que zerava 100% das coordenadas
    e dos valores de multa dos autos de infração.

    Heurística: se houver vírgula e ponto, o ponto é separador de milhar;
    se houver só vírgula, ela é o separador decimal. Entradas com apenas
    ponto (INPE) passam intactas.
    """
    if isinstance(v, str):
        s = v.strip()
        if not s:
            return None
        if "," in s:
            if "." in s:
                s = s.replace(".", "")
            s = s.replace(",", ".")
        v = s
    try:
        f = float(v)
        return f if f == f else None  # nan-safe
    except (TypeError, ValueError):
        return None


def safe_int(v: Any) -> int | None:
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return None


def safe_str(v: Any, max_len: int | None = None) -> str | None:
    if v is None:
        return None
    s = str(v).strip()
    if not s or s.lower() in {"nan", "none", "null"}:
        return None
    return s[:max_len] if max_len else s
