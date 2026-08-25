/*
 * Guardiões — cadastro público "Seja um Guardião".
 * Mesma base PostgREST e mesma chave anon do painel (src/lib/api.ts).
 * Escrita exige Content-Profile: guardiao + Content-Type: application/json.
 * Nenhum texto aqui promete algo que o servidor não faça.
 */

import { API_BASE, HEADERS, ErroApi } from "./api";

const TIMEOUT_MS = 8_000;

/* Sobe junto com o texto do card "Como tratamos seus dados": o banco recusa
   consentimento gravado sob o rótulo de um texto que ninguém leu. */
export const CONSENTIMENTO_VERSAO = "v2-2026-08";

/* Constante oficial do IBGE (27 unidades da federação) — não é dado inventado. */
export const UFS: ReadonlyArray<{ sigla: string; nome: string }> = [
  { sigla: "AC", nome: "Acre" },
  { sigla: "AL", nome: "Alagoas" },
  { sigla: "AP", nome: "Amapá" },
  { sigla: "AM", nome: "Amazonas" },
  { sigla: "BA", nome: "Bahia" },
  { sigla: "CE", nome: "Ceará" },
  { sigla: "DF", nome: "Distrito Federal" },
  { sigla: "ES", nome: "Espírito Santo" },
  { sigla: "GO", nome: "Goiás" },
  { sigla: "MA", nome: "Maranhão" },
  { sigla: "MT", nome: "Mato Grosso" },
  { sigla: "MS", nome: "Mato Grosso do Sul" },
  { sigla: "MG", nome: "Minas Gerais" },
  { sigla: "PA", nome: "Pará" },
  { sigla: "PB", nome: "Paraíba" },
  { sigla: "PR", nome: "Paraná" },
  { sigla: "PE", nome: "Pernambuco" },
  { sigla: "PI", nome: "Piauí" },
  { sigla: "RJ", nome: "Rio de Janeiro" },
  { sigla: "RN", nome: "Rio Grande do Norte" },
  { sigla: "RS", nome: "Rio Grande do Sul" },
  { sigla: "RO", nome: "Rondônia" },
  { sigla: "RR", nome: "Roraima" },
  { sigla: "SC", nome: "Santa Catarina" },
  { sigla: "SP", nome: "São Paulo" },
  { sigla: "SE", nome: "Sergipe" },
  { sigla: "TO", nome: "Tocantins" },
];

export type Perfil = "cidadao" | "lideranca" | "instituicao";

export interface Desafio {
  id: string;
  salt: string;
  dificuldade: number;
}

export interface MunicipioBusca {
  codigo_ibge: string;
  nome: string;
  uf: string;
}

export interface RespostaRpc {
  ok: boolean;
  mensagem: string;
}

export interface DadosInscricao {
  perfil: Perfil;
  email: string;
  uf: string | null;
  municipios_ibge: string[];
  organizacao: string | null;
  orgao: string | null;
  area_atuacao: string | null;
  honeypot: string;
}

/* Erro que carrega a mensagem do PostgREST já pronta para o usuário. */
export class ErroInscricao extends Error {
  readonly code: string;
  /* Verificação expirada/inválida: vale refazer a prova de trabalho uma vez. */
  readonly verificacaoInvalida: boolean;

  constructor(mensagem: string, code: string, verificacaoInvalida = false) {
    super(mensagem);
    this.code = code;
    this.verificacaoInvalida = verificacaoInvalida;
  }
}

interface ErroPostgrest {
  code?: string;
  message?: string;
  hint?: string;
  details?: string;
}

function ehVerificacaoInvalida(erro: ErroPostgrest): boolean {
  const texto = `${erro.message ?? ""} ${erro.hint ?? ""} ${
    erro.details ?? ""
  }`.toLowerCase();
  return (
    texto.includes("desafio") ||
    texto.includes("verificac") ||
    texto.includes("verificaç") ||
    texto.includes("expirad") ||
    texto.includes("nonce")
  );
}

async function postar(caminho: string, corpo: unknown, prefer?: string) {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), TIMEOUT_MS);
  let resposta: Response;
  try {
    resposta = await fetch(`${API_BASE}${caminho}`, {
      method: "POST",
      headers: {
        ...HEADERS,
        "Content-Profile": "guardiao",
        "Content-Type": "application/json",
        ...(prefer ? { Prefer: prefer } : {}),
      },
      body: JSON.stringify(corpo),
      signal: controle.signal,
    });
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === "AbortError") {
      throw new ErroApi("A base federal demorou demais para responder.");
    }
    throw new ErroApi("Sem conexão com a base federal. Verifique sua rede.");
  } finally {
    clearTimeout(timer);
  }

  if (!resposta.ok) {
    let erro: ErroPostgrest = {};
    try {
      erro = (await resposta.json()) as ErroPostgrest;
    } catch {
      /* resposta sem corpo JSON */
    }
    const code = erro.code ?? String(resposta.status);

    /*
     * Limite de envios: o servidor responde HTTP 429. A mensagem do banco vem
     * sem acentuação (migrações evitam acento), e texto sem acento parece
     * site quebrado — o texto exibido é nosso, escolhido pelo status.
     */
    if (resposta.status === 429) {
      throw new ErroInscricao(
        "Você tentou se cadastrar várias vezes seguidas. Espere cerca de uma hora e tente de novo.",
        erro.code ?? "PT429",
      );
    }

    if (code === "42501") {
      throw new ErroInscricao(
        "Não foi possível enviar o cadastro. Recarregue a página e tente de novo.",
        code,
      );
    }
    if ((code === "22023" || code === "53400") && erro.message) {
      /* Mensagem já vem em português, escrita para o usuário final. */
      throw new ErroInscricao(erro.message, code, ehVerificacaoInvalida(erro));
    }
    throw new ErroInscricao(
      erro.message ??
        `A base federal respondeu com erro (${resposta.status}).`,
      code,
      ehVerificacaoInvalida(erro),
    );
  }

  return resposta;
}

export async function novoDesafio(): Promise<Desafio> {
  const resposta = await postar("/rpc/novo_desafio", {});
  return (await resposta.json()) as Desafio;
}

export async function enviarInscricao(
  dados: DadosInscricao,
  prova: { desafio_id: string; desafio_nonce: string },
): Promise<void> {
  /* Prefer: return=minimal é obrigatório — a anon key não lê esta tabela. */
  await postar(
    "/inscricao_alerta",
    {
      perfil: dados.perfil,
      email: dados.email,
      uf: dados.uf,
      municipios_ibge: dados.municipios_ibge,
      organizacao: dados.organizacao,
      orgao: dados.orgao,
      area_atuacao: dados.area_atuacao,
      consentimento_lgpd: true,
      consentimento_versao: CONSENTIMENTO_VERSAO,
      honeypot: dados.honeypot,
      desafio_id: prova.desafio_id,
      desafio_nonce: prova.desafio_nonce,
    },
    "return=minimal",
  );
}

async function chamarRpcToken(
  caminho: string,
  token: string,
): Promise<RespostaRpc> {
  const resposta = await postar(caminho, { p_token: token });
  const dados = (await resposta.json()) as RespostaRpc | RespostaRpc[];
  return (Array.isArray(dados) ? dados[0] : dados) as RespostaRpc;
}

export function confirmarInscricao(token: string) {
  return chamarRpcToken("/rpc/confirmar_inscricao", token);
}

export function descadastrarInscricao(token: string) {
  return chamarRpcToken("/rpc/descadastrar_inscricao", token);
}

/* Autocompletar de municípios: mínimo 3 caracteres, debounce na UI. */
export async function buscarMunicipiosPorNome(
  termo: string,
): Promise<MunicipioBusca[]> {
  const filtro = encodeURIComponent(`ilike.*${termo}*`);
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), TIMEOUT_MS);
  try {
    const resposta = await fetch(
      `${API_BASE}/municipio_ibge?select=codigo_ibge,nome,uf&nome=${filtro}&limit=20&order=nome.asc`,
      { headers: HEADERS, signal: controle.signal },
    );
    if (!resposta.ok) {
      throw new ErroApi(
        `A base federal respondeu com erro (${resposta.status}).`,
      );
    }
    return (await resposta.json()) as MunicipioBusca[];
  } catch (erro) {
    if (erro instanceof ErroApi) throw erro;
    throw new ErroApi("Não foi possível buscar municípios agora.");
  } finally {
    clearTimeout(timer);
  }
}
