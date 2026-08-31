import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { usePainel } from "../lib/painel-context";

/*
 * Menu lateral (hambúrguer) no canto superior esquerdo — presente no
 * desktop e no celular. Abre uma gaveta em vidro com as rotas do painel.
 * Na página inicial também oferece controles para mostrar as seções de
 * alertas e estatísticas, que nascem ocultas por padrão.
 * Teclado: Esc fecha e devolve o foco ao botão; Tab circula dentro da gaveta.
 */
const ROTAS = [
  { to: "/", rotulo: "Mapa de alertas", descricao: "Painel principal" },
  {
    to: "/como-funciona",
    rotulo: "Como funciona",
    descricao: "Fontes, regras e limites do dado",
  },
  {
    to: "/seja-guardiao",
    rotulo: "Seja um Guardião",
    descricao: "Cadastro público para receber alertas",
  },
  {
    to: "/descadastrar",
    rotulo: "Descadastrar",
    descricao: "Sair da lista de alertas",
  },
] as const;



export function MenuLateral() {
  const [aberto, setAberto] = useState(false);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const gavetaRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const location = useLocation();
  const naHome = location.pathname === "/";
  const { alternarAlertas, alternarEstatisticas, alertasAberto, estatisticasAberto } =
    usePainel();



  /* No desktop a lista de alertas é permanente: alternar seria controle que
   * mente. O item "Alertas" só existe abaixo de 1050px. */
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1050px)");
    const aplicar = () => setDesktop(mq.matches);
    aplicar();
    mq.addEventListener("change", aplicar);
    return () => mq.removeEventListener("change", aplicar);
  }, []);

  /* Com a gaveta aberta o mapa não pode rolar por baixo. */
  useEffect(() => {
    if (!aberto) return;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = anterior;
    };
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const primeiro = gavetaRef.current?.querySelector<HTMLElement>(
      "a, button",
    );
    primeiro?.focus();

    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        evento.preventDefault();
        setAberto(false);
        botaoRef.current?.focus();
        return;
      }
      if (evento.key !== "Tab") return;
      const focaveis = gavetaRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled])',
      );
      if (!focaveis || focaveis.length === 0) return;
      const primeiroEl = focaveis[0]!;
      const ultimo = focaveis[focaveis.length - 1]!;
      if (evento.shiftKey && document.activeElement === primeiroEl) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault();
        primeiroEl.focus();
      }
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto]);

  /* No desktop a navegação é a barra vertical persistente (BarraLateral,
   * renderizada na raiz): o hambúrguer some para não duplicar o controle. */
  if (desktop) return null;

  return (
    <>
      <button
        ref={botaoRef}
        type="button"
        className="glass menu-botao"
        aria-expanded={aberto}
        aria-controls={id}
        aria-label={aberto ? "Fechar menu de navegação" : "Abrir menu de navegação"}
        onClick={() => setAberto((v) => !v)}
      >
        <span className="menu-botao-tracos" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </button>

      {aberto && (
        <div className="menu-overlay">
          <button
            type="button"
            className="menu-scrim"
            aria-label="Fechar menu de navegação"
            onClick={() => {
              setAberto(false);
              botaoRef.current?.focus();
            }}
          />
          <div
            ref={gavetaRef}
            id={id}
            className="glass menu-gaveta"
            role="dialog"
            aria-modal="true"
            aria-label="Menu de navegação"
          >
            <p className="menu-gaveta-titulo">GeoCurupira</p>
            <nav aria-label="Seções do painel">
              <ul className="menu-lista">
                {ROTAS.map((link) => (
                  <li key={link.to}>
                    <Link
                      to={link.to}
                      className="menu-item"
                      activeProps={{ className: "menu-item menu-item--atual" }}
                      activeOptions={{ exact: link.to === "/" }}
                      onClick={() => setAberto(false)}
                    >
                      <span className="menu-item-rotulo">{link.rotulo}</span>
                      <span className="menu-item-desc">{link.descricao}</span>
                    </Link>
                  </li>
                ))}
                {naHome && (
                  <li className="menu-separador" role="separator" aria-orientation="horizontal">
                    <span>Nesta tela</span>
                  </li>
                )}
                {naHome && !desktop && (
                  <li>
                    <button
                      type="button"
                      className="menu-item"
                      aria-pressed={alertasAberto}
                      onClick={() => {
                        setAberto(false);
                        alternarAlertas();
                      }}
                    >
                      <span className="menu-item-rotulo">Alertas</span>
                      <span className="menu-item-desc">
                        {alertasAberto ? "Ocultar a lista de alertas" : "Mostrar a lista de alertas"}
                      </span>
                    </button>
                  </li>
                )}
                {naHome && (
                  <li>
                    <button
                      type="button"
                      className="menu-item"
                      aria-pressed={estatisticasAberto}
                      onClick={() => {
                        setAberto(false);
                        alternarEstatisticas();
                      }}
                    >
                      <span className="menu-item-rotulo">Estatísticas</span>
                      <span className="menu-item-desc">
                        {estatisticasAberto
                          ? "Ocultar a série histórica de focos"
                          : "Mostrar a série histórica de focos"}
                      </span>
                    </button>
                  </li>
                )}

              </ul>
            </nav>

            <button
              type="button"
              className="menu-fechar"
              onClick={() => {
                setAberto(false);
                botaoRef.current?.focus();
              }}
            >
              Fechar menu
            </button>
          </div>
        </div>
      )}
    </>
  );
}
