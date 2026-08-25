/*
 * Camada base do mapa ("satelite" | "mapa"). O padrão é o satélite.
 * A escolha persiste em localStorage e é aplicada na raiz do documento para
 * sobreviver à navegação entre rotas.
 */
import type { CamadaBase } from "./alertas";

const CHAVE = "guardiao:camada";

export function lerCamada(): CamadaBase {
  if (typeof window === "undefined") return "satelite";
  const v = window.localStorage.getItem(CHAVE);
  /* "claro" foi removido do produto: valor gravado em sessão antiga é
     inválido e cai no padrão, senão a pessoa fica presa num estado morto. */
  return v === "mapa" || v === "satelite" ? v : "satelite";
}

export function aplicarCamada(camada: CamadaBase) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset["camada"] = camada;
  try {
    window.localStorage.setItem(CHAVE, camada);
  } catch {
    /* modo privativo: a sessão segue sem persistir. */
  }
}
