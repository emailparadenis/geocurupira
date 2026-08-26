import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { Alerta } from "../lib/alertas";
import {
  SEVERIDADE,
  formatarDataHora,
  formatarDataHoraPartes,
  formatarDistancia,
  partesEmFuso,
  rotuloSatelite,
} from "../lib/alertas";
import { textoDistancia } from "./AlertCard";

interface AlertDetailProps {
  alerta: Alerta;
  municipioNome?: string | undefined;
  onClose: () => void;
}

/*
 * Caminhos institucionais oficiais. Regra editorial: o painel PREPARA o
 * encaminhamento — nunca afirmar que "envia" ou "aciona" o órgão.
 */
const ORGAOS = [
  {
    id: "mpf",
    titulo: "Comunicar ao Ministério Público Federal",
    apoio:
      "O MPF pode instaurar procedimento para apurar danos em terras indígenas.",
    canal:
      "Canal oficial: Sala de Atendimento ao Cidadão — mpf.mp.br/servicos/mpf-servicos.",
    /* URL final verificada (a antiga /mpfservicos passava por 302 e 301). */
    url: "https://www.mpf.mp.br/servicos/mpf-servicos",
    rotuloLink: "Abrir a Sala de Atendimento ao Cidadão do MPF (site externo)",
    destinatario: "Ministério Público Federal",
  },
  {
    id: "funai",
    titulo: "Informar a FUNAI",
    apoio: "A FUNAI coordena a proteção territorial das terras indígenas.",
    canal:
      "Canal oficial: Fala.BR (falabr.cgu.gov.br/web/home), selecionando FUNAI — ou a Coordenação Regional da terra indígena.",
    /* URL final verificada (falabr.cgu.gov.br redireciona duas vezes). */
    url: "https://falabr.cgu.gov.br/web/home",
    rotuloLink: "Abrir o Fala.BR para falar com a FUNAI (site externo)",
    destinatario: "FUNAI",
  },
  {
    id: "ibama",
    titulo: "Denunciar ao IBAMA",
    apoio: "O IBAMA fiscaliza e autua infrações ambientais.",
    canal:
      "Canal oficial: Linha Verde 0800 61 8080 ou Fala.BR (falabr.cgu.gov.br/web/home), selecionando IBAMA.",
    url: "https://falabr.cgu.gov.br/web/home",
    rotuloLink: "Abrir o Fala.BR para falar com o IBAMA (site externo)",
    destinatario: "IBAMA",
  },
] as const;

/*
 * Texto exibido e anunciado para o botão de envio automático (indisponível).
 * Não existe parceria com MPF, FUNAI ou IBAMA — o texto não pode sugerir uma.
 */
const AVISO_ENVIO =
  "O Guardião da Floresta não envia mensagens a nenhum órgão. O painel monta o texto e você envia por conta própria.";

/*
 * mailto: com assunto e corpo prontos e DESTINATÁRIO VAZIO — os órgãos
 * recebem por formulário oficial, não por caixa de email divulgada.
 * Limite prático de URL: acima de 1800 caracteres o corpo é encurtado e o
 * botão "Copiar" continua sendo o caminho completo.
 */
const LIMITE_MAILTO = 1800;

function montarMailto(assunto: string, corpo: string): string {
  let corpoFinal = corpo;
  const montar = (texto: string) =>
    `mailto:?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto)}`;
  if (montar(corpoFinal).length > LIMITE_MAILTO) {
    const sobra = corpo.slice(0, 900);
    corpoFinal = `${sobra}\n\n[Texto encurtado para caber no email. Use "Copiar texto do encaminhamento" para a versão completa.]`;
  }
  return montar(corpoFinal);
}

/* Texto "O que aconteceu" gerado dos campos do gatilho. */
function descreverOcorrencia(alerta: Alerta): string {
  if (alerta.tipo === "FOCO_PROXIMO_TI") {
    const { ti_nome, etnia, distancia_m, satelite, data_hora_foco } =
      alerta.gatilho;
    const { data, hora } = formatarDataHoraPartes(data_hora_foco);
    const onde = distancia_m === 0 ? "dentro" : "nas proximidades";
    const etniaTexto = etnia ? ` (etnia ${etnia})` : "";
    return `Foco de calor detectado pelo satélite ${rotuloSatelite(satelite)} em ${data} às ${hora}, ${onde} da Terra Indígena ${ti_nome}${etniaTexto}.`;
  }
  const { total_focos_30d, ultimo_foco } = alerta.gatilho;
  return `${total_focos_30d.toLocaleString("pt-BR")} focos de calor detectados na mesma área nos últimos 30 dias; o mais recente em ${formatarDataHora(ultimo_foco)}.`;
}

function formatarCoordenadas(alerta: Alerta): string | null {
  if (!alerta.geom) return null;
  const [lng, lat] = alerta.geom.coordinates;
  const latTxt = `${Math.abs(lat).toLocaleString("pt-BR", { maximumFractionDigits: 4, minimumFractionDigits: 4 })}° ${lat >= 0 ? "N" : "S"}`;
  const lngTxt = `${Math.abs(lng).toLocaleString("pt-BR", { maximumFractionDigits: 4, minimumFractionDigits: 4 })}° ${lng >= 0 ? "L" : "O"}`;
  return `${latTxt}, ${lngTxt}`;
}

/* Coordenadas em decimal com ponto — formato que o procurador cola no GIS. */
function coordenadasDecimais(alerta: Alerta): string | null {
  if (!alerta.geom) return null;
  const [lng, lat] = alerta.geom.coordinates;
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

const ASSINATURA_ENVIO = `QUEM ESTÁ ENVIANDO (preencher antes de enviar)
Nome:
Vínculo (morador, liderança, associação, órgão, cidadão):
Município/UF:
Telefone ou email para contato:
O que você sabe sobre este fogo, se souber alguma coisa (opcional):`;

const RESSALVA_FOCO = `Foco de calor é uma anomalia térmica registrada por satélite. Indica fogo
com alta probabilidade, mas não mede a área queimada, não distingue fogo
criminoso de queima autorizada e não identifica autoria.`;

const O_QUE_E = `O QUE ESTA MENSAGEM É E O QUE NÃO É
Esta mensagem foi montada por um painel público a partir de dados abertos
federais e está sendo enviada pela pessoa identificada abaixo. O Guardião da
Floresta não comunica nada automaticamente a MPF, FUNAI ou IBAMA: nenhum
órgão foi acionado por este sistema.`;

/*
 * Dois modelos, escolhidos por alerta.tipo. A reincidência NÃO tem terra
 * indígena associada — usar o modelo de TI para ela produziria campo vazio
 * ou, pior, preenchido por engano.
 * Nada aqui afirma que a mensagem foi expedida: ela é PREPARADA para envio.
 */
function textoEncaminhamento(
  alerta: Alerta,
  municipioNome: string | undefined,
  destinatario: string,
): string {
  const local = municipioNome ? `${municipioNome}/${alerta.uf}` : alerta.uf;
  const coordenadas = formatarCoordenadas(alerta) ?? "não disponível";
  const decimais = coordenadasDecimais(alerta) ?? "não disponível";
  const criado = partesEmFuso(alerta.criado_em, "UTC");
  const criadoUtc = `${criado.data}, ${criado.hora}`;

  if (alerta.tipo === "FOCO_PROXIMO_TI") {
    const { ti_nome, ti_fase, etnia, distancia_m, satelite, data_hora_foco } =
      alerta.gatilho;
    const utc = partesEmFuso(data_hora_foco, "UTC");
    const brasilia = partesEmFuso(data_hora_foco, "America/Sao_Paulo");
    const dentro = distancia_m === 0;
    const ondeTexto = dentro
      ? "dentro dos limites da"
      : `a ${formatarDistancia(distancia_m)} da`;
    return `COMUNICAÇÃO DE ALERTA SOCIOAMBIENTAL
Preparada para envio ao ${destinatario}

Identificador do alerta: ${alerta.id}
Local: ${local} (código IBGE ${alerta.municipio_ibge})
Ocorrência: foco de calor detectado ${ondeTexto} Terra Indígena ${ti_nome}
Detecção: ${utc.data}, ${utc.hora} UTC (${brasilia.hora} em Brasília)
Prioridade atribuída pelo sistema: ${SEVERIDADE[alerta.prioridade].rotulo}
Critério: ${
      dentro
        ? "o foco caiu dentro do limite da terra indígena"
        : "o foco caiu a menos de 5 km do limite"
    }

TERRA INDÍGENA
Nome: ${ti_nome}
Etnia: ${etnia ?? "não informada na camada da FUNAI"}
Fase administrativa (FUNAI): ${ti_fase}
Distância do foco ao limite da TI: ${
      dentro ? "0 m (dentro do polígono)" : formatarDistancia(distancia_m)
    }

FOCO DE CALOR
${RESSALVA_FOCO}
Satélite e sensor: AQUA, sensor MODIS (código INPE: ${satelite}, satélite de referência)
Data e hora da detecção: ${utc.data}, ${utc.hora} UTC
Coordenadas: ${coordenadas}
Mesmas coordenadas em formato decimal: ${decimais}
Sistema de referência: SIRGAS 2000 (EPSG:4674)
Precisão: o pixel do sensor MODIS cobre cerca de 1 km de lado. A coordenada
é o centro do pixel, não o ponto exato do fogo.

COMO CONFERIR NA FONTE
Foco: INPE, Programa Queimadas, satélite de referência AQUA_M-T
      terrabrasilis.dpi.inpe.br/queimadas/portal/
Limite da TI: FUNAI, camada pública de terras indígenas — geoserver.funai.gov.br
Município: malha municipal IBGE 2022

COMO ESTE ALERTA FOI GERADO
Regra automática que cruza focos de calor com limites de terras indígenas.
Considera apenas TIs nas fases Regularizada e Homologada, focos das últimas
24 horas e distância de até 5 km do limite. Alerta gerado pelo sistema em
${criadoUtc} UTC.

${O_QUE_E}
O alerta registra a convergência entre um foco de calor e o limite de uma
terra indígena. Não afirma ilegalidade, não atribui autoria e não substitui
vistoria em campo.

${ASSINATURA_ENVIO}`;
  }

  const { h3_index, total_focos_30d, ultimo_foco } = alerta.gatilho;
  const ultimo = partesEmFuso(ultimo_foco, "UTC");
  return `COMUNICAÇÃO DE ALERTA SOCIOAMBIENTAL
Fogo repetido no mesmo lugar
Preparada para envio ao ${destinatario}

Identificador do alerta: ${alerta.id}
Local: ${local} (código IBGE ${alerta.municipio_ibge})
Ocorrência: ${total_focos_30d.toLocaleString("pt-BR")} focos de calor nos últimos 30 dias dentro de uma
            mesma área de cerca de 0,74 km²
Foco mais recente: ${ultimo.data}, ${ultimo.hora} UTC
Prioridade atribuída pelo sistema: ALTA
Critério: repetição de focos na mesma célula em 30 dias

ÁREA
Coordenadas do centro do agrupamento: ${coordenadas}
Mesmas coordenadas em formato decimal: ${decimais}
Sistema de referência: SIRGAS 2000 (EPSG:4674)
Célula H3, resolução 8: ${h3_index}
H3 é uma grade de hexágonos usada para agrupar pontos próximos. Na resolução
8, cada hexágono tem cerca de 0,74 km². O código acima identifica o hexágono
e permite reproduzir exatamente o recorte usado.
Focos de calor no hexágono nos últimos 30 dias: ${total_focos_30d.toLocaleString("pt-BR")}

FOCOS DE CALOR
${RESSALVA_FOCO}
Satélite e sensor: AQUA, sensor MODIS (código INPE: AQUA_M-T, satélite de
referência). Focos de outros satélites não entram nesta contagem.

COMO CONFERIR NA FONTE
Focos: INPE, Programa Queimadas — terrabrasilis.dpi.inpe.br/queimadas/portal/
Município: malha municipal IBGE 2022

COMO ESTE ALERTA FOI GERADO
Regra automática que agrupa focos por hexágono e dispara a partir de 3 focos
em 30 dias, no máximo um alerta por hexágono por semana. O limiar é baixo de
propósito, para não perder início de reincidência: três focos em 30 dias podem
corresponder a queima de manejo, e a checagem em campo é o que separa um caso
do outro. Alerta gerado pelo sistema em ${criadoUtc} UTC.
Esta regra não considera terras indígenas: ela observa repetição de fogo em
qualquer ponto do território nacional.

${O_QUE_E}
Não afirma ilegalidade, não atribui autoria e não substitui vistoria em campo.

${ASSINATURA_ENVIO}`;
}


/* Copia para a área de transferência, com alternativa para navegadores antigos. */
async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = texto;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/*
 * Ficha do alerta: bottom sheet no mobile, painel sobreposto no desktop.
 * Ao abrir, o foco vai para o botão de fechar; ao fechar (Esc ou botão),
 * o foco retorna ao card de origem (gerenciado pelo AlertsPanel).
 */
export function AlertDetail({ alerta, municipioNome, onClose }: AlertDetailProps) {
  const severidade = SEVERIDADE[alerta.prioridade];
  const local = municipioNome ? `${municipioNome}/${alerta.uf}` : alerta.uf;
  const titulo =
    alerta.tipo === "FOCO_PROXIMO_TI"
      ? alerta.gatilho.ti_nome
      : `Reincidência de focos — ${local}`;
  const distancia = textoDistancia(alerta);
  const linhaSecundaria = [distancia, local, formatarDataHora(alerta.criado_em)]
    .filter(Boolean)
    .join(" · ");
  const coordenadas = formatarCoordenadas(alerta);
  const resumoBadge =
    alerta.tipo === "FOCO_PROXIMO_TI"
      ? `fogo ${alerta.gatilho.distancia_m === 0 ? "dentro" : `a ${formatarDistancia(alerta.gatilho.distancia_m)}`} da Terra Indígena ${alerta.gatilho.ti_nome}`
      : `reincidência de focos de calor em ${local}`;

  const statusDistancia =
    alerta.tipo === "FOCO_PROXIMO_TI"
      ? alerta.gatilho.distancia_m === 0
        ? "Foco dentro do limite da terra indígena."
        : `Foco fora do limite, a ${distancia} da terra indígena.`
      : "Área de reincidência definida por célula H3 do gradeado de monitoramento.";

  const fecharRef = useRef<HTMLButtonElement>(null);
  const raizRef = useRef<HTMLDivElement>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  const avisosRotaId = useId();

  useEffect(() => {
    fecharRef.current?.focus();
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") onClose();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onClose]);

  /*
   * Focus trap real: enquanto a ficha está aberta, todo o restante da
   * página fica inerte (sem foco, clique ou leitura por tecnologia
   * assistiva) e a rolagem do body é bloqueada. Ao fechar, tudo é
   * restaurado — o retorno do foco ao card de origem fica no AlertsPanel.
   */
  useEffect(() => {
    const alvo = raizRef.current;
    if (!alvo) return;
    const vizinhos = Array.from(document.body.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== alvo,
    );
    for (const el of vizinhos) el.inert = true;
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      for (const el of vizinhos) el.inert = false;
      document.body.style.overflow = overflowAnterior;
    };
  }, []);

  useEffect(() => {
    if (!copiado) return;
    const timer = setTimeout(() => setCopiado(null), 2500);
    return () => clearTimeout(timer);
  }, [copiado]);

  const aoCopiar = async (orgaoId: string, destinatario: string) => {
    const ok = await copiarTexto(
      textoEncaminhamento(alerta, municipioNome, destinatario),
    );
    if (ok) setCopiado(orgaoId);
  };

  /* Portal no body: a ficha sai da árvore inerte e o inert isola o resto. */
  if (typeof document === "undefined") return null;
  return createPortal(
    <div ref={raizRef}>
      <div
        className="alert-detail-backdrop"
        aria-hidden="true"
        onClick={onClose}
      />
      <section
        className="glass alert-detail"
        role="dialog"
        aria-modal="true"
        aria-label={`Ficha do alerta: ${titulo}`}
      >
        <span className="sheet-handle-bar alert-detail-handle" aria-hidden="true" />

        <div className="alert-detail-head">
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
          <button
            type="button"
            className="alert-detail-close"
            aria-label="Fechar ficha do alerta"
            onClick={onClose}
            ref={fecharRef}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <h2 className="alert-detail-ti">{titulo}</h2>
        <p className="alert-card-meta">{linhaSecundaria}</p>

        <div className="alert-detail-sections">
          <section className="detail-section">
            <h3>O que aconteceu</h3>
            <p className="detail-text">{descreverOcorrencia(alerta)}</p>
          </section>

          <section className="detail-section">
            <h3>Onde</h3>
            <p className="detail-text">
              {local}
              {coordenadas ? ` · ${coordenadas}` : ""}
            </p>
            <p className="detail-text">{statusDistancia}</p>
          </section>

          <section className="detail-section">
            <h3>Ação institucional</h3>

            {/*
              Rota até o local: o formato dir/?api=1&destination= deixa o
              próprio Google Maps usar a posição do aparelho como origem — este
              painel não pede permissão de geolocalização nem vê a posição.
            */}
            {alerta.geom ? (
              <div className="acao-rota">
                <a
                  className="acao-link acao-rota-link"
                  href={`https://www.google.com/maps/dir/?api=1&destination=${alerta.geom.coordinates[1]},${alerta.geom.coordinates[0]}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-describedby={avisosRotaId}
                >
                  Como chegar até o local
                  <span className="sr-only"> (abre site externo)</span>
                </a>
                <div className="acao-rota-avisos" id={avisosRotaId}>
                  <p>
                    {alerta.tipo === "FOCO_PROXIMO_TI"
                      ? "A rota leva ao centro do pixel do satélite, com cerca de 1 km de imprecisão — não é o endereço do fogo."
                      : "A rota leva ao centro da célula H3 do agrupamento (cerca de 0,74 km²) — não é o endereço do fogo."}
                  </p>
                  <p>
                    O foco pode já ter se apagado ou mudado de lugar desde a
                    detecção. Não se aproxime de fogo ativo sem equipamento e
                    treinamento.
                  </p>
                </div>
              </div>
            ) : null}


            {/*
              Botão principal desabilitado: aria-disabled (não `disabled`)
              para continuar focalizável e anunciar o motivo, que fica ligado
              por aria-describedby e também visível abaixo do botão.
              Nenhum estado da interface diz ou sugere "alerta enviado".
            */}
            <div className="acao-enviar-bloco">
              <button
                type="button"
                className="btn-primary acao-enviar"
                aria-disabled="true"
                aria-describedby="acao-enviar-aviso"
                onClick={(evento) => {
                  evento.preventDefault();
                  evento.stopPropagation();
                }}
              >
                Envio automático (indisponível)
              </button>
              <p className="acao-enviar-aviso" id="acao-enviar-aviso">
                {AVISO_ENVIO}
              </p>
            </div>

            <p className="acao-intro">
              O painel prepara o texto do encaminhamento com os dados deste
              alerta; o envio é feito por você, no canal oficial de cada órgão.
            </p>
            <ul className="acao-list">
              {ORGAOS.map((orgao) => {
                const corpo = textoEncaminhamento(
                  alerta,
                  municipioNome,
                  orgao.destinatario,
                );
                const assunto = `Comunicação de alerta socioambiental — ${titulo}`;
                return (
                  <li className="acao-card" key={orgao.id}>
                    <h4>{orgao.titulo}</h4>
                    <p className="acao-apoio">{orgao.apoio}</p>
                    <p className="acao-canal">{orgao.canal}</p>
                    <div className="acao-acoes">
                      <button
                        type="button"
                        className={`acao-copiar${
                          copiado === orgao.id ? " acao-copiar--ok" : ""
                        }`}
                        onClick={() =>
                          void aoCopiar(orgao.id, orgao.destinatario)
                        }
                      >
                        {copiado === orgao.id
                          ? "Texto copiado"
                          : "Copiar texto do encaminhamento"}
                      </button>
                      <a
                        className="acao-copiar acao-email"
                        href={montarMailto(assunto, corpo)}
                        aria-label={`Abrir seu programa de email com o texto do encaminhamento para ${orgao.destinatario}, sem destinatário preenchido`}
                      >
                        Abrir no e-mail
                      </a>
                      <a
                        className="acao-link"
                        href={orgao.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={orgao.rotuloLink}
                      >
                        Abrir canal oficial
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M7 17L17 7" />
                          <path d="M8 7h9v9" />
                        </svg>
                      </a>
                    </div>
                    <p className="acao-email-nota">
                      Abre seu programa de email com o texto pronto. O
                      destinatário fica em branco: os órgãos recebem pelos
                      canais oficiais acima.
                    </p>
                    <p className="sr-only" role="status">
                      {copiado === orgao.id
                        ? `Texto do encaminhamento para ${orgao.destinatario} copiado.`
                        : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </section>
    </div>,
    document.body,
  );
}
