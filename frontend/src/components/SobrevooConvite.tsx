import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { alertasQueryOptions, municipiosQueryOptions } from "../lib/api";
import { ordenarAlertas } from "../lib/alertas";
import { passosDoAlerta } from "../lib/sobrevoo";

/*
 * Convite ao sobrevoo. Quem pede movimento reduzido ou economia de dados NÃO
 * é levado para a animação: recebe aqui mesmo os quatro passos com o dado real
 * do alerta mais crítico dos últimos 30 dias. Mesma informação, sem câmera.
 */
export function SobrevooConvite() {
  const [estatico, setEstatico] = useState<boolean | null>(null);
  const [expandido, setExpandido] = useState(false);

  useEffect(() => {
    const conexao = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection;
    setEstatico(
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        conexao?.saveData === true,
    );
  }, []);

  const alertasQuery = useQuery({
    ...alertasQueryOptions({ uf: "", prioridade: "", tipo: "", dias: 30 }),
    enabled: expandido,
  });

  const alerta = useMemo(() => {
    const lista = ordenarAlertas(alertasQuery.data?.alertas ?? []);
    return lista[0] ?? null;
  }, [alertasQuery.data]);

  const municipiosQuery = useQuery({
    ...municipiosQueryOptions(alerta?.municipio_ibge ? [alerta.municipio_ibge] : []),
    enabled: Boolean(alerta?.municipio_ibge),
  });
  const municipioNome = municipiosQuery.data?.[0]?.nome;

  const passos = alerta ? passosDoAlerta(alerta, municipioNome) : [];

  /* Enquanto não sabemos a preferência (SSR), o link é a versão navegável. */
  if (estatico !== true) {
    return (
      <p className="sobrevoo-convite">
        <Link to="/" search={{ tour: 1 }} className="btn-primary">
          Ver na prática, com os alertas de agora
        </Link>
      </p>
    );
  }

  return (
    <div className="sobrevoo-convite">
      <button
        type="button"
        className="btn-primary"
        aria-expanded={expandido}
        onClick={() => setExpandido(true)}
      >
        Ver na prática, com os alertas de agora
      </button>

      {expandido && (
        <div className="sobrevoo-estatico" role="status">
          {alertasQuery.isPending ? (
            <p className="sobrevoo-detalhe">Consultando os alertas…</p>
          ) : alertasQuery.isError ? (
            <p className="sobrevoo-detalhe">
              Falha ao consultar os alertas. Tente de novo mais tarde.
            </p>
          ) : !alerta ? (
            <p className="sobrevoo-detalhe">
              Sem alertas no período — demonstração indisponível. Nada aqui é
              simulado.
            </p>
          ) : (
            <ol className="sobrevoo-estatico-lista">
              {passos.map((passo) => (
                <li className="glass sobrevoo-estatico-card" key={passo.titulo}>
                  <h3>{passo.titulo}</h3>
                  <p>{passo.detalhe}</p>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
