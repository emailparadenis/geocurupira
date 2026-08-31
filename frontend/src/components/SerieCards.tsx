import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Flame, ShieldAlert } from "lucide-react";


import {
  kpiSerieQueryOptions,
  serieMensalQueryOptions,
  tisContagemQueryOptions,
} from "../lib/api";
import type { PontoSerie } from "../lib/api";
import { formatarDataHora } from "../lib/alertas";


/* "2026-08-01" → "agosto/2026" (parsing manual: sem deslocamento de fuso). */
function mesAno(iso: string): string {
  const [ano, mes] = iso.slice(0, 7).split("-");
  const nome = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(Number(ano), Number(mes) - 1, 1)));
  return `${nome}/${ano}`;
}

/* "2026-08-01" → "ago/26" (rótulo curto do gráfico). */
function mesCurto(iso: string): string {
  const ano = iso.slice(0, 4);
  const mes = iso.slice(5, 7);
  const nome = new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    timeZone: "UTC",
  })
    .format(new Date(Date.UTC(Number(ano), Number(mes) - 1, 1)))
    .replace(".", "");
  return `${nome}/${ano.slice(2)}`;
}

function dia(iso: string): number {
  return Number(iso.slice(8, 10));
}

const num = (v: number) => v.toLocaleString("pt-BR");

/* "2026-08-01" → "agosto de 2026". */
function mesAnoExtenso(iso: string): string {
  const [ano, mes] = iso.slice(0, 7).split("-");
  const nome = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(Number(ano), Number(mes) - 1, 1)));
  return `${nome} de ${ano}`;
}

/* "9,5% a mais" / "9,5% a menos" — sem sinal matemático, para leitura comum. */

function variacaoEmPalavras(atual: number, anterior: number): string | null {
  if (!anterior) return null;
  const pct = (atual / anterior - 1) * 100;
  const valor = Math.abs(pct).toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return `${valor}% ${pct >= 0 ? "a mais" : "a menos"}`;
}


/* ---------- Gráfico de 13 meses ---------- */

const L = 320;
const A = 132;
const PAD_X = 14;
const PAD_TOP = 16;
const PAD_BOT = 26;

function GraficoSerie({ pontos }: { pontos: PontoSerie[] }) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const idGradiente = `serie-area-${useId().replace(/:/g, "")}`;

  const { coordsFocos, coordsTi, indicePico, ticks } = useMemo(() => {
    const max = Math.max(...pontos.map((p) => p.focos), 1);
    const passo =
      pontos.length > 1 ? (L - PAD_X * 2) / (pontos.length - 1) : 0;
    const y = (v: number) =>
      A - PAD_BOT - (v / max) * (A - PAD_TOP - PAD_BOT);
    /* Rótulos do eixo Y: sempre derivados do máximo real da série. */
    const valores = [0, Math.round(max / 2), max];
    return {
      coordsFocos: pontos.map((p, i) => [PAD_X + i * passo, y(p.focos)] as const),
      coordsTi: pontos.map(
        (p, i) => [PAD_X + i * passo, y(p.focos_em_ti)] as const,
      ),
      indicePico: pontos.reduce(
        (melhor, p, i) => (p.focos > (pontos[melhor]?.focos ?? 0) ? i : melhor),
        0,
      ),
      ticks: valores.map((v) => ({ v, y: y(v) })),
    };
  }, [pontos]);


  const linha = (c: ReadonlyArray<readonly [number, number]>) =>
    c.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

  const ultimo = pontos.length - 1;
  const rotulados = new Set([0, indicePico, ultimo]);
  const p = ativo != null ? pontos[ativo] : null;

  /* Área sob a linha de TOTAL, fechada na base do gráfico. */
  const base = A - PAD_BOT;
  const areaPontos =
    coordsFocos.length > 1
      ? `${coordsFocos[0]![0].toFixed(1)},${base} ${linha(coordsFocos)} ${coordsFocos[coordsFocos.length - 1]![0].toFixed(1)},${base}`
      : "";

  /* Selos com o valor real: primeiro ponto e pico. Some um deles se ficarem
     próximos demais (evita sobreposição quando o pico é a ponta da série). */
  const clampX = (x: number) => Math.min(Math.max(x, 18), L - 18);
  const indicesSelo = indicePico > 1 ? [0, indicePico] : [indicePico];


  return (
    <div className="serie-grafico">
      <svg
        viewBox={`0 0 ${L} ${A}`}
        className="serie-svg"
        role="img"
        aria-label={`Focos de calor por mês nos últimos ${pontos.length} meses. O último mês está parcial.`}
      >
        <defs>
          <linearGradient id={idGradiente} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--serie-verde)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--serie-verde)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Grade do eixo Y: 0, metade e máximo reais da série. */}
        {ticks.map((t) => (
          <g key={t.v} aria-hidden="true">
            <line
              className="serie-grade"
              x1={PAD_X}
              x2={L - PAD_X}
              y1={t.y}
              y2={t.y}
            />
            <text className="serie-eixo" x={PAD_X} y={t.y - 3}>
              {num(t.v)}
            </text>
          </g>
        ))}

        {/* Preenchimento translúcido sob a linha de TOTAL (só ela). */}
        {areaPontos && (
          <polygon
            className="serie-area"
            points={areaPontos}
            fill={`url(#${idGradiente})`}
            aria-hidden="true"
          />
        )}



        {/* Total de focos: sólido até o penúltimo mês, tracejado no parcial.
            O traço entra uma única vez (draw-fan); nada fica em loop. */}

        <polyline
          className="serie-linha serie-linha--total serie-traco"
          pathLength={1}
          points={linha(coordsFocos.slice(0, ultimo))}
          fill="none"
        />
        <polyline
          className="serie-linha serie-linha--total serie-linha--parcial serie-fan-in"
          style={{ animationDelay: "900ms" }}
          points={linha(coordsFocos.slice(ultimo - 1))}
          fill="none"
        />
        <polyline
          className="serie-linha serie-linha--ti serie-traco"
          pathLength={1}
          points={linha(coordsTi.slice(0, ultimo))}
          fill="none"
        />
        <polyline
          className="serie-linha serie-linha--ti serie-linha--parcial serie-fan-in"
          style={{ animationDelay: "900ms" }}
          points={linha(coordsTi.slice(ultimo - 1))}
          fill="none"
        />

        {coordsFocos.map(([x, y], i) => (
          <g key={pontos[i]!.mes}>
            {rotulados.has(i) && (
              <text
                className="serie-rotulo serie-fan-in"
                style={{ animationDelay: `${700 + i * 26}ms` }}
                x={Math.min(Math.max(x, 18), L - 18)}
                y={A - 8}
                textAnchor="middle"
              >
                {mesCurto(pontos[i]!.mes)}
              </text>
            )}
            <circle
              className={`serie-ponto serie-fan-in${ativo === i ? " serie-ponto--ativo" : ""}`}
              style={{ animationDelay: `${420 + i * 26}ms` }}
              cx={x}
              cy={y}
              r={ativo === i ? 4 : 2.4}
            />
            <rect
              className="serie-alvo"
              x={x - 11}
              y={PAD_TOP - 10}
              width={22}
              height={A - PAD_TOP - PAD_BOT + 20}
              aria-hidden="true"
              onMouseEnter={() => setAtivo(i)}
              onMouseLeave={() => setAtivo(null)}
            />
          </g>
        ))}

        {/* Selos com o valor real (dado medido, nunca projeção). */}
        {indicesSelo.map((i) => {
          const c = coordsFocos[i];
          const ponto = pontos[i];
          if (!c || !ponto) return null;
          const texto = `${num(ponto.focos)} focos`;
          const largura = texto.length * 6 + 12;
          const cx = Math.min(Math.max(c[0], largura / 2 + 2), L - largura / 2 - 2);
          const cy = Math.max(c[1] - 16, PAD_TOP - 4);
          return (
            <g key={`selo-${ponto.mes}`} aria-hidden="true">
              <rect
                className="serie-selo-caixa"
                x={cx - largura / 2}
                y={cy - 10}
                width={largura}
                height={16}
                rx={8}
              />
              <text
                className="serie-selo-texto"
                x={cx}
                y={cy + 1.5}
                textAnchor="middle"
              >
                {texto}
              </text>
            </g>
          );
        })}

      </svg>

      <details className="serie-tabela">
        <summary>Ver os números mês a mês</summary>
        <table>
          <caption className="sr-only">
            Focos de calor por mês, últimos {pontos.length} meses
          </caption>
          <thead>
            <tr>
              <th scope="col">Mês</th>
              <th scope="col">Focos de calor</th>
              <th scope="col">Focos em terra indígena</th>
            </tr>
          </thead>
          <tbody>
            {pontos.map((item, i) => (
              <tr key={item.mes}>
                <th scope="row">
                  {mesAno(item.mes)}{i === ultimo ? " (parcial)" : ""}
                </th>
                <td>{num(item.focos)}</td>
                <td>{num(item.focos_em_ti)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      <p className="serie-tooltip" role="status">
        {p
          ? `${mesAno(p.mes)} · ${num(p.focos)} focos · ${num(p.focos_em_ti)} em TI${ativo === ultimo ? " · parcial" : ""}`
          : "Abra “Ver os números mês a mês” para a tabela completa"}
      </p>

      <p className="serie-legenda">
        Linha grossa: total de focos. Linha fina: focos dentro de terras
        indígenas. Traço tracejado: último mês parcial.
      </p>
    </div>
  );
}

/* ---------- Card de vidro na pilha do mapa ----------
 * Nasce RECOLHIDO em todos os tamanhos: o mapa é o conteúdo principal.
 * O <summary> se comporta como botão: rótulo curto, seta que gira e o
 * estado dito por extenso para leitor de tela. */

export function SeriePainel({ visivel }: { visivel: boolean }) {
  const [aberto, setAberto] = useState(true);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  /* Reabre o card quando o menu o torna visível novamente. */
  useEffect(() => {
    if (visivel) {
      setAberto(true);
      if (detailsRef.current) {
        detailsRef.current.open = true;
      }
    }
  }, [visivel]);

  return (
    <details
      id="estatisticas"
      ref={detailsRef}
      className="glass serie-painel"
      open={aberto}
      onToggle={(e) => setAberto((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary className="serie-painel-summary">
        <svg
          className="serie-painel-seta"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
        Estatísticas
        <span className="sr-only">
          {aberto
            ? " — recolher estatísticas de focos de calor no Brasil"
            : " — mostrar estatísticas de focos de calor no Brasil"}
        </span>
      </summary>
      <div className="serie-painel-corpo">
        <SerieCards />
      </div>
    </details>
  );
}


/* ---------- Faixa de cards de série histórica ---------- */



export function SerieCards() {
  const kpi = useQuery(kpiSerieQueryOptions);
  const serie = useQuery(serieMensalQueryOptions);
  const tis = useQuery(tisContagemQueryOptions);

  if (kpi.isPending || serie.isPending) {
    return (
      <div className="serie-strip" aria-label="Carregando série histórica">
        {[0, 1, 2, 3].map((i) => (
          <div className="glass serie-card" key={i} aria-hidden="true">
            <span className="skeleton-linha skeleton-linha--titulo" />
            <span className="skeleton-linha skeleton-linha--meta" />
          </div>
        ))}
      </div>
    );
  }

  if (kpi.isError || serie.isError || !kpi.data) {
    return (
      <p className="serie-nota" role="alert">
        A série histórica de focos não pôde ser carregada agora. Nenhum número
        é exibido sem resposta da base federal.
      </p>
    );
  }

  const d = kpi.data;
  const pontos = serie.data ?? [];
  const mesCorrente = mesAno(d.periodo_inicio);
  const pctTi = d.focos_12_meses_calendario
    ? (
        (d.focos_em_ti_12_meses_calendario / d.focos_12_meses_calendario) *
        100
      ).toLocaleString("pt-BR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })
    : null;

  return (
    <section className="serie-bloco" aria-label="Série histórica de focos de calor">
      <div
        className="serie-strip"
        tabIndex={0}
        role="group"
        aria-label="Cards da série histórica, rolagem horizontal"
      >
        <article className="glass serie-card serie-tile">
          <p className="serie-tile-topo">
            <Flame className="serie-tile-icone" size={16} aria-hidden="true" />
            <span>Mês corrente</span>
          </p>
          <p className="serie-num">
            <strong>{num(d.focos_periodo)}</strong> focos de calor no Brasil
          </p>
          <p className="serie-linha-mes">
            {dia(d.periodo_inicio)} a {dia(d.dados_ate)} de{" "}
            {mesAnoExtenso(d.periodo_inicio)} —{" "}
            <strong>mês ainda em andamento</strong>
          </p>
          <p className="serie-apoio">
            {variacaoEmPalavras(
              d.focos_periodo,
              d.focos_periodo_ano_anterior,
            ) ?? "—"}{" "}
            que os {num(d.focos_periodo_ano_anterior)} do mesmo período de{" "}
            {mesAnoExtenso(
              `${Number(d.periodo_inicio.slice(0, 4)) - 1}${d.periodo_inicio.slice(4)}`,
            )}
          </p>
        </article>


        <article className="glass serie-card serie-tile">
          <p className="serie-tile-topo">
            <CalendarDays
              className="serie-tile-icone"
              size={16}
              aria-hidden="true"
            />
            <span>12 meses de calendário</span>
          </p>
          <p className="serie-num">
            <strong>{num(d.focos_12_meses_calendario)}</strong> focos
          </p>
          <p className="serie-apoio">
            12 meses de calendário, de {mesAno(d.janela_12m_inicio)} a{" "}
            {mesCorrente}
          </p>
        </article>

        <article className="glass serie-card serie-tile">
          <p className="serie-tile-topo">
            <ShieldAlert
              className="serie-tile-icone"
              size={16}
              aria-hidden="true"
            />
            <span>Dentro de terras indígenas</span>
          </p>
          <p className="serie-num">
            <strong>{num(d.focos_em_ti_12_meses_calendario)}</strong> focos
            dentro de terras indígenas
          </p>
          <p className="serie-apoio">
            {pctTi ? <strong>{pctTi}%</strong> : "—"} do total do período ·{" "}
            {tis.data != null ? num(tis.data) : "—"} TIs da camada nacional da
            FUNAI
          </p>
        </article>

        <article className="glass serie-card serie-tile serie-card--grafico">
          <p className="serie-apoio">Focos por mês · último mês parcial</p>

          {pontos.length > 1 ? (
            <GraficoSerie pontos={pontos} />
          ) : (
            <p className="serie-apoio">Série mensal indisponível agora.</p>
          )}
        </article>
      </div>

      <p className="serie-nota">
        Contamos só os focos do satélite AQUA (sensor MODIS, código AQUA_M-T
        no INPE). Ele é o satélite de referência: o INPE usa sempre o mesmo
        satélite para poder comparar um ano com o outro. Se somássemos todos
        os satélites do Programa Queimadas, o número seria muitas vezes maior,
        porque vários satélites veem o mesmo incêndio em passagens diferentes
        e cada passagem vira um registro. Número maior não quer dizer mais
        fogo. Dados até {formatarDataHora(d.dados_ate)}.
      </p>

    </section>
  );
}
