"""Client leve para PostgREST do Supabase.

Padrão adaptado do pipeline Dados_Abertos_AM: upsert em lotes de 500 linhas
com backoff exponencial via tenacity. Evita dependência do supabase-py oficial,
que traz overhead desnecessário para uso batch.

As variáveis de ambiente são lidas sob demanda, não no import. A versão
anterior lia `os.environ["SUPABASE_URL"]` em nível de módulo, e os três
scripts de ingestão fazem `from utils.supabase_client import upsert` ANTES
de chamar `load_dotenv()` — o import estourava KeyError mesmo com um .env
válido, quebrando toda execução local.
"""

from __future__ import annotations

import os
import logging
from typing import Iterable, Any

import requests
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type

log = logging.getLogger(__name__)


def _env(nome: str, default: str | None = None) -> str:
    """Lê variável de ambiente tratando string vazia como ausente.

    O GitHub Actions injeta `""` para secrets não cadastrados, e não a
    ausência da variável. `os.environ.get(nome, default)` devolveria a string
    vazia; o `or` abaixo cai no default corretamente.
    """
    valor = os.environ.get(nome) or default
    if not valor:
        raise RuntimeError(f"Variável de ambiente obrigatória ausente ou vazia: {nome}")
    return valor


def _base_url() -> str:
    return _env("SUPABASE_URL").rstrip("/")


def _service_key() -> str:
    # Prefere a chave com escopo (sb_secret_...); cai para a service_role
    # legada enquanto a rotação (BLOQUEIOS #6/#8 do Sprint 05) não terminar.
    return os.environ.get("SUPABASE_SECRET_KEY") or _env("SUPABASE_SERVICE_ROLE_KEY")


def _batch_size() -> int:
    return int(_env("BATCH_SIZE", "500"))


def _schema() -> str:
    """Schema do PostgREST. O projeto vive no schema dedicado `guardiao`
    (banco compartilhado com outro app); o PostgREST seleciona schema
    nao-default via headers Accept-Profile (leitura) e Content-Profile
    (escrita/RPC)."""
    return os.environ.get("SUPABASE_SCHEMA") or "guardiao"


def _headers(prefer: str | None = None) -> dict[str, str]:
    key = _service_key()
    schema = _schema()
    h = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "Accept-Profile": schema,
        "Content-Profile": schema,
    }
    if prefer:
        h["Prefer"] = prefer
    return h


@retry(
    stop=stop_after_attempt(5),
    wait=wait_exponential(multiplier=2, min=2, max=30),
    retry=retry_if_exception_type(requests.RequestException),
    reraise=True,
)
def _post(url: str, payload: list[dict], headers: dict) -> None:
    resp = requests.post(url, json=payload, headers=headers, timeout=60)
    if resp.status_code >= 400:
        log.error("PostgREST erro %s: %s", resp.status_code, resp.text[:500])
        resp.raise_for_status()


def upsert(table: str, rows: Iterable[dict[str, Any]], on_conflict: str | None = None) -> int:
    """Faz upsert em lotes. Retorna o total de linhas ENVIADAS.

    Atenção: com `Prefer: return=minimal` o PostgREST não informa quantas
    linhas foram de fato inseridas ou atualizadas. Para validar carga, conte
    no banco (`select count(*) from ...`), não por este retorno.
    """
    url = f"{_base_url()}/rest/v1/{table}"
    prefer = "return=minimal"
    if on_conflict:
        url += f"?on_conflict={on_conflict}"
        prefer = "return=minimal,resolution=merge-duplicates"
    headers = _headers(prefer)

    lote_max = _batch_size()
    total = 0
    lote: list[dict] = []

    for row in rows:
        lote.append(row)
        if len(lote) >= lote_max:
            _post(url, lote, headers)
            total += len(lote)
            log.info("upsert %s: %s linhas enviadas (total %s)", table, len(lote), total)
            lote = []

    if lote:
        _post(url, lote, headers)
        total += len(lote)
        log.info("upsert %s: %s linhas finais (total %s)", table, len(lote), total)

    return total


def rpc(function_name: str, params: dict | None = None) -> Any:
    """Chama uma função SQL exposta via PostgREST.

    Não usa `Prefer: return=minimal`: com ele o PostgREST responde 204 sem
    corpo e o retorno da função — as contagens de alertas, no caso de
    executar_todas_regras — era descartado silenciosamente.
    """
    url = f"{_base_url()}/rest/v1/rpc/{function_name}"
    resp = requests.post(url, json=params or {}, headers=_headers(), timeout=120)
    resp.raise_for_status()
    return resp.json() if resp.text else None
