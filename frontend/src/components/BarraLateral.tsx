import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  BarChart3,
  Bell,
  BookOpen,
  Map as MapIcon,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldPlus,
  UserMinus,
} from "lucide-react";

import { usePainel } from "../lib/painel-context";

/*
 * Barra vertical persistente do desktop (≥1050px). Substitui, apenas em
 * telas grandes, o hambúrguer + gaveta do MenuLateral — no celular nada muda.
 * Recolhida mostra só ícones (64px); expandida mostra ícone + rótulo (220px).
 * A preferência fica em localStorage: é estado de interface, não dado pessoal.
 * A largura vigente vira a CSS variable --rail-largura (ver styles.css), para
 * que o conteúdo fixo à esquerda comece depois da barra.
 */
const CHAVE = "gc-menu-recolhido";

const ROTAS = [
  { to: "/", rotulo: "Mapa de alertas", descricao: "Painel principal", Icone: MapIcon },
  {
    to: "/como-funciona",
    rotulo: "Como funciona",
    descricao: "Fontes, regras e limites do dado",
    Icone: BookOpen,
  },
  {
    to: "/seja-guardiao",
    rotulo: "Seja um Guardião",
    descricao: "Cadastro público para receber alertas",
    Icone: ShieldPlus,
  },
] as const;

export function BarraLateral() {
  const [recolhido, setRecolhido] = useState(true);
  const {
    abrirAlertas,
    fecharAlertas,
    abrirEstatisticas,
    fecharEstatisticas,
    alertasAberto,
    estatisticasAberto,
  } = usePainel();

  useEffect(() => {
    try {
      setRecolhido(window.localStorage.getItem(CHAVE) !== "0");
    } catch {
      /* localStorage bloqueado: a barra segue recolhida. */
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset["rail"] = recolhido
      ? "recolhido"
      : "expandido";
  }, [recolhido]);

  const alternar = () => {
    setRecolhido((v) => {
      const proximo = !v;
      try {
        window.localStorage.setItem(CHAVE, proximo ? "1" : "0");
      } catch {
        /* sem persistência: a preferência vale só nesta visita. */
      }
      return proximo;
    });
  };

  return (
    <nav
      role="navigation"
      aria-label="Menu principal"
      className={`glass rail${recolhido ? " rail--recolhido" : ""}`}
    >
      <p className="rail-marca" aria-hidden={recolhido ? "true" : undefined}>
        {recolhido ? "GC" : "GeoCurupira"}
      </p>

      <ul className="rail-lista">
        <li>
          <Link
            to="/"
            className="rail-item"
            activeProps={{ className: "rail-item rail-item--atual" }}
            activeOptions={{ exact: true }}
            title={ROTAS[0].rotulo}
            aria-label={ROTAS[0].rotulo}
          >
            <MapIcon size={20} aria-hidden="true" />
            <span className="rail-item-texto">
              <span className="rail-item-rotulo">{ROTAS[0].rotulo}</span>
              <span className="rail-item-desc">{ROTAS[0].descricao}</span>
            </span>
          </Link>
        </li>

        {/* Alertas e Estatísticas não são rotas: alternam o conteúdo da coluna
         * direita. No desktop são mutuamente exclusivos — um substitui o outro. */}
        <li>
          <button
            type="button"
            className={`rail-item${alertasAberto ? " rail-item--atual" : ""}`}
            aria-pressed={alertasAberto}
            title="Alertas"
            aria-label="Alertas"
            onClick={() => {
              abrirAlertas();
              fecharEstatisticas();
            }}
          >
            <Bell size={20} aria-hidden="true" />
            <span className="rail-item-texto">
              <span className="rail-item-rotulo">Alertas</span>
              <span className="rail-item-desc">Lista de alertas do período</span>
            </span>
          </button>
        </li>

        <li>
          <button
            type="button"
            className={`rail-item${estatisticasAberto ? " rail-item--atual" : ""}`}
            aria-pressed={estatisticasAberto}
            title="Estatísticas"
            aria-label="Estatísticas"
            onClick={() => {
              abrirEstatisticas();
              fecharAlertas();
            }}
          >
            <BarChart3 size={20} aria-hidden="true" />
            <span className="rail-item-texto">
              <span className="rail-item-rotulo">Estatísticas</span>
              <span className="rail-item-desc">Série histórica de focos</span>
            </span>
          </button>
        </li>

        {ROTAS.slice(1).map(({ to, rotulo, descricao, Icone }) => (
          <li key={to}>
            <Link
              to={to}
              className="rail-item"
              activeProps={{ className: "rail-item rail-item--atual" }}
              title={rotulo}
              aria-label={rotulo}
            >
              <Icone size={20} aria-hidden="true" />
              <span className="rail-item-texto">
                <span className="rail-item-rotulo">{rotulo}</span>
                <span className="rail-item-desc">{descricao}</span>
              </span>
            </Link>
          </li>
        ))}

        <li className="rail-divisoria" role="separator" aria-orientation="horizontal" />

        <li>
          <Link
            to="/descadastrar"
            className="rail-item rail-item--discreto"
            activeProps={{
              className: "rail-item rail-item--discreto rail-item--atual",
            }}
            title="Descadastrar"
            aria-label="Descadastrar"
          >
            <UserMinus size={20} aria-hidden="true" />
            <span className="rail-item-texto">
              <span className="rail-item-rotulo">Descadastrar</span>
              <span className="rail-item-desc">Sair da lista de alertas</span>
            </span>
          </Link>
        </li>
      </ul>

      <button
        type="button"
        className="rail-item rail-alternar"
        onClick={alternar}
        aria-expanded={!recolhido}
        title={recolhido ? "Expandir menu" : "Recolher menu"}
        aria-label={recolhido ? "Expandir menu" : "Recolher menu"}
      >
        {recolhido ? (
          <PanelLeftOpen size={20} aria-hidden="true" />
        ) : (
          <PanelLeftClose size={20} aria-hidden="true" />
        )}
        <span className="rail-item-texto">
          <span className="rail-item-rotulo">Recolher menu</span>
        </span>
      </button>
    </nav>
  );
}
