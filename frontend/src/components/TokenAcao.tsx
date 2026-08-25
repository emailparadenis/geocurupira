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
  automatico = true,
  avisoAntes,
  rotuloConfirmar = "Confirmar",
}: {
  token: string;
  titulo: string;
  carregando: string;
  acao: (token: string) => Promise<RespostaRpc>;
  automatico?: boolean;
  avisoAntes?: string;
  rotuloConfirmar?: string;
}) {
  const [estado, setEstado] = useState<"aguardando" | "carregando" | "pronto" | "erro">(
    automatico ? "carregando" : "aguardando",
  );
  const [resposta, setResposta] = useState<RespostaRpc | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!automatico) return;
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
  }, [token, acao, tentativa, automatico]);

  const executar = () => {
    if (!token) return;
    setEstado("carregando");
    setErro(null);
    acao(token)
      .then((r) => {
        setResposta(r);
        setEstado("pronto");
      })
      .catch((e: unknown) => {
        setErro(
          e instanceof Error
            ? e.message
            : "Não foi possível concluir agora. Tente de novo.",
        );
        setEstado("erro");
      });
  };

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
        ) : estado === "aguardando" ? (
          <>
            <p className="token-icone" aria-hidden="true">
              ⚠
            </p>
            <p>
              {avisoAntes ??
                "Revise a ação antes de continuar. Ela só será executada depois da confirmação."}
            </p>
            <button type="button" className="btn-primary" onClick={executar}>
              {rotuloConfirmar}
            </button>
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
              onClick={() => {
                if (automatico) setTentativa((n) => n + 1);
                else executar();
              }}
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
