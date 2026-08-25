import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";

import { REGRA_ROTULO, SEVERIDADE } from "../lib/alertas";

interface Opcao {
  valor: string;
  rotulo: string;
}

const PERIODOS: Opcao[] = [
  { valor: "1", rotulo: "Últimas 24 horas" },
  { valor: "7", rotulo: "Últimos 7 dias" },
  { valor: "30", rotulo: "Últimos 30 dias" },
];

/*
 * Barra de filtros em pills de vidro. Cada filtro abre um menu suspenso;
 * a escolha vira parâmetro de URL e é aplicada NO SERVIDOR (PostgREST).
 * Teclado: setas navegam as opções; Esc ou seleção devolvem o foco ao pill.
 */
export function FilterBar({ ufs }: { ufs: string[] }) {
  const busca = useSearch({ from: "/" });
  const navigate = useNavigate({ from: "/" });
  const [aberto, setAberto] = useState<string | null>(null);
  const raizRef = useRef<HTMLDivElement>(null);
  const pillRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  /* Fecha ao clicar fora; Esc fecha e devolve o foco ao pill de origem. */
  useEffect(() => {
    if (!aberto) return;
    const aoClicarFora = (evento: MouseEvent) => {
      if (!raizRef.current?.contains(evento.target as Node)) setAberto(null);
    };
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        evento.preventDefault();
        setAberto(null);
        pillRefs.current[aberto]?.focus();
      }
    };
    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [aberto]);

  /* Ao abrir, o foco entra no menu na opção atualmente selecionada. */
  useEffect(() => {
    if (!aberto) return;
    const menu = raizRef.current?.querySelector<HTMLElement>(
      `.filter-menu[data-filtro="${aberto}"]`,
    );
    const opcaoAtual =
      menu?.querySelector<HTMLElement>('[aria-selected="true"]') ??
      menu?.querySelector<HTMLElement>('[role="option"]');
    opcaoAtual?.focus();
  }, [aberto]);

  const filtros: Array<{
    id: "uf" | "dias" | "tipo" | "prioridade";
    titulo: string;
    valorAtual: string;
    rotuloAtual: string;
    opcoes: Opcao[];
  }> = [
    {
      id: "uf",
      titulo: "UF",
      valorAtual: busca.uf,
      rotuloAtual: busca.uf || "Todas",
      opcoes: [
        { valor: "", rotulo: "Todas as UFs" },
        ...ufs.map((uf) => ({ valor: uf, rotulo: uf })),
      ],
    },
    {
      id: "dias",
      titulo: "Período",
      valorAtual: String(busca.dias),
      rotuloAtual:
        PERIODOS.find((p) => p.valor === String(busca.dias))?.rotulo ??
        "Últimos 30 dias",
      opcoes: PERIODOS,
    },
    {
      id: "tipo",
      titulo: "Regra",
      valorAtual: busca.tipo,
      rotuloAtual:
        (busca.tipo &&
          REGRA_ROTULO[busca.tipo as keyof typeof REGRA_ROTULO]) ||
        "Todas",
      opcoes: [
        { valor: "", rotulo: "Todas as regras" },
        { valor: "FOCO_PROXIMO_TI", rotulo: REGRA_ROTULO.FOCO_PROXIMO_TI },
        { valor: "REINCIDENCIA_H3", rotulo: REGRA_ROTULO.REINCIDENCIA_H3 },
      ],
    },
    {
      id: "prioridade",
      titulo: "Prioridade",
      valorAtual: busca.prioridade,
      rotuloAtual:
        (busca.prioridade &&
          SEVERIDADE[busca.prioridade as keyof typeof SEVERIDADE]?.rotulo) ||
        "Todas",
      opcoes: [
        { valor: "", rotulo: "Todas as prioridades" },
        { valor: "CRITICA", rotulo: SEVERIDADE.CRITICA.rotulo },
        { valor: "ALTA", rotulo: SEVERIDADE.ALTA.rotulo },
        { valor: "MEDIA", rotulo: SEVERIDADE.MEDIA.rotulo },
        { valor: "BAIXA", rotulo: SEVERIDADE.BAIXA.rotulo },
      ],
    },
  ];

  const aplicar = (id: string, valor: string) => {
    navigate({
      search: (anterior) => ({
        ...anterior,
        [id]: id === "dias" ? Number(valor) : valor,
      }),
    });
    setAberto(null);
    // Devolve o foco ao pill que abriu o menu.
    pillRefs.current[id]?.focus();
  };

  /* Setas/Home/End circulam pelas opções do menu aberto. */
  const aoTeclarMenu = (evento: ReactKeyboardEvent<HTMLDivElement>) => {
    const opcoes = Array.from(
      evento.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[role="option"]',
      ),
    );
    if (opcoes.length === 0) return;
    const atual = opcoes.indexOf(document.activeElement as HTMLButtonElement);
    let proximo: number | null = null;
    if (evento.key === "ArrowDown") {
      proximo = atual < 0 ? 0 : (atual + 1) % opcoes.length;
    } else if (evento.key === "ArrowUp") {
      proximo = atual < 0 ? opcoes.length - 1 : (atual - 1 + opcoes.length) % opcoes.length;
    } else if (evento.key === "Home") {
      proximo = 0;
    } else if (evento.key === "End") {
      proximo = opcoes.length - 1;
    }
    if (proximo !== null) {
      evento.preventDefault();
      opcoes[proximo]?.focus();
    }
  };

  return (
    <div
      ref={raizRef}
      className="filter-bar"
      role="group"
      aria-label="Filtros da lista de alertas"
    >
      {filtros.map((filtro) => {
        const ativo =
          filtro.id === "dias"
            ? filtro.valorAtual !== "30"
            : filtro.valorAtual !== "";
        return (
          <div className="filter-pill-wrap" key={filtro.id}>
            <button
              type="button"
              ref={(el) => {
                pillRefs.current[filtro.id] = el;
              }}
              className={`filter-pill${ativo ? " filter-pill--ativo" : ""}`}
              aria-haspopup="listbox"
              aria-expanded={aberto === filtro.id}
              onClick={() =>
                setAberto((atual) => (atual === filtro.id ? null : filtro.id))
              }
              onKeyDown={(evento) => {
                if (
                  (evento.key === "ArrowDown" || evento.key === "ArrowUp") &&
                  aberto !== filtro.id
                ) {
                  evento.preventDefault();
                  setAberto(filtro.id);
                }
              }}
            >
              <span>
                {filtro.titulo}
                {ativo || filtro.id === "dias" ? `: ${filtro.rotuloAtual}` : ""}
              </span>
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>

            {aberto === filtro.id && (
              <div
                className="glass filter-menu"
                role="listbox"
                data-filtro={filtro.id}
                aria-label={`Opções de ${filtro.titulo}`}
                onKeyDown={aoTeclarMenu}
              >
                {filtro.opcoes.map((opcao) => (
                  <button
                    key={opcao.valor || "todas"}
                    type="button"
                    role="option"
                    aria-selected={filtro.valorAtual === opcao.valor}
                    className={`filter-menu-opcao${
                      filtro.valorAtual === opcao.valor
                        ? " filter-menu-opcao--atual"
                        : ""
                    }`}
                    onClick={() => aplicar(filtro.id, opcao.valor)}
                  >
                    {opcao.rotulo}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
