import type { Alerta } from "../lib/alertas";
import {
  SEVERIDADE,
  formatarDataHora,
  formatarDistancia,
} from "../lib/alertas";

interface AlertCardProps {
  alerta: Alerta;
  municipioNome?: string | undefined;
  selecionado?: boolean;
  onAbrir: (alerta: Alerta) => void;
}

/* Distância exibida no card: "dentro da TI" quando o foco está no limite. */
export function textoDistancia(alerta: Alerta): string | null {
  if (alerta.tipo !== "FOCO_PROXIMO_TI") return null;
  if (alerta.gatilho.distancia_m === 0) return "dentro da TI";
  return formatarDistancia(alerta.gatilho.distancia_m);
}

/*
 * Card de alerta — ordem visual fixa:
 * 1. badge de severidade (ícone + rótulo, nunca só cor)
 * 2. nome da terra indígena afetada (elemento mais forte; É o botão que
 *    abre a ficha — sem interativo aninhado: o article é texto puro)
 * 3. linha secundária "distância · município/UF · data"
 * 4. UMA ação primária: "Preparar encaminhamento"
 */
export function AlertCard({
  alerta,
  municipioNome,
  selecionado = false,
  onAbrir,
}: AlertCardProps) {
  const severidade = SEVERIDADE[alerta.prioridade];
  const local = municipioNome ? `${municipioNome}/${alerta.uf}` : alerta.uf;
  const titulo =
    alerta.tipo === "FOCO_PROXIMO_TI"
      ? alerta.gatilho.ti_nome
      : `Reincidência de focos — ${local}`;
  const linhaSecundaria = [
    textoDistancia(alerta),
    local,
    formatarDataHora(alerta.criado_em),
  ]
    .filter(Boolean)
    .join(" · ");
  const resumoBadge =
    alerta.tipo === "FOCO_PROXIMO_TI"
      ? `fogo ${alerta.gatilho.distancia_m === 0 ? "dentro" : `a ${formatarDistancia(alerta.gatilho.distancia_m)}`} da Terra Indígena ${alerta.gatilho.ti_nome}`
      : `reincidência de focos de calor em ${local}`;

  return (
    <article
      className={`alert-card${selecionado ? " alert-card--selecionado" : ""}`}
      data-alerta-id={alerta.id}
    >
      <span
        className={`severity-badge ${severidade.classe}`}
        role="img"
        aria-label={`Alerta ${severidade.rotulo.toLowerCase()}: ${resumoBadge}`}
      >
        <span className="severity-badge-icon" aria-hidden="true">
          {severidade.icone}
        </span>
        {severidade.rotulo}
      </span>

      <h3 className="alert-card-ti">
        <button
          type="button"
          className="alert-card-ti-btn"
          aria-label={`Abrir ficha do alerta: ${titulo}`}
          onClick={() => onAbrir(alerta)}
        >
          {titulo}
        </button>
      </h3>

      <p className="alert-card-meta">{linhaSecundaria}</p>

      <button
        type="button"
        className="alert-card-action"
        onClick={() => onAbrir(alerta)}
      >
        Comunicar às autoridades
        {/* O painel não envia nada: quem envia é a pessoa, pelo canal oficial
         * do órgão. O subtexto impede que o clique seja lido como denúncia
         * feita. */}
        <small>abre o texto pronto para envio</small>
      </button>

    </article>
  );
}
