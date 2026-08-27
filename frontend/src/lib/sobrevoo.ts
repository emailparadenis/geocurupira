/*
 * Sobrevoo — seleção das paradas e textos das legendas.
 * Nada aqui inventa dado: todo texto de apoio sai do próprio alerta.
 */
import type { Alerta } from "./alertas";
import {
  SEVERIDADE,
  formatarDataHora,
  formatarDistancia,
  ordenarAlertas,
  rotuloSatelite,
} from "./alertas";

export const MAX_PARADAS = 6;

/*
 * Dispersão geográfica: ~1,4° de separação euclidiana (~150 km) entre
 * paradas, e nunca dois alertas do mesmo município. Sem isso o sobrevoo
 * mostraria seis vezes o mesmo incêndio e passaria a ideia falsa de que o
 * país inteiro está representado ali.
 */
const SEPARACAO_GRAUS = 1.4;

export function selecionarParadas(
  alertas: Alerta[],
  maximo: number = MAX_PARADAS,
): Alerta[] {
  const candidatos = ordenarAlertas(alertas).filter((a) => a.geom);
  const escolhidos: Alerta[] = [];
  const municipios = new Set<string>();

  for (const alerta of candidatos) {
    if (escolhidos.length >= maximo) break;
    if (alerta.municipio_ibge && municipios.has(alerta.municipio_ibge)) continue;
    const [lng, lat] = alerta.geom!.coordinates;
    const longe = escolhidos.every((e) => {
      const [l2, a2] = e.geom!.coordinates;
      return Math.hypot(lng - l2, lat - a2) >= SEPARACAO_GRAUS;
    });
    if (!longe) continue;
    escolhidos.push(alerta);
    if (alerta.municipio_ibge) municipios.add(alerta.municipio_ibge);
  }

  return escolhidos;
}

export interface PassoSobrevoo {
  titulo: string;
  detalhe: string;
}

/*
 * Quatro passos do pipeline preenchidos com o dado REAL do alerta. Para a
 * regra de reincidência não existe TI nem distância: o texto diz o que existe
 * (célula H3, contagem de focos), nunca um campo em branco maquiado.
 */
export function passosDoAlerta(
  alerta: Alerta,
  municipioNome?: string,
): PassoSobrevoo[] {
  const local = municipioNome
    ? `${municipioNome}/${alerta.uf}`
    : `UF ${alerta.uf}`;
  const severidade = SEVERIDADE[alerta.prioridade];

  const deteccao =
    alerta.tipo === "FOCO_PROXIMO_TI"
      ? `${formatarDataHora(alerta.gatilho.data_hora_foco)} · satélite ${rotuloSatelite(alerta.gatilho.satelite)}`
      : `último foco em ${formatarDataHora(alerta.gatilho.ultimo_foco)} · satélite de referência AQUA (sensor MODIS)`;

  const cruzamento =
    alerta.tipo === "FOCO_PROXIMO_TI"
      ? `Terra Indígena ${alerta.gatilho.ti_nome} · ${local}`
      : `Célula H3 ${alerta.gatilho.h3_index} · ${local}`;

  const classificacao =
    alerta.tipo === "FOCO_PROXIMO_TI"
      ? `Fogo próximo a terra indígena · ${
          alerta.gatilho.distancia_m === 0
            ? "dentro do limite"
            : formatarDistancia(alerta.gatilho.distancia_m)
        }`
      : `Reincidência de focos · ${alerta.gatilho.total_focos_30d} focos na mesma célula em 30 dias`;

  return [
    { titulo: "1. O satélite detecta o foco", detalhe: deteccao },
    {
      titulo: "2. O motor cruza com terras indígenas e malha municipal",
      detalhe: cruzamento,
    },
    {
      titulo: "3. A regra classifica por proximidade e reincidência",
      detalhe: classificacao,
    },
    {
      titulo: "4. O alerta segue para o destinatário institucional",
      detalhe: `Prioridade ${severidade.rotulo} · o texto do encaminhamento fica pronto para você enviar`,
    },
  ];
}
