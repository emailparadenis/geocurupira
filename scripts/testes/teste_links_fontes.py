"""
Bloco D, item 7 — verificação dos links de fonte citados no painel.

Critério do prompt: "abriu ou não" NÃO é suficiente. Para cada link
registramos o código HTTP final, a cadeia de redirecionamento e o tempo,
em user-agent de desktop e de celular (sites de governo às vezes servem
resposta diferente, ou bloqueiam, conforme o UA).

Execução:
    python scripts/testes/teste_links_fontes.py
"""

from __future__ import annotations

import sys

import requests

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

UA_DESKTOP = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/128.0 Safari/537.36"
)
UA_MOBILE = (
    "Mozilla/5.0 (Linux; Android 13; moto g22) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/128.0 Mobile Safari/537.36"
)

# Todo link que o painel exibe ou pretende exibir, com o rótulo pelo qual
# o usuário o encontra na tela.
LINKS = [
    ("INPE — Programa Queimadas (portal)", "https://terrabrasilis.dpi.inpe.br/queimadas/portal/"),
    ("INPE — TerraBrasilis", "https://terrabrasilis.dpi.inpe.br"),
    ("IBAMA — autos de infração (dados abertos)",
     "https://dadosabertos.ibama.gov.br/dataset/fiscalizacao-auto-de-infracao"),
    ("FUNAI — GeoServer", "https://geoserver.funai.gov.br/geoserver/web/"),
    ("FUNAI — geoprocessamento e mapas",
     "https://www.gov.br/funai/pt-br/atuacao/terras-indigenas/geoprocessamento-e-mapas"),
    ("IBGE — malhas territoriais (API v3)",
     "https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo+json"),
    ("IBGE — localidades (municípios)",
     "https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=nome"),
    ("MPF — Sala de Atendimento ao Cidadão", "https://www.mpf.mp.br/mpfservicos"),
    ("Fala.BR (FUNAI e IBAMA)", "https://falabr.cgu.gov.br"),
    ("Portal Brasileiro de Dados Abertos", "https://dados.gov.br"),
    ("NASA GIBS — mosaico de satélite (tile real)",
     "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/"
     "default/2026-08-23/GoogleMapsCompatible_Level9/6/30/22.jpg"),
    # CARTO saiu em 27/08/2026: os endpoints basemaps.cartocdn.com passaram a
    # exigir API key (tiles vinham com marca d'água "API KEY REQUIRED" em
    # produção). A camada cartográfica agora é o estilo dark do OpenFreeMap —
    # vetorial, sem chave, sem registro. O Positron dele tinha saído com o modo
    # claro em 25/08; o projeto volta ao provedor por outra porta, e desta vez
    # o teste cobre o estilo E um tile real da fonte vetorial.
    ("OpenFreeMap — estilo dark (JSON)", "https://tiles.openfreemap.org/styles/dark"),
    ("OpenFreeMap — tile vetorial (real)", "https://tiles.openfreemap.org/planet"),
]

resultados = []

for rotulo, url in LINKS:
    linha = {"rotulo": rotulo, "url": url}
    for nome_ua, ua in (("desktop", UA_DESKTOP), ("celular", UA_MOBILE)):
        try:
            r = requests.get(
                url, headers={"User-Agent": ua}, timeout=30, allow_redirects=True, stream=True
            )
            # Não baixa o corpo inteiro: só o suficiente para confirmar resposta.
            r.close()
            cadeia = " -> ".join(str(h.status_code) for h in r.history)
            linha[nome_ua] = {
                "status": r.status_code,
                "redirects": len(r.history),
                "cadeia": cadeia or "(direto)",
                "url_final": r.url if r.url != url else "(mesma)",
                "tipo": r.headers.get("content-type", "?").split(";")[0],
                "ms": int(r.elapsed.total_seconds() * 1000),
                "erro": None,
            }
        except requests.RequestException as e:
            linha[nome_ua] = {"status": None, "erro": type(e).__name__}
    resultados.append(linha)

# ---------------------------------------------------------------------------
# Relatório
# ---------------------------------------------------------------------------
print(f"{'Fonte':<45} {'Desktop':<28} {'Celular':<28}")
print("-" * 103)
falhas = []
for linha in resultados:
    células = []
    for ua in ("desktop", "celular"):
        d = linha[ua]
        if d.get("erro"):
            células.append(f"FALHA {d['erro']}")
            falhas.append((linha["rotulo"], ua, d["erro"]))
        else:
            marca = "ok" if d["status"] == 200 else f"!{d['status']}"
            redir = f" R{d['redirects']}" if d["redirects"] else ""
            células.append(f"{marca} {d['ms']}ms{redir} {d['tipo'][:12]}")
            if d["status"] != 200:
                falhas.append((linha["rotulo"], ua, f"HTTP {d['status']}"))
    print(f"{linha['rotulo'][:44]:<45} {células[0]:<28} {células[1]:<28}")

print("\nRedirecionamentos observados (o link precisa ser atualizado para o destino final):")
houve = False
for linha in resultados:
    d = linha["desktop"]
    if not d.get("erro") and d["redirects"]:
        houve = True
        print(f"  {linha['rotulo']}")
        print(f"    de:  {linha['url']}")
        print(f"    para:{d['url_final']}  (cadeia {d['cadeia']})")
if not houve:
    print("  nenhum")

print(f"\nRESUMO: {len(LINKS) * 2 - len(falhas)} de {len(LINKS) * 2} verificações OK; "
      f"{len(falhas)} com problema")
for rotulo, ua, motivo in falhas:
    print(f"  PROBLEMA: {rotulo} [{ua}] {motivo}")
sys.exit(1 if falhas else 0)
