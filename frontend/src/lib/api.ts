/*
 * Guardiões — cliente PostgREST da base federal (schema `guardiao`).
 * Fetch direto, sem supabase-js. Toda chamada leva apikey + Bearer (chave
 * pública anon, protegida por RLS) + Accept-Profile: guardiao.
 * Nenhum número é inventado aqui: tudo vem destas consultas.
 */

import { queryOptions } from "@tanstack/react-query";

import type {
  Alerta,
  Municipio,
  TerraIndigenaMapa,
} from "./alertas";

export const API_BASE = "https://akrpeobnleeearqfgwew.supabase.co/rest/v1";

/* Chave pública anon — segura para expor no cliente (acesso limitado por RLS). */
const ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFrcnBlb2JubGVlZWFycWZnd2V3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg4OTM2NzEsImV4cCI6MjA5NDQ2OTY3MX0.kIw5Fuq0M_0CE9umOSeGPJIyNZ1-NPtgn1Ca3O3XTx4";

export const HEADERS: Record<string, string> = {
  apikey: ANON_KEY,
  Authorization: `Bearer ${ANON_KEY}`,
  "Accept-Profile": "guardiao",
};


export class ErroApi extends Error {}

/* Rede lenta: qualquer chamada acima de 8s vira erro com "Tentar de novo". */
const TIMEOUT_MS = 8_000;

function fetchComTimeout(
  url: string,
  init: RequestInit,
): Promise<Response> {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), TIMEOUT_MS);
  return fetch(url, { ...init, signal: controle.signal }).finally(() =>
    clearTimeout(timer),
  );
}

/* Resposta HTTP com tratamento de rede/timeout padronizado. */
async function buscarResposta(
  caminho: string,
  prefer?: string,
): Promise<Response> {
  let resposta: Response;
  try {
    resposta = await fetchComTimeout(`${API_BASE}${caminho}`, {
      headers: prefer ? { ...HEADERS, Prefer: prefer } : HEADERS,
    });
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === "AbortError") {
      throw new ErroApi("A base federal demorou demais para responder.");
    }
    throw new ErroApi("Sem conexão com a base federal. Verifique sua rede.");
  }
  if (!resposta.ok) {
    throw new ErroApi(
      `A base federal respondeu com erro (${resposta.status}).`,
    );
  }
  return resposta;
}

async function buscarJson<T>(caminho: string): Promise<T> {
  const resposta = await buscarResposta(caminho);
  return (await resposta.json()) as T;
}

/* Total real lido do Content-Range ("0-0/42") de respostas count=exact. */
function totalDoContentRange(resposta: Response, padrao: number): number {
  const intervalo = resposta.headers.get("content-range") ?? "";
  const numero = Number(intervalo.split("/")[1]);
  return Number.isFinite(numero) ? numero : padrao;
}

/* Contagem exata via Prefer: count=exact, lendo o cabeçalho Content-Range. */
async function contarLinhas(caminhoComFiltro: string): Promise<number> {
  const separador = caminhoComFiltro.includes("?") ? "&" : "?";
  const resposta = await buscarResposta(
    `${caminhoComFiltro}${separador}select=id&limit=1`,
    "count=exact",
  );
  return totalDoContentRange(resposta, 0);
}

/* ---------- Filtros (aplicados NO SERVIDOR via querystring) ---------- */

export interface FiltrosAlerta {
  uf: string;
  prioridade: string;
  tipo: string;
  dias: number; // 1 = últimas 24h, 7, 30
}

function queryDeAlertas(filtros: FiltrosAlerta): string {
  const params = new URLSearchParams({
    select: "id,tipo,prioridade,gatilho,geom,municipio_ibge,uf,criado_em",
    // Recência no servidor garante que a janela de 100 linhas inclua as
    // críticas mais novas; a ordem de severidade é aplicada no cliente.
    order: "criado_em.desc",
    limit: "100",
  });
  // Só alertas emitidos pelo motor em tempo real; RETROSPECTIVA é acervo
  // reconstruído hoje e apareceria como corrente.
  params.set("origem", "eq.TEMPO_REAL");
  if (filtros.uf) params.set("uf", `eq.${filtros.uf}`);
  if (filtros.prioridade)
    params.set("prioridade", `eq.${filtros.prioridade}`);
  if (filtros.tipo) params.set("tipo", `eq.${filtros.tipo}`);
  if (filtros.dias > 0) {
    const desde = new Date(Date.now() - filtros.dias * 24 * 60 * 60 * 1000);
    params.set("criado_em", `gte.${desde.toISOString()}`);
  }
  return `/alerta_gerado?${params.toString()}`;
}

/* ---------- Consultas ---------- */

export interface ResultadoAlertas {
  alertas: Alerta[];
  /* Total real que atende aos filtros (Content-Range) — a janela é de 100. */
  total: number;
}

/* A própria chamada da lista pede count=exact: uma viagem só, linhas + total. */
async function buscarAlertas(filtros: FiltrosAlerta): Promise<ResultadoAlertas> {
  const resposta = await buscarResposta(queryDeAlertas(filtros), "count=exact");
  const alertas = (await resposta.json()) as Alerta[];
  return { alertas, total: totalDoContentRange(resposta, alertas.length) };
}

/* View agregada no servidor: devolve as UFs distintas já com a contagem. */
async function buscarUFsDosAlertas(): Promise<string[]> {
  const linhas = await buscarJson<Array<{ uf: string; alertas: number }>>(
    "/vw_ufs_alertas?select=uf,alertas&order=uf.asc",
  );
  return linhas.map((l) => l.uf).filter(Boolean);
}

async function buscarMunicipios(codigos: string[]): Promise<Municipio[]> {
  if (codigos.length === 0) return [];
  const lista = codigos.map((c) => `"${c}"`).join(",");
  return buscarJson<Municipio[]>(
    `/municipio_ibge?select=codigo_ibge,nome,uf&codigo_ibge=in.(${lista})`,
  );
}

/* TIs: carregar UMA vez e cachear (geometria já simplificada no servidor). */
async function buscarTisMapa(): Promise<TerraIndigenaMapa[]> {
  return buscarJson<TerraIndigenaMapa[]>(
    "/vw_tis_mapa?select=id,nome,fase,etnia,area_km2,geojson",
  );
}

/* Freshness: apenas a última detecção — nunca baixar foco_calor em massa. */
async function buscarUltimoFoco(): Promise<string | null> {
  const linhas = await buscarJson<Array<{ data_hora: string }>>(
    "/foco_calor?select=data_hora&order=data_hora.desc&limit=1",
  );
  return linhas[0]?.data_hora ?? null;
}

/* ---------- Opções de query (TanStack Query) ---------- */

/* retry 1: uma segunda chance rápida, depois o estado de erro assume. */
const CACHE_LONGO = { staleTime: 10 * 60_000, gcTime: 60 * 60_000, retry: 1 };
const CACHE_PADRAO = { staleTime: 5 * 60_000, retry: 1 };

export function alertasQueryOptions(filtros: FiltrosAlerta) {
  return queryOptions({
    queryKey: ["alertas", filtros] as const,
    queryFn: () => buscarAlertas(filtros),
    ...CACHE_PADRAO,
  });
}

/* KPIs de severidade acompanham o MESMO período ativo na lista (criado_em). */
export function contagemQueryOptions(
  prioridade: "CRITICA" | "ALTA",
  dias: number,
) {
  return queryOptions({
    queryKey: ["contagem", prioridade, dias] as const,
    queryFn: () => {
      let caminho = `/alerta_gerado?prioridade=eq.${prioridade}&origem=eq.TEMPO_REAL`;
      if (dias > 0) {
        const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
        caminho += `&criado_em=gte.${desde.toISOString()}`;
      }
      return contarLinhas(caminho);
    },
    ...CACHE_PADRAO,
  });
}

export const ufsQueryOptions = queryOptions({
  queryKey: ["ufs-alertas"] as const,
  queryFn: buscarUFsDosAlertas,
  ...CACHE_PADRAO,
});

export const tisQueryOptions = queryOptions({
  queryKey: ["tis-mapa"] as const,
  queryFn: buscarTisMapa,
  ...CACHE_LONGO,
});

/* KPI de TIs: contagem leve (Content-Range), sem baixar as geometrias. */
export const tisContagemQueryOptions = queryOptions({
  queryKey: ["tis-contagem"] as const,
  queryFn: () => contarLinhas("/vw_tis_mapa"),
  ...CACHE_LONGO,
});

export const ultimoFocoQueryOptions = queryOptions({
  queryKey: ["ultimo-foco"] as const,
  queryFn: buscarUltimoFoco,
  ...CACHE_PADRAO,
});

/* ---------- Estado real do envio de email (nunca presumido) ---------- */

export interface EstadoEnvio {
  envio_email_ativo: boolean;
  horas_ate_expirar: number;
}

export const estadoEnvioQueryOptions = queryOptions({
  queryKey: ["estado-envio"] as const,
  queryFn: async (): Promise<EstadoEnvio | null> => {
    const linhas = await buscarJson<EstadoEnvio[]>(
      "/vw_estado_envio?select=*",
    );
    return linhas[0] ?? null;
  },
  ...CACHE_PADRAO,
});

/* ---------- Cobertura real das regras (KPIs do cabeçalho) ---------- */

export interface KpiCobertura {
  tis_na_base: number;
  tis_cobertas_pela_regra: number;
  tis_com_alerta: number;
  tis_com_fogo_dentro: number;
  alertas_ti: number;
  alertas_reincidencia: number;
  alertas_total: number;
}

export const coberturaQueryOptions = queryOptions({
  queryKey: ["kpi-cobertura"] as const,
  queryFn: async (): Promise<KpiCobertura | null> => {
    const linhas = await buscarJson<KpiCobertura[]>(
      "/vw_kpi_cobertura?select=*",
    );
    return linhas[0] ?? null;
  },
  ...CACHE_PADRAO,
});


/* ---------- Série histórica (13 meses de focos do INPE) ---------- */

/* Linha única de vw_kpi_serie — todos os números dos cards vêm daqui. */
export interface KpiSerie {
  dados_ate: string;
  periodo_inicio: string;
  janela_12m_inicio: string;
  focos_periodo: number;
  focos_periodo_ano_anterior: number;
  focos_12_meses_calendario: number;
  focos_em_ti_12_meses_calendario: number;
}

export interface PontoSerie {
  mes: string;
  focos: number;
  focos_em_ti: number;
}

export const kpiSerieQueryOptions = queryOptions({
  queryKey: ["kpi-serie"] as const,
  queryFn: async (): Promise<KpiSerie | null> => {
    const linhas = await buscarJson<KpiSerie[]>("/vw_kpi_serie?select=*");
    return linhas[0] ?? null;
  },
  ...CACHE_PADRAO,
});

export const serieMensalQueryOptions = queryOptions({
  queryKey: ["serie-mensal"] as const,
  queryFn: () =>
    buscarJson<PontoSerie[]>(
      "/mv_serie_focos_mensal?select=mes,focos,focos_em_ti&order=mes.asc",
    ),
  ...CACHE_PADRAO,
});

export function municipiosQueryOptions(codigos: string[]) {
  return queryOptions({
    queryKey: ["municipios", codigos] as const,
    queryFn: () => buscarMunicipios(codigos),
    enabled: codigos.length > 0,
    ...CACHE_LONGO,
  });
}
