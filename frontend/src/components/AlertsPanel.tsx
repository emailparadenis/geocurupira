import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";

import type { Alerta } from "../lib/alertas";
import { formatarDataHora, ordenarAlertas } from "../lib/alertas";
import { FilterBar } from "./FilterBar";
import { AlertCard } from "./AlertCard";
import { AlertDetail } from "./AlertDetail";


interface AlertsPanelProps {
  visivel: boolean;
  alertas: Alerta[];
  /* Total real que atende aos filtros (Content-Range); null = desconhecido. */
  totalAlertas: number | null;
  carregando: boolean;
  erro: boolean;
  onTentarDeNovo: () => void;
  municipios: ReadonlyMap<string, string>;
  ufsDisponiveis: string[];
  dias: number;
  ultimoFoco: string | null;
  carregandoUltimoFoco: boolean;
  selecionado: Alerta | null;
  onSelecionar: (alerta: Alerta | null) => void;
}

/* Rodapé de freshness — dados da API, nunca now(). */
function Freshness({
  ultimoFoco,
  carregando,
}: {
  ultimoFoco: string | null;
  carregando: boolean;
}) {
  const quando = ultimoFoco
    ? formatarDataHora(ultimoFoco)
    : carregando
      ? "consultando…"
      : "indisponível";
  return (
    <footer className="freshness">
      <p>
        Focos de calor: satélite de referência AQUA (INPE/Programa Queimadas),
        ~2 passagens diárias; última detecção carregada: {quando}. Não é
        monitoramento em tempo real.
      </p>
    </footer>
  );
}

export function AlertsPanel({
  visivel,
  alertas,
  totalAlertas,
  carregando,
  erro,
  onTentarDeNovo,
  municipios,
  ufsDisponiveis,
  dias,
  ultimoFoco,
  carregandoUltimoFoco,
  selecionado,
  onSelecionar,
}: AlertsPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [compacto, setCompacto] = useState(false);
  const painelRef = useRef<HTMLElement>(null);
  const arrasteRef = useRef<number | null>(null);
  const ordenados = useMemo(() => ordenarAlertas(alertas), [alertas]);


  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1049.98px)");
    const aplicar = () => setCompacto(mq.matches);
    aplicar();
    mq.addEventListener("change", aplicar);
    return () => mq.removeEventListener("change", aplicar);
  }, []);

  /*
   * Interação mapa → lista: ao selecionar um ponto no mapa, o painel expande
   * (mobile) e rola até o card correspondente, que fica destacado.
   * Ao fechar a ficha, o foco retorna ao card de origem (navegação por teclado).
   */
  const ultimoIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (selecionado) {
      ultimoIdRef.current = selecionado.id;
      setExpanded(true);
      const card = painelRef.current?.querySelector<HTMLElement>(
        `[data-alerta-id="${CSS.escape(selecionado.id)}"]`,
      );
      const suave = !window.matchMedia("(prefers-reduced-motion: reduce)")
        .matches;
      card?.scrollIntoView({
        block: "nearest",
        behavior: suave ? "smooth" : "auto",
      });
      return;
    }
    const id = ultimoIdRef.current;
    if (!id) return;
    ultimoIdRef.current = null;
    // O foco retorna ao botão do título do card de origem (article não é focável).
    const card = painelRef.current?.querySelector<HTMLElement>(
      `[data-alerta-id="${CSS.escape(id)}"] .alert-card-ti-btn`,
    );
    card?.focus({ preventScroll: true });
  }, [selecionado]);
  const periodoTexto = dias === 1 ? "nas últimas 24 horas" : `nos últimos ${dias} dias`;

  /*
   * Lista truncada na janela de 100: o badge (e o anúncio a leitores de
   * tela) mostram o total real que atende aos filtros (Content-Range).
   * Cada ramo produz a frase completa por si, evitando sufixo duplicado.
   */
  const truncado = ordenados.length === 100 && totalAlertas != null;
  const textoContagem = truncado
    ? `Mostrando os 100 mais recentes de ${totalAlertas.toLocaleString("pt-BR")} alertas`
    : `${ordenados.length.toLocaleString("pt-BR")} alertas`;

  return (
    <>
      <aside
        id="alertas"
        ref={painelRef}
        className={`glass alerts-panel${expanded ? " alerts-panel--expanded" : ""}`}
        aria-label="Painel de alertas"
      >

        <button
          type="button"
          className="sheet-handle"
          aria-expanded={expanded}
          aria-controls="alerts-panel-body"
          onClick={() => setExpanded((value) => !value)}
          onPointerDown={(evento) => {
            if (evento.pointerType === "mouse") return;
            arrasteRef.current = evento.clientY;
          }}
          onPointerMove={(evento) => {
            const inicio = arrasteRef.current;
            if (inicio == null) return;
            const delta = evento.clientY - inicio;
            /* Arraste para cima abre, para baixo recolhe (limiar 32px). */
            if (delta < -32) {
              setExpanded(true);
              arrasteRef.current = null;
            } else if (delta > 32) {
              setExpanded(false);
              arrasteRef.current = null;
            }
          }}
          onPointerUp={() => {
            arrasteRef.current = null;
          }}
          onPointerCancel={() => {
            arrasteRef.current = null;
          }}
        >
          <span className="sheet-handle-bar" aria-hidden="true" />
          <span className="sheet-handle-dica" aria-hidden="true">
            {expanded ? "Arraste para recolher" : "Arraste para ver mais"}
          </span>
          <span className="sr-only">
            {expanded
              ? "Recolher painel de alertas"
              : "Expandir painel de alertas"}
          </span>
        </button>


        <div className="alerts-panel-head">
          <h2>Alertas</h2>
          <span className="alerts-panel-badge">
            {carregando
              ? "Carregando…"
              : erro
                ? "Falha na conexão"
                : textoContagem}
          </span>
        </div>

        {/* Anuncia a leitores de tela o resultado de cada mudança de filtro. */}
        <p className="sr-only" role="status">
          {carregando
            ? "Carregando alertas…"
            : erro
              ? "Falha ao carregar os alertas."
              : `${textoContagem} ${periodoTexto}.`}
        </p>

        <div
          id="alerts-panel-body"
          className="alerts-panel-body"
          inert={compacto && !expanded ? true : undefined}
        >
          <FilterBar ufs={ufsDisponiveis} />

          {carregando ? (
            <div className="alerts-skeleton" aria-label="Carregando alertas">
              {[0, 1, 2].map((i) => (
                <div className="skeleton-card" key={i} aria-hidden="true">
                  <span className="skeleton-linha skeleton-linha--badge" />
                  <span className="skeleton-linha skeleton-linha--titulo" />
                  <span className="skeleton-linha skeleton-linha--meta" />
                </div>
              ))}
            </div>
          ) : erro ? (
            <div className="empty-state" role="alert">
              <p className="empty-state-title">
                Não foi possível carregar os alertas
              </p>
              <p className="empty-state-text">
                A conexão com a base federal falhou. Os dados não foram
                alterados — tente novamente.
              </p>
              <button
                type="button"
                className="btn-primary"
                onClick={onTentarDeNovo}
              >
                Tentar de novo
              </button>
            </div>
          ) : ordenados.length === 0 ? (
            <div className="empty-state">
              <span className="empty-state-icon" aria-hidden="true">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 3l7 4v5c0 4.4-3 8.4-7 9-4-.6-7-4.6-7-9V7l7-4z" />
                  <path d="M9.5 12l2 2 3.5-4" />
                </svg>
              </span>
              <p className="empty-state-title">
                Nenhum alerta com estes filtros {periodoTexto}
              </p>
              <p className="empty-state-text">
                Amplie o período ou remova filtros para ver outros alertas das
                fontes oficiais.
              </p>
            </div>
          ) : (
            <ul className="alerts-list">
              {ordenados.map((alerta) => (
                <li key={alerta.id}>
                  <AlertCard
                    alerta={alerta}
                    municipioNome={municipios.get(alerta.municipio_ibge)}
                    selecionado={selecionado?.id === alerta.id}
                    onAbrir={onSelecionar}
                  />
                </li>
              ))}
            </ul>
          )}

          <Freshness
            ultimoFoco={ultimoFoco}
            carregando={carregandoUltimoFoco}
          />




          <Link to="/como-funciona" className="panel-link">
            Como funciona o painel
          </Link>
        </div>
      </aside>

      {selecionado && (
        <AlertDetail
          alerta={selecionado}
          municipioNome={municipios.get(selecionado.municipio_ibge)}
          onClose={() => onSelecionar(null)}
        />
      )}
    </>
  );
}
