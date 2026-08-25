"""
Bloco D, item 8 (parte de API) — orçamento de payload do primeiro carregamento.

Reaproveita o critério da Fase 5 da Sprint 4 e acrescenta os endpoints criados
nos Blocos A e C. Mede bytes COMPRIMIDOS no fio (gzip), que é o que a conexão
3G de fato carrega — não o tamanho do JSON descomprimido.

Execução:
    python scripts/testes/teste_payload_api.py
"""

from __future__ import annotations

import os
import sys
import time

import requests
from dotenv import load_dotenv

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
load_dotenv()

BASE = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1"
ANON = os.environ["SUPABASE_ANON_KEY"]
H = {
    "apikey": ANON,
    "Authorization": f"Bearer {ANON}",
    "Accept-Profile": "guardiao",
    "Accept-Encoding": "gzip",
}

# Orçamento total do primeiro carregamento, só de API: 700 KB.
# O orçamento cheio da página (1,5 MB) inclui ainda JS e tiles do mapa.
ORCAMENTO_KB = 700

# Cada linha: rótulo, caminho, se entra no primeiro carregamento.
CHAMADAS = [
    ("alertas (lista, 100 linhas)",
     "/alerta_gerado?select=id,tipo,prioridade,gatilho,geom,municipio_ibge,uf,criado_em"
     "&order=criado_em.desc&limit=100", True),
    ("terras indígenas (polígonos simplificados)",
     "/vw_tis_mapa?select=id,nome,fase,etnia,area_km2,geojson", True),
    ("UFs com alerta", "/vw_ufs_alertas?select=uf,alertas&order=uf.asc", True),
    ("último foco (freshness)",
     "/foco_calor?select=data_hora&order=data_hora.desc&limit=1", True),
    ("KPI série histórica (novo, Bloco C)", "/vw_kpi_serie?select=*", True),
    ("série mensal 13 meses (novo, Bloco C)",
     "/mv_serie_focos_mensal?select=mes,focos,focos_em_ti&order=mes.asc", True),
    ("cobertura da regra (novo, parecer F)", "/vw_kpi_cobertura?select=*", True),
    ("estado do envio de email (novo, parecer F)", "/vw_estado_envio?select=*", True),
    ("municípios (só os dos alertas visíveis)",
     "/municipio_ibge?select=codigo_ibge,nome,uf&limit=100", True),
    # Fora do primeiro carregamento: só ao abrir o formulário de cadastro.
    ("busca de município (digitação no cadastro)",
     "/municipio_ibge?select=codigo_ibge,nome,uf&nome=ilike.*manau*&limit=20&order=nome.asc", False),
]


def medir(caminho: str) -> tuple[int, int, int]:
    """Devolve (status, bytes comprimidos no fio, milissegundos)."""
    t0 = time.time()
    r = requests.get(f"{BASE}{caminho}", headers=H, timeout=60, stream=True)
    bruto = sum(len(c) for c in r.raw.stream(65536, decode_content=False))
    return r.status_code, bruto, int((time.time() - t0) * 1000)


print(f"{'Chamada':<48} {'HTTP':<6} {'KB (gzip)':>10} {'ms':>7}  1º carregamento")
print("-" * 92)

total_primeiro = 0
falhas = []
for rotulo, caminho, primeiro in CHAMADAS:
    status, bytes_fio, ms = medir(caminho)
    kb = bytes_fio / 1024
    if primeiro:
        total_primeiro += bytes_fio
    if status != 200:
        falhas.append((rotulo, status))
    marca = "sim" if primeiro else "não (sob demanda)"
    print(f"{rotulo[:47]:<48} {status:<6} {kb:>10.1f} {ms:>7}  {marca}")

total_kb = total_primeiro / 1024
print("-" * 92)
print(f"{'TOTAL do primeiro carregamento (API)':<48} {'':<6} {total_kb:>10.1f}")
print(f"{'Orçamento':<48} {'':<6} {ORCAMENTO_KB:>10.1f}")

folga = ORCAMENTO_KB - total_kb
print(f"\n{'DENTRO DO ORÇAMENTO' if folga >= 0 else 'ESTOUROU O ORÇAMENTO'}: "
      f"folga de {folga:.1f} KB ({folga / ORCAMENTO_KB * 100:.0f}%)")

if falhas:
    print("\nCHAMADAS COM PROBLEMA:")
    for rotulo, status in falhas:
        print(f"  {rotulo}: HTTP {status}")

sys.exit(1 if (falhas or folga < 0) else 0)
