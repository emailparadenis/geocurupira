"""
Suíte de testes do Bloco A — cadastro público "Seja um Guardião".

Todos os testes usam EXCLUSIVAMENTE a anon key, como o navegador usaria.
A service key só aparece para CONFERIR o estado do banco (o que o navegador
jamais consegue ver), para zerar a cota entre grupos de teste e para limpar
as linhas criadas pela própria suíte.

Cobre as migrações 0016, 0018, 0020 e 0021 (consentimento v2-2026-08). Os testes A18 e A19 existem por causa do
parecer do agente B, que derrubou a anti-enumeração declarada na 0016:

  A18 — a cota de rate-limit era consumida DIFERENTEMENTE por email novo e
        por email já inscrito, o que respondia "este email está na base?"
        em quatro requisições, sem ler uma linha sequer.
  A19 — duas requisições simultâneas com o mesmo email NOVO passavam as duas
        pela checagem de duplicidade e a segunda estourava no índice único
        com 409/23505 — resposta que só aparece para email inexistente.

Execução:
    python scripts/testes/teste_bloco_a_cadastro.py
"""

from __future__ import annotations

import concurrent.futures
import hashlib
import json
import os
import sys
import uuid

import requests
from dotenv import load_dotenv

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
load_dotenv()

BASE = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1"
ANON = os.environ["SUPABASE_ANON_KEY"]
SERVICE = os.environ["SUPABASE_SERVICE_ROLE_KEY"]

H_ANON = {
    "apikey": ANON,
    "Authorization": f"Bearer {ANON}",
    "Accept-Profile": "guardiao",
    "Content-Profile": "guardiao",
    "Content-Type": "application/json",
}
H_SERVICE = {
    "apikey": SERVICE,
    "Authorization": f"Bearer {SERVICE}",
    "Accept-Profile": "guardiao",
    "Content-Profile": "guardiao",
    "Content-Type": "application/json",
}

SUFIXO = uuid.uuid4().hex[:8]
COTA_HORA = 3  # espelha o limite do gatilho (migração 0018)
resultados: list[tuple[str, str, str, bool]] = []


def caso(nome: str, esperado: str, obtido: str, ok: bool) -> None:
    resultados.append((nome, esperado, obtido, ok))
    print(f"[{'PASSOU' if ok else 'FALHOU'}] {nome}")
    print(f"    esperado: {esperado}")
    print(f"    obtido:   {obtido}")


def resolver_pow() -> tuple[str, str]:
    """Pede um desafio e acha o nonce. É este custo que um robô pagaria."""
    r = requests.post(f"{BASE}/rpc/novo_desafio", headers=H_ANON, json={}, timeout=30)
    r.raise_for_status()
    d = r.json()
    salt, alvo = d["salt"], "0" * d["dificuldade"]
    n = 0
    while True:
        if hashlib.sha256(f"{salt}:{n}".encode()).hexdigest().startswith(alvo):
            return d["id"], str(n)
        n += 1


def inscrever(**campos) -> requests.Response:
    """POST do formulário, com Prefer: return=minimal (anon não pode ler)."""
    return requests.post(
        f"{BASE}/inscricao_alerta",
        headers={**H_ANON, "Prefer": "return=minimal"},
        json=campos,
        timeout=60,
    )


def base_valida(email: str) -> dict:
    did, nonce = resolver_pow()
    return {
        "perfil": "cidadao",
        "email": email,
        "municipios_ibge": ["1302603"],  # Manaus/AM
        "consentimento_lgpd": True,
        "consentimento_versao": "v2-2026-08",
        "desafio_id": did,
        "desafio_nonce": nonce,
    }


def auditar(filtro: str, select: str = "*") -> list[dict]:
    r = requests.get(
        f"{BASE}/inscricao_alerta?{filtro}&select={select}", headers=H_SERVICE, timeout=30
    )
    r.raise_for_status()
    return r.json()


def zerar_cota() -> None:
    """
    Isolamento entre grupos de teste. `tentativa_cadastro` é um livro-caixa de
    rate-limit, não dado de pessoa; zerá-lo entre grupos é higiene de teste.
    Feito com a service key, jamais alcançável pelo navegador.
    """
    requests.delete(
        f"{BASE}/tentativa_cadastro?id=gt.0", headers=H_SERVICE, timeout=30
    )


# ===========================================================================
# GRUPO 1 — vetores que NÃO chegam a consumir cota
# (negados por grant/RLS, ou abortados pelo gatilho com rollback)
# ===========================================================================
zerar_cota()

r = requests.get(f"{BASE}/inscricao_alerta?select=*", headers=H_ANON, timeout=30)
codigo = (r.json() or {}).get("code", "?") if r.status_code >= 400 else "LIBEROU!"
caso("A1 anon SELECT em inscricao_alerta",
     "401/403 com 42501 (sem grant e sem policy de select)",
     f"{r.status_code} {codigo}", r.status_code in (401, 403))

r = requests.get(f"{BASE}/desafio_pow?select=*", headers=H_ANON, timeout=30)
caso("A2 anon SELECT em desafio_pow", "401/403 (sem policy e sem grant)",
     str(r.status_code), r.status_code in (401, 403))

r = requests.get(f"{BASE}/tentativa_cadastro?select=*", headers=H_ANON, timeout=30)
caso("A2b anon SELECT em tentativa_cadastro (tabela nova da 0018)",
     "401/403 (o livro-caixa do rate-limit não é público)",
     str(r.status_code), r.status_code in (401, 403))

c = base_valida(f"autoconfirma-{SUFIXO}@exemplo.org")
c["status"] = "confirmado"
r = inscrever(**c)
caso("A4 INSERT tentando gravar status=confirmado",
     "42501 (sem grant de insert na coluna status)",
     f"{r.status_code} {r.text[:80]}", r.status_code >= 400)

c = base_valida(f"token-{SUFIXO}@exemplo.org")
c["token_confirmacao"] = str(uuid.uuid4())
r = inscrever(**c)
caso("A5 INSERT tentando gravar token_confirmacao",
     "42501 (sem grant de insert na coluna token_confirmacao)",
     f"{r.status_code} {r.text[:80]}", r.status_code >= 400)

r = inscrever(perfil="cidadao", email=f"sem-pow-{SUFIXO}@exemplo.org",
              municipios_ibge=["1302603"], consentimento_lgpd=True,
              consentimento_versao="v2-2026-08")
caso("A6 INSERT sem desafio de verificação", "erro: o gatilho exige desafio_id",
     f"{r.status_code} {r.text[:80]}", r.status_code >= 400)

c = base_valida(f"municipio-{SUFIXO}@exemplo.org")
c["municipios_ibge"] = ["9999999"]
r = inscrever(**c)
caso("A7 INSERT com código IBGE inexistente", "erro: validado contra municipio_ibge",
     f"{r.status_code} {r.text[:80]}", r.status_code >= 400)

c = base_valida(f"sem-consent-{SUFIXO}@exemplo.org")
c["consentimento_lgpd"] = False
r = inscrever(**c)
caso("A3 INSERT sem consentimento LGPD",
     "erro: with check da policy exige consentimento_lgpd true",
     f"{r.status_code} {r.text[:80]}", r.status_code >= 400)

did2, _ = resolver_pow()
r = inscrever(perfil="cidadao", email=f"nonce-ruim-{SUFIXO}@exemplo.org",
              municipios_ibge=["1302603"], consentimento_lgpd=True,
              consentimento_versao="v2-2026-08", desafio_id=did2, desafio_nonce="0")
caso("A12 nonce que não satisfaz a dificuldade",
     "erro: o hash não começa com os zeros exigidos",
     f"{r.status_code} {r.text[:70]}", r.status_code >= 400)

r = requests.get(f"{BASE}/inscricao_alerta?select=geom&limit=1", headers=H_SERVICE, timeout=30)
caso("A17 ausência de geometria na tabela de cadastro",
     "42703: a coluna geom não existe, por desenho",
     f"{r.status_code} {(r.json() or {}).get('code', '?')}", r.status_code >= 400)

# ===========================================================================
# GRUPO 2 — cadastro legítimo, duplicata e campo-isca
# ===========================================================================
zerar_cota()

email_ok = f"guardiao-{SUFIXO}@exemplo.org"
r = inscrever(**base_valida(email_ok))
linhas = auditar(f"email=eq.{email_ok}",
                 "id,status,verificacao,token_confirmacao,token_gestao,ip_hash,municipios_ibge")
caso("A8 cadastro legítimo (perfil cidadão)",
     "201/204, 1 linha, status=pendente, ip_hash preenchido",
     f"{r.status_code}; linhas={len(linhas)}; "
     f"status={linhas[0]['status'] if linhas else '-'}; "
     f"ip_hash={'sim' if linhas and linhas[0]['ip_hash'] else 'nao'}",
     r.status_code in (201, 204) and len(linhas) == 1 and linhas[0]["status"] == "pendente")
inscricao = linhas[0] if linhas else None

r2 = inscrever(**base_valida(email_ok))
linhas2 = auditar(f"email=eq.{email_ok}", "id")
caso("A9 mesmo email de novo (anti-enumeração)",
     "mesmo status HTTP do A8 e nenhuma linha nova",
     f"{r2.status_code} (A8 foi {r.status_code}); linhas no banco={len(linhas2)}",
     r2.status_code == r.status_code and len(linhas2) == 1)

email_bot = f"bot-{SUFIXO}@exemplo.org"
c = base_valida(email_bot)
c["honeypot"] = "http://spam.example"
r = inscrever(**c)
linhas_bot = auditar(f"email=eq.{email_bot}", "id")
caso("A10 campo-isca (honeypot) preenchido",
     "resposta de sucesso, porém ZERO linhas gravadas",
     f"{r.status_code}; linhas={len(linhas_bot)}",
     r.status_code in (201, 204) and len(linhas_bot) == 0)

# ===========================================================================
# GRUPO 3 — prova de trabalho: uso único
# ===========================================================================
zerar_cota()

did, nonce = resolver_pow()
comum = dict(perfil="cidadao", municipios_ibge=["1302603"], consentimento_lgpd=True,
             consentimento_versao="v2-2026-08", desafio_id=did, desafio_nonce=nonce)
r_a = inscrever(email=f"replay-a-{SUFIXO}@exemplo.org", **comum)
r_b = inscrever(email=f"replay-b-{SUFIXO}@exemplo.org", **comum)
caso("A11 replay do mesmo desafio de verificação",
     "1ª aceita, 2ª recusada — o desafio é de uso único",
     f"1ª={r_a.status_code}; 2ª={r_b.status_code} {r_b.text[:55]}",
     r_a.status_code in (201, 204) and r_b.status_code >= 400)

# ===========================================================================
# GRUPO 4 — rate-limit
# ===========================================================================
zerar_cota()

codigos = []
for i in range(COTA_HORA + 1):
    codigos.append(inscrever(**base_valida(f"cota{i}-{SUFIXO}@exemplo.org")).status_code)
caso("A13 rate-limit por conexão",
     f"as {COTA_HORA} primeiras passam; a {COTA_HORA + 1}ª é barrada com erro explícito",
     f"sequência de status: {codigos}",
     all(c in (201, 204) for c in codigos[:COTA_HORA]) and codigos[COTA_HORA] >= 400)

# ===========================================================================
# GRUPO 5 — A18: a cota é um oráculo de pertencimento? (parecer B1)
#
# O email `email_ok` JÁ está cadastrado (grupo 2). Se uma tentativa duplicada
# consumisse cota de forma diferente de uma tentativa nova, a posição em que a
# sequência é barrada mudaria — e essa diferença responderia "este email está
# na base?" sem ler linha nenhuma.
# ===========================================================================
zerar_cota()
seq_com_duplicata = [inscrever(**base_valida(email_ok)).status_code]
for i in range(COTA_HORA):
    seq_com_duplicata.append(
        inscrever(**base_valida(f"oraculo-a{i}-{SUFIXO}@exemplo.org")).status_code)

zerar_cota()
seq_so_novos = []
for i in range(COTA_HORA + 1):
    seq_so_novos.append(
        inscrever(**base_valida(f"oraculo-b{i}-{SUFIXO}@exemplo.org")).status_code)


def posicao_do_bloqueio(seq: list[int]) -> int:
    return next((i for i, c in enumerate(seq) if c >= 400), -1)


pa, pb = posicao_do_bloqueio(seq_com_duplicata), posicao_do_bloqueio(seq_so_novos)
caso("A18 cota consumida igualmente por email novo e por já cadastrado",
     "as duas sequências bloqueiam na MESMA posição (sem oráculo)",
     f"com duplicata {seq_com_duplicata} bloqueia em {pa}; "
     f"só novos {seq_so_novos} bloqueia em {pb}",
     pa == pb and pa != -1)

# ===========================================================================
# GRUPO 6 — A19: corrida deliberada com o mesmo email novo (parecer B2)
# ===========================================================================
zerar_cota()

email_corrida = f"corrida-{SUFIXO}@exemplo.org"
corpos = [base_valida(email_corrida), base_valida(email_corrida)]
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
    futuros = [executor.submit(inscrever, **corpo) for corpo in corpos]
    respostas = [f.result() for f in futuros]

status_corrida = [x.status_code for x in respostas]
codigos_corrida = []
for x in respostas:
    try:
        codigos_corrida.append(json.loads(x.text).get("code"))
    except Exception:
        codigos_corrida.append(None)
linhas_corrida = auditar(f"email=eq.{email_corrida}", "id")
caso("A19 duas requisições simultâneas com o MESMO email novo",
     "ambas 201/204, nenhuma 409/23505, e exatamente 1 linha no banco",
     f"status={status_corrida}; codigos={codigos_corrida}; linhas={len(linhas_corrida)}",
     all(s in (201, 204) for s in status_corrida)
     and "23505" not in [str(c) for c in codigos_corrida]
     and len(linhas_corrida) == 1)

# ===========================================================================
# GRUPO 7 — ciclo de vida: confirmação e descadastro
# ===========================================================================
if inscricao:
    r = requests.post(f"{BASE}/rpc/confirmar_inscricao", headers=H_ANON,
                      json={"p_token": inscricao["token_confirmacao"]}, timeout=30)
    depois = auditar(f"id=eq.{inscricao['id']}", "status,confirmado_em")
    caso("A14 confirmação por token (double opt-in)",
         "ok=true e status vira confirmado com carimbo",
         f"{r.status_code} {json.dumps(r.json(), ensure_ascii=False)}; "
         f"banco={depois[0] if depois else '-'}",
         r.status_code == 200 and r.json().get("ok") is True and depois
         and depois[0]["status"] == "confirmado" and depois[0]["confirmado_em"])

    r = requests.post(f"{BASE}/rpc/confirmar_inscricao", headers=H_ANON,
                      json={"p_token": str(uuid.uuid4())}, timeout=30)
    caso("A15 confirmação com token inexistente", "ok=false, mensagem genérica",
         json.dumps(r.json(), ensure_ascii=False),
         r.status_code == 200 and r.json().get("ok") is False)

    # A16 endurecido pelo parecer B6: não basta o email sumir. O resíduo
    # (hash com pepper literal em repositório público, perfil, municípios,
    # ip_hash) reidentifica. Tem de sobrar apenas o carimbo.
    r = requests.post(f"{BASE}/rpc/descadastrar_inscricao", headers=H_ANON,
                      json={"p_token": inscricao["token_gestao"]}, timeout=30)
    d = auditar(f"id=eq.{inscricao['id']}",
                "status,email,organizacao,orgao,area_atuacao,email_hash,ip_hash,"
                "uf,municipios_ibge,descadastrado_em")
    linha = d[0] if d else {}
    limpou = (
        linha.get("status") == "descadastrado"
        and linha.get("email") is None
        and linha.get("organizacao") is None
        and linha.get("orgao") is None
        and linha.get("area_atuacao") is None
        and linha.get("ip_hash") is None
        and linha.get("uf") is None
        and linha.get("municipios_ibge") == []
        and str(linha.get("email_hash", "")).startswith("removido:")
        and linha.get("descadastrado_em")
    )
    caso("A16 descadastro elimina de fato (LGPD art. 18, VI)",
         "email, organização, órgão, ip_hash, uf e municípios nulos; "
         "email_hash substituído por 'removido:<id>'",
         f"{r.status_code}; banco={json.dumps(linha, ensure_ascii=False)}",
         r.status_code == 200 and limpou)

# ===========================================================================
# Limpeza
# ===========================================================================
apagadas = requests.delete(
    f"{BASE}/inscricao_alerta?or=(email.like.*{SUFIXO}*,email_hash.like.removido:*)",
    headers={**H_SERVICE, "Prefer": "return=representation"}, timeout=30)
zerar_cota()
print(f"\nLimpeza: {apagadas.status_code} "
      f"({len(apagadas.json()) if apagadas.ok else '?'} linhas de teste apagadas); cota zerada")

ok = sum(1 for x in resultados if x[3])
print(f"\nRESUMO BLOCO A: {ok} passaram / {len(resultados) - ok} falharam")
sys.exit(0 if ok == len(resultados) else 1)
