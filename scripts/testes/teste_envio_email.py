"""
Suíte de testes do plano de ENVIO por email (migração 0028, Sprint 05 Bloco 1).

O que ela prova, executando contra o banco real:

  E1  — o caminho público inteiro ainda funciona: PoW, inscrição anon,
        confirmação por token (double opt-in de verdade, não atalho).
  E2  — o digest devolve UM registro por inscrito, com os alertas da janela
        que a abrangência (UF inteira) cobre.
  E3  — a ordenação prioriza CRITICA antes de ALTA dentro do digest.
  E4  — destinatarios_email_do_alerta acha o inscrito para alerta da sua UF
        e NÃO o acha para alerta de outra UF.
  E5  — registrar_envio_email grava uma linha por alerta coberto.
  E6  — retry idêntico não duplica nem regrava: retorno 0, contagem estável
        (V5 do sprint).
  E7  — alerta já 'enviado' sai do digest seguinte (idempotência de conteúdo).
  E8  — endereço suprimido some do digest e dos destinatários (aceite 1.6).
  E9  — status inválido é recusado com exceção.
  E10 — anon NÃO chama as funções do plano de envio nem lê a supressão.

A suíte cria uma inscrição própria e APAGA tudo que criou ao final, inclusive
as linhas de notificacao e supressao_email — o banco termina como começou.

Execução:
    python scripts/testes/teste_envio_email.py
"""

from __future__ import annotations

import hashlib
import os
import sys
import uuid

import requests
from dotenv import load_dotenv

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
load_dotenv()

BASE = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1"
ANON = os.environ["SUPABASE_ANON_KEY"]
SERVICE = os.environ.get("SUPABASE_SECRET_KEY") or os.environ["SUPABASE_SERVICE_ROLE_KEY"]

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
EMAIL = f"teste-envio-{SUFIXO}@example.invalid"
JANELA_MIN = 2880  # 48h: cobre a rodada de alertas mais recente sem depender do relógio
resultados: list[tuple[str, str, str, bool]] = []


def caso(nome: str, esperado: str, obtido: str, ok: bool) -> None:
    resultados.append((nome, esperado, obtido, ok))
    print(f"[{'PASSOU' if ok else 'FALHOU'}] {nome}")
    print(f"    esperado: {esperado}")
    print(f"    obtido:   {obtido}")


def rpc_service(fn: str, corpo: dict) -> requests.Response:
    return requests.post(f"{BASE}/rpc/{fn}", headers=H_SERVICE, json=corpo, timeout=60)


def resolver_pow() -> tuple[str, str]:
    r = requests.post(f"{BASE}/rpc/novo_desafio", headers=H_ANON, json={}, timeout=30)
    r.raise_for_status()
    d = r.json()
    salt, alvo = d["salt"], "0" * d["dificuldade"]
    n = 0
    while True:
        if hashlib.sha256(f"{salt}:{n}".encode()).hexdigest().startswith(alvo):
            return d["id"], str(n)
        n += 1


def hash_envio(email: str) -> str:
    return hashlib.sha256(email.strip().lower().encode()).hexdigest()


def main() -> int:
    inscricao_id = None
    try:
        # ------------------------------------------------------------------ E1
        did, nonce = resolver_pow()
        r = requests.post(
            f"{BASE}/inscricao_alerta",
            headers={**H_ANON, "Prefer": "return=minimal"},
            json={
                "perfil": "cidadao",
                "email": EMAIL,
                "uf": "AM",
                "municipios_ibge": [],
                "consentimento_lgpd": True,
                "consentimento_versao": "v2-2026-08",
                "desafio_id": did,
                "desafio_nonce": nonce,
            },
            timeout=60,
        )
        linha = requests.get(
            f"{BASE}/inscricao_alerta?email=eq.{EMAIL}&select=id,status,token_confirmacao",
            headers=H_SERVICE, timeout=30,
        ).json()
        inscricao_id = linha[0]["id"] if linha else None
        rc = requests.post(
            f"{BASE}/rpc/confirmar_inscricao", headers=H_ANON,
            json={"p_token": linha[0]["token_confirmacao"]}, timeout=30,
        )
        depois = requests.get(
            f"{BASE}/inscricao_alerta?id=eq.{inscricao_id}&select=status",
            headers=H_SERVICE, timeout=30,
        ).json()
        caso("E1 fluxo público + confirmação",
             "insert 201, confirmação ok, status confirmado",
             f"insert {r.status_code}, rpc {rc.status_code}, status {depois and depois[0]['status']}",
             r.status_code == 201 and rc.ok and depois and depois[0]["status"] == "confirmado")

        # ------------------------------------------------------------------ E2
        r = rpc_service("fn_digest_email_pendente", {"p_janela_min": JANELA_MIN})
        digest = [d for d in (r.json() if r.ok else []) if d["email"] == EMAIL]
        alertas = digest[0]["alertas"] if digest else []
        fora_am = [a for a in alertas if a["uf"] != "AM"]
        caso("E2 digest cobre a abrangência",
             "1 registro para o inscrito, todos os alertas na UF AM, qtd > 0",
             f"http {r.status_code}, registros {len(digest)}, "
             f"alertas {digest[0]['qtd_alertas'] if digest else 0}, fora da UF {len(fora_am)}",
             r.ok and len(digest) == 1 and digest[0]["qtd_alertas"] > 0 and not fora_am)

        # ------------------------------------------------------------------ E3
        ordem = ["CRITICA", "ALTA", "MEDIA", "BAIXA"]
        posicoes = [ordem.index(a["prioridade"]) for a in alertas]
        caso("E3 prioridade ordena o digest",
             "posições de prioridade não-decrescentes (CRITICA antes de ALTA)",
             f"{[a['prioridade'] for a in alertas[:6]]}...",
             posicoes == sorted(posicoes) and len(alertas) > 0)

        # ------------------------------------------------------------------ E4
        # Digest vazio (sem alerta recente na UF): None faz E4-E9 reprovarem
        # com motivo legível em vez de derrubar a suíte com StopIteration.
        a_am = next((a["alerta_id"] for a in alertas), None)
        r_to = requests.get(
            f"{BASE}/alerta_gerado?uf=neq.AM&select=id&limit=1",
            headers=H_SERVICE, timeout=30,
        ).json()
        r1 = rpc_service("destinatarios_email_do_alerta", {"p_alerta": a_am})
        r2 = rpc_service("destinatarios_email_do_alerta", {"p_alerta": r_to[0]["id"]})
        acha = any(d["email"] == EMAIL for d in (r1.json() if r1.ok else []))
        nao_acha = not any(d["email"] == EMAIL for d in (r2.json() if r2.ok else []))
        caso("E4 destinatários respeitam a UF",
             "acha o inscrito no alerta AM; não acha no alerta de outra UF",
             f"AM: {acha}, outra UF ausente: {nao_acha}",
             r1.ok and r2.ok and acha and nao_acha)

        # ------------------------------------------------------------------ E5
        dois = [a["alerta_id"] for a in alertas[:2]]
        h = hash_envio(EMAIL)
        r = rpc_service("registrar_envio_email",
                        {"p_destinatario_hash": h, "p_alertas": dois, "p_status": "enviado"})
        n = requests.get(
            f"{BASE}/notificacao?destinatario_hash=eq.{h}&select=id,status",
            headers=H_SERVICE, timeout=30,
        ).json()
        caso("E5 registro grava uma linha por alerta",
             "retorno 2, duas linhas enviado na caixa de saída",
             f"retorno {r.text}, linhas {len(n)}",
             r.ok and r.json() == 2 and len(n) == 2
             and all(x["status"] == "enviado" for x in n))

        # ------------------------------------------------------------------ E6
        r = rpc_service("registrar_envio_email",
                        {"p_destinatario_hash": h, "p_alertas": dois, "p_status": "enviado"})
        n2 = requests.get(
            f"{BASE}/notificacao?destinatario_hash=eq.{h}&select=id",
            headers=H_SERVICE, timeout=30,
        ).json()
        caso("E6 retry não duplica nem regrava (V5)",
             "retorno 0 e contagem continua 2",
             f"retorno {r.text}, linhas {len(n2)}",
             r.ok and r.json() == 0 and len(n2) == 2)

        # ------------------------------------------------------------------ E7
        r = rpc_service("fn_digest_email_pendente", {"p_janela_min": JANELA_MIN})
        digest2 = [d for d in (r.json() if r.ok else []) if d["email"] == EMAIL]
        ids2 = {a["alerta_id"] for d in digest2 for a in d["alertas"]}
        caso("E7 enviado sai do digest seguinte",
             "os 2 alertas registrados não reaparecem",
             f"reapareceram {len(ids2 & set(dois))}",
             r.ok and not (ids2 & set(dois)))

        # ------------------------------------------------------------------ E8
        rs = requests.post(
            f"{BASE}/supressao_email",
            headers={**H_SERVICE, "Prefer": "return=minimal"},
            json={"destinatario_hash": h, "motivo": "manual", "origem": "teste_envio_email"},
            timeout=30,
        )
        r = rpc_service("fn_digest_email_pendente", {"p_janela_min": JANELA_MIN})
        suprimido = [d for d in (r.json() if r.ok else []) if d["email"] == EMAIL]
        rd = rpc_service("destinatarios_email_do_alerta", {"p_alerta": a_am})
        ainda = any(d["email"] == EMAIL for d in (rd.json() if rd.ok else []))
        caso("E8 supressão silencia o endereço",
             "some do digest e dos destinatários",
             f"insert {rs.status_code}, no digest {len(suprimido)}, nos destinatários {ainda}",
             rs.status_code == 201 and r.ok and not suprimido and not ainda)

        # ------------------------------------------------------------------ E9
        r = rpc_service("registrar_envio_email",
                        {"p_destinatario_hash": h, "p_alertas": dois, "p_status": "invalido"})
        caso("E9 status inválido é recusado",
             "erro P0001 (exceção da função)",
             f"http {r.status_code}: {r.text[:80]}",
             not r.ok and "P0001" in r.text)

        # ----------------------------------------------------------------- E10
        ra = requests.post(f"{BASE}/rpc/fn_digest_email_pendente",
                           headers=H_ANON, json={"p_janela_min": 60}, timeout=30)
        rb = requests.get(f"{BASE}/supressao_email?select=destinatario_hash",
                          headers=H_ANON, timeout=30)
        caso("E10 anon fica do lado de fora",
             "RPC e SELECT negados para anon (401/403/404)",
             f"rpc {ra.status_code}, select {rb.status_code}",
             ra.status_code in (401, 403, 404) and rb.status_code in (401, 403, 404))

    finally:
        # Limpeza total: o banco termina como começou.
        h = hash_envio(EMAIL)
        requests.delete(f"{BASE}/notificacao?destinatario_hash=eq.{h}",
                        headers=H_SERVICE, timeout=30)
        requests.delete(f"{BASE}/supressao_email?destinatario_hash=eq.{h}",
                        headers=H_SERVICE, timeout=30)
        if inscricao_id:
            requests.delete(f"{BASE}/inscricao_alerta?id=eq.{inscricao_id}",
                            headers=H_SERVICE, timeout=30)

    ok = sum(1 for *_, b in resultados if b)
    print(f"\nRESUMO: {ok} de {len(resultados)} casos passaram")
    return 0 if ok == len(resultados) else 1


if __name__ == "__main__":
    sys.exit(main())
