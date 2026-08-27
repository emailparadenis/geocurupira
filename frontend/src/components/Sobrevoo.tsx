import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { Map as MaplibreMap } from "maplibre-gl";

import type { Alerta } from "../lib/alertas";
import { alertasQueryOptions, municipiosQueryOptions } from "../lib/api";
import { passosDoAlerta, selecionarParadas } from "../lib/sobrevoo";

interface SobrevooProps {
  /* Instância do mapa já montada; null enquanto carrega. */
  map: MaplibreMap | null;
  /* Alertas dos últimos 30 dias que o painel já carregou. */
  alertas: Alerta[];
  /* True quando a consulta de 30 dias ainda está em voo. */
  carregando: boolean;
  onAbrirAlerta: (alerta: Alerta) => void;
  onEncerrar: () => void;
  /* Alerta em foco, para o mapa desenhar o anel ciano. */
  onFoco: (id: string | null) => void;
}

const PAUSA_LEITURA_MS = 4000;
const DURACAO_VOO_MS = 4000;

function reduzMovimento(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/*
 * Sobrevoo guiado: encadeia as paradas pelo evento "moveend" do mapa — nunca
 * por setTimeout cego em cadeia, que dessincroniza no primeiro frame perdido e
 * faria a legenda descrever o alerta errado. A pausa de leitura é um único
 * setTimeout por parada, sempre cancelável.
 */
export function Sobrevoo({
  map,
  alertas,
  carregando,
  onAbrirAlerta,
  onEncerrar,
  onFoco,
}: SobrevooProps) {
  /* Degradação em cascata: 30 dias → 90 dias → indisponível. Jamais dado
   * sintético. */
  const semAlertas30 = !carregando && alertas.length === 0;
  const fallback = useQuery({
    ...alertasQueryOptions({ uf: "", prioridade: "", tipo: "", dias: 90 }),
    enabled: semAlertas30,
  });

  const fonte = alertas.length > 0 ? alertas : (fallback.data?.alertas ?? []);
  const ampliado = alertas.length === 0 && fonte.length > 0;

  /* As paradas são calculadas uma vez por conjunto de alertas. */
  const paradas = useMemo(() => selecionarParadas(fonte), [fonte]);

  const codigos = useMemo(
    () => [...new Set(paradas.map((p) => p.municipio_ibge).filter(Boolean))],
    [paradas],
  );
  const municipiosQuery = useQuery(municipiosQueryOptions(codigos));
  const municipios = useMemo(
    () =>
      new Map((municipiosQuery.data ?? []).map((m) => [m.codigo_ibge, m.nome])),
    [municipiosQuery.data],
  );

  const [indice, setIndice] = useState(0);
  const [pausado, setPausado] = useState(false);

  const atual = paradas[indice] ?? null;

  /* Foco visual no mapa acompanha a parada e some ao encerrar. */
  const onFocoRef = useRef(onFoco);
  onFocoRef.current = onFoco;
  useEffect(() => {
    onFocoRef.current(atual?.id ?? null);
  }, [atual]);
  useEffect(() => () => onFocoRef.current(null), []);

  /* Câmera: uma parada por vez, encadeada por moveend. */
  useEffect(() => {
    if (!map || pausado || !atual?.geom) return;
    const centro = atual.geom.coordinates as [number, number];
    let timer: number | undefined;

    const aoChegar = () => {
      timer = window.setTimeout(() => {
        setIndice((i) => (i + 1) % paradas.length);
      }, PAUSA_LEITURA_MS);
    };

    map.once("moveend", aoChegar);
    if (reduzMovimento()) {
      map.jumpTo({ center: centro, zoom: 9 });
    } else {
      map.flyTo({
        center: centro,
        zoom: 9,
        duration: DURACAO_VOO_MS,
        curve: 1.42,
        essential: false,
      });
    }

    return () => {
      map.off("moveend", aoChegar);
      if (timer) window.clearTimeout(timer);
      map.stop();
    };
  }, [map, atual, pausado, paradas.length]);

  /* Qualquer gesto da pessoa devolve o controle na hora, sem saída animada. */
  const onEncerrarRef = useRef(onEncerrar);
  onEncerrarRef.current = onEncerrar;
  useEffect(() => {
    if (!map) return;
    const cancelar = () => onEncerrarRef.current();
    const eventos = ["dragstart", "wheel", "touchstart", "dblclick"] as const;
    for (const e of eventos) map.on(e, cancelar);
    return () => {
      for (const e of eventos) map.off(e, cancelar);
    };
  }, [map]);

  const passos = atual
    ? passosDoAlerta(atual, municipios.get(atual.municipio_ibge))
    : [];
  const passo = passos[indice % 4] ?? null;

  const indisponivel =
    paradas.length === 0 && !carregando && !fallback.isPending;

  return (
    <section className="glass sobrevoo-card" aria-label="Sobrevoo dos alertas">
      <div className="sobrevoo-corpo" role="status">
        {indisponivel ? (
          <>
            <h2 className="sobrevoo-titulo">
              Sem alertas no período — demonstração indisponível
            </h2>
            <p className="sobrevoo-detalhe">
              Não há alertas nos últimos 90 dias para sobrevoar. Nada aqui é
              simulado.{" "}
              <Link to="/como-funciona" className="sobrevoo-link">
                Ver como o painel funciona
              </Link>
              .
            </p>
          </>
        ) : passo && atual ? (
          <>
            <p className="sobrevoo-progresso">
              Parada {indice + 1} de {paradas.length}
              {ampliado ? " · janela ampliada para 90 dias" : ""}
            </p>
            <h2 className="sobrevoo-titulo">{passo.titulo}</h2>
            <p className="sobrevoo-detalhe">{passo.detalhe}</p>
            {indice % 4 === 3 && (
              <button
                type="button"
                className="alert-card-action"
                onClick={() => onAbrirAlerta(atual)}
              >
                Comunicar às autoridades
                <small>abre o texto pronto para envio</small>
              </button>
            )}
          </>
        ) : (
          <p className="sobrevoo-detalhe">Preparando o sobrevoo…</p>
        )}
      </div>

      <div className="sobrevoo-controles">
        {!indisponivel && (
          <>
            <button
              type="button"
              className="sobrevoo-btn"
              onClick={() => setPausado((p) => !p)}
            >
              {pausado ? "Continuar" : "Pausar"}
            </button>
            <button
              type="button"
              className="sobrevoo-btn"
              onClick={() => {
                setPausado(false);
                setIndice((i) => (i + 1) % paradas.length);
              }}
            >
              Próximo
            </button>
            <button
              type="button"
              className="sobrevoo-btn"
              onClick={() => {
                setIndice(0);
                setPausado(false);
              }}
            >
              Reiniciar
            </button>
          </>
        )}
        <button
          type="button"
          className="sobrevoo-btn sobrevoo-btn--sair"
          onClick={onEncerrar}
        >
          Encerrar
        </button>
      </div>
    </section>
  );
}
