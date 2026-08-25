import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import type { RespostaRpc } from "../lib/inscricao";

/*
 * Tela de confirmação/descadastro por token.
 * Nunca antecipa resultado: enquanto a RPC não responde, o estado é "carregando".
 * A mensagem exibida é sempre a que veio do servidor.
 */
export function TokenAcao({
  token,
  titulo,
  carregando,
  acao,
}: {
  token: string;
  titulo: string;
  carregando: string;
  acao: (token: string) => Promise<RespostaRpc>;
}) {
  const [estado, setEstado] = useState<"carregando" | "pronto" | "erro">(
    "carregando",
  );
  const [resposta, setResposta] = useState<RespostaRpc | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!token) return;
    let cancelado = false;
    setEstado("carregando");
    acao(token)
      .then((r) => {
        if (!cancelado) {
          setResposta(r);
          setEstado("pronto");
        }
      })
      .catch((e: unknown) => {
        if (!cancelado) {
          setErro(
            e instanceof Error
              ? e.message
              : "Não foi possível concluir agora. Tente de novo.",
          );
          setEstado("erro");
        }
      });
    return () => {
      cancelado = true;
    };
  }, [token, acao, tentativa]);

  return (
    <main className="doc-page token-page">
      <section className="glass form-card token-card" aria-live="polite">
        <h1>{titulo}</h1>

        {!token ? (
          <>
            <p className="token-icone" aria-hidden="true">
              ⚠
            </p>
            <p>
              O link está incompleto: falta o código de verificação que vem no
              email. Abra novamente o link recebido, sem cortar o endereço.
            </p>
            <Link to="/seja-guardiao" className="btn-primary">
              Refazer o cadastro
            </Link>
          </>
        ) : estado === "carregando" ? (
          <>
            <div className="form-progresso" role="progressbar" aria-label={carregando}>
              <span />
            </div>
            <p>{carregando}</p>
          </>
        ) : estado === "erro" ? (
          <>
            <p className="token-icone" aria-hidden="true">
              ⚠
            </p>
            <p>{erro}</p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => setTentativa((n) => n + 1)}
            >
              Tentar de novo
            </button>
          </>
        ) : (
          <>
            <p
              className={
                resposta?.ok ? "token-icone token-icone--ok" : "token-icone"
              }
              aria-hidden="true"
            >
              {resposta?.ok ? "✓" : "⚠"}
            </p>
            <p>{resposta?.mensagem}</p>
          </>
        )}

        <Link to="/" className="doc-back">
          ← Voltar ao mapa
        </Link>
      </section>
    </main>
  );
}
