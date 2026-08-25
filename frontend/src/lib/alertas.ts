/*
 * Guardiões — modelo de alertas (contrato da API federal).
 * Nenhum dado é gerado aqui: apenas tipos, metadados de severidade,
 * ordenação padrão e formatadores de exibição.
 */

export type Prioridade = "CRITICA" | "ALTA" | "MEDIA" | "BAIXA";

export type TipoAlerta = "FOCO_PROXIMO_TI" | "REINCIDENCIA_H3";

/* Camada base do mapa: CARTO dark (padrão), OpenFreeMap Positron (claro)
   ou satélite NASA GIBS. */
export type CamadaBase = "mapa" | "claro" | "satelite";

export interface GeometriaPonto {
  type: "Point";
  coordinates: [number, number]; // [lng, lat]
}

export interface GatilhoFocoProximoTI {
  ti_nome: string;
  ti_fase: string;
  etnia?: string;
  distancia_m: number;
  satelite: string;
  data_hora_foco: string;
}

export interface GatilhoReincidenciaH3 {
  h3_index: string;
  total_focos_30d: number;
  ultimo_foco: string;
}

interface AlertaBase {
  id: string;
  prioridade: Prioridade;
  geom: GeometriaPonto | null;
  municipio_ibge: string;
  uf: string;
  criado_em: string;
}

export type Alerta =
  | (AlertaBase & { tipo: "FOCO_PROXIMO_TI"; gatilho: GatilhoFocoProximoTI })
  | (AlertaBase & { tipo: "REINCIDENCIA_H3"; gatilho: GatilhoReincidenciaH3 });

/* Severidade: nunca só cor — sempre ícone/forma + rótulo. */
export const SEVERIDADE: Record<
  Prioridade,
  { rotulo: string; icone: string; rank: number; classe: string }
> = {
  CRITICA: { rotulo: "CRÍTICO", icone: "▲", rank: 0, classe: "sev-critica" },
  ALTA: { rotulo: "ALTA", icone: "●", rank: 1, classe: "sev-alta" },
  MEDIA: { rotulo: "MÉDIA", icone: "◆", rank: 2, classe: "sev-media" },
  BAIXA: { rotulo: "BAIXA", icone: "■", rank: 3, classe: "sev-baixa" },
};

/*
 * Ordenação padrão da lista: severidade primeiro (CRÍTICO > ALTA > MÉDIA >
 * BAIXA); em empate, o alerta mais recente vem antes.
 */
export function ordenarAlertas(alertas: Alerta[]): Alerta[] {
  return [...alertas].sort((a, b) => {
    const porSeveridade =
      SEVERIDADE[a.prioridade].rank - SEVERIDADE[b.prioridade].rank;
    if (porSeveridade !== 0) return porSeveridade;
    return b.criado_em.localeCompare(a.criado_em);
  });
}

/* "870 m" abaixo de 1 km; "2,4 km" acima. */
export function formatarDistancia(metros: number): string {
  if (metros < 1000) {
    return `${Math.round(metros).toLocaleString("pt-BR")} m`;
  }
  const km = metros / 1000;
  return `${km.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;
}

/* Nome de exibição do satélite: o identificador interno não aparece. */
export function rotuloSatelite(satelite: string): string {
  return satelite === "AQUA_M-T" ? "AQUA (sensor MODIS)" : satelite;
}

/* Fuso America/Manaus, formato "24 ago 2026, 15h36". */
export function formatarDataHora(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "";
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Manaus",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(data);
  const pegar = (tipo: string) =>
    partes.find((p) => p.type === tipo)?.value ?? "";
  const mes = pegar("month").replace(".", "");
  return `${pegar("day")} ${mes} ${pegar("year")}, ${pegar("hour")}h${pegar("minute")}`;
}

/* "24/08/2026" + "15h36" no fuso America/Manaus — para frases da ficha. */
export function formatarDataHoraPartes(iso: string): {
  data: string;
  hora: string;
} {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return { data: "", hora: "" };
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Manaus",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(data);
  const pegar = (tipo: string) =>
    partes.find((p) => p.type === tipo)?.value ?? "";
  return {
    data: `${pegar("day")}/${pegar("month")}/${pegar("year")}`,
    hora: `${pegar("hour")}h${pegar("minute")}`,
  };
}

/* Mesmo carimbo em qualquer fuso: "24/08/2026" + "19h36". */
export function partesEmFuso(
  iso: string,
  timeZone: string,
): { data: string; hora: string } {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return { data: "", hora: "" };
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(data);
  const pegar = (tipo: string) =>
    partes.find((p) => p.type === tipo)?.value ?? "";
  return {
    data: `${pegar("day")}/${pegar("month")}/${pegar("year")}`,
    hora: `${pegar("hour")}h${pegar("minute")}`,
  };
}

/* Carimbo verificável em UTC: "24/08/2026, 19h36 (UTC)". */
export function carimboUTC(iso: string): string {
  const { data, hora } = partesEmFuso(iso, "UTC");
  if (!data) return "";
  return `${data}, ${hora} (UTC)`;
}

/* Rótulos das regras de alerta (filtro "Regra"). */
export const REGRA_ROTULO: Record<TipoAlerta, string> = {
  FOCO_PROXIMO_TI: "Fogo próximo a TI",
  REINCIDENCIA_H3: "Reincidência de focos",
};

/* ---------- Terras indígenas e municípios (contrato da API) ---------- */

export interface MultiPoligono {
  type: "MultiPolygon";
  coordinates: number[][][][];
}

/* Linha de vw_tis_mapa — geometria JÁ simplificada no servidor. */
export interface TerraIndigenaMapa {
  id: number | string;
  nome: string;
  fase: string;
  etnia: string | null;
  area_km2: number | null;
  geojson: MultiPoligono;
}

export interface Municipio {
  codigo_ibge: string;
  nome: string;
  uf: string;
}
