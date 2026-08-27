import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import {
  contagemQueryOptions,
  coberturaQueryOptions,
  ultimoFocoQueryOptions,
} from "../lib/api";
import { carimboUTC } from "../lib/alertas";
import { MenuLateral } from "./MenuLateral";

/*
 * Os KPIs de severidade acompanham o MESMO filtro de período da lista
 * (criado_em >= agora - dias), e a janela é declarada abaixo do número.
 * O terceiro KPI mostra as TIs efetivamente alcançadas pela regra de
 * proximidade (fases Regularizada e Homologada), não o total da base.
 */
export function HeaderGlass({ dias }: { dias: number }) {
  const criticos = useQuery(contagemQueryOptions("CRITICA", dias));
  const altas = useQuery(contagemQueryOptions("ALTA", dias));
  const cobertura = useQuery(coberturaQueryOptions);
  const ultimoFoco = useQuery(ultimoFocoQueryOptions);

  const janela =
    dias === 1 ? "últimas 24 horas" : `últimos ${dias} dias`;

  const kpis = [
    {
      id: "criticos",
      label: "Alertas críticos",
      valor: criticos.data ?? null,
      destaqueCritico: true,
      sub: janela,
    },
    {
      id: "altas",
      label: "Alertas de prioridade alta",
      valor: altas.data ?? null,
      destaqueCritico: false,
      sub: janela,
    },
    {
      id: "tis",
      label: "Terras indígenas cobertas pela regra",
      valor: cobertura.data?.tis_cobertas_pela_regra ?? null,
      destaqueCritico: false,
      sub:
        cobertura.data != null
          ? `fases Regularizada e Homologada · ${cobertura.data.tis_na_base.toLocaleString("pt-BR")} na base`
          : "fases Regularizada e Homologada",
    },
  ];

  const carregando =
    criticos.isPending || altas.isPending || cobertura.isPending;
  const erro = criticos.isError || altas.isError || cobertura.isError;

  const carimbo = ultimoFoco.data ? carimboUTC(ultimoFoco.data) : null;

  return (
    <header className="glass app-header">
      <div className="app-header-top">
        <MenuLateral />
        <div className="app-header-title">
          <h1>GeoCurupira</h1>
          <p>
            O guardião da floresta: fogo dentro e perto das terras indígenas, e
            fogo que se repete no mesmo lugar. Brasil inteiro, com dados
            públicos do INPE, da FUNAI e do IBGE.
          </p>
        </div>

        {/* Ação secundária: contorno ciano, nunca compete com o mapa. */}
        <Link to="/seja-guardiao" className="btn-secundario app-header-cta">
          Seja um Guardião
        </Link>
      </div>

      <dl
        className="app-header-kpis"
        tabIndex={0}
        role="group"
        aria-label="Indicadores do painel, rolagem horizontal"
      >
        {kpis.map((kpi) => (
          <div className="kpi" key={kpi.id}>
            <dt>{kpi.label}</dt>
            <dd
              className={
                kpi.destaqueCritico && kpi.valor != null
                  ? "kpi-valor--critico"
                  : undefined
              }
              aria-label={
                kpi.valor != null
                  ? `${kpi.label}: ${kpi.valor} (${kpi.sub})`
                  : `${kpi.label}: aguardando dados`
              }
            >
              {kpi.valor != null ? kpi.valor.toLocaleString("pt-BR") : "—"}
              {/* dl > div só aceita dt/dd: a janela vive dentro do dd. */}
              <span className="kpi-janela" aria-hidden="true">
                {kpi.sub}
              </span>
            </dd>
          </div>
        ))}
      </dl>

      {/* Carimbo de hora real, lido da base — nunca adjetivo de estado. */}
      <p className="app-header-status">
        <span
          className={`status-dot${
            erro ? " status-dot--erro" : carregando ? "" : " status-dot--ok"
          }`}
          aria-hidden="true"
        />
        {erro
          ? "Falha na conexão com a base federal"
          : carimbo
            ? `Focos atualizados em ${carimbo}`
            : ultimoFoco.isPending
              ? "Consultando a data da última detecção…"
              : "Data da última detecção indisponível"}
      </p>
    </header>
  );
}
