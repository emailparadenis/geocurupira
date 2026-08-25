/*
 * Prova de trabalho (anti-robô) — orquestração no cliente.
 * O desafio é pedido quando o usuário foca o primeiro campo e resolvido em
 * paralelo ao preenchimento, dentro de um Web Worker, para a interface não
 * congelar. Quando o usuário termina de digitar, a prova já está pronta.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { novoDesafio } from "./inscricao";

export type EstadoProva =
  | "ocioso"
  | "obtendo"
  | "resolvendo"
  | "pronto"
  | "erro";

export interface Prova {
  desafio_id: string;
  desafio_nonce: string;
}

function resolverNoWorker(
  salt: string,
  dificuldade: number,
  registrar: (w: Worker) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./pow.worker.ts", import.meta.url), {
      type: "module",
    });
    registrar(worker);
    worker.onmessage = (
      evento: MessageEvent<{ nonce?: string; erro?: string }>,
    ) => {
      worker.terminate();
      if (evento.data.nonce) resolve(evento.data.nonce);
      else reject(new Error(evento.data.erro ?? "Verificação falhou."));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new Error("Não foi possível executar a verificação."));
    };
    worker.postMessage({ salt, dificuldade });
  });
}

export function useProvaDeTrabalho() {
  const [estado, setEstado] = useState<EstadoProva>("ocioso");
  const promessaRef = useRef<Promise<Prova> | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const vivoRef = useRef(true);

  useEffect(() => {
    vivoRef.current = true;
    return () => {
      vivoRef.current = false;
      workerRef.current?.terminate();
    };
  }, []);

  const resolver = useCallback(async (): Promise<Prova> => {
    if (vivoRef.current) setEstado("obtendo");
    try {
      const desafio = await novoDesafio();
      if (vivoRef.current) setEstado("resolvendo");
      const nonce = await resolverNoWorker(
        desafio.salt,
        desafio.dificuldade,
        (w) => {
          workerRef.current = w;
        },
      );
      if (vivoRef.current) setEstado("pronto");
      return { desafio_id: desafio.id, desafio_nonce: nonce };
    } catch (erro) {
      if (vivoRef.current) setEstado("erro");
      throw erro;
    }
  }, []);

  /* Começa (uma vez) assim que o usuário toca no primeiro campo. */
  const iniciar = useCallback(() => {
    if (promessaRef.current) return;
    promessaRef.current = resolver();
    promessaRef.current.catch(() => {
      /* o estado "erro" já comunica; obterProva relança na hora do envio */
    });
  }, [resolver]);

  /* Prova pronta para enviar. `renovar` força um desafio novo (uso único). */
  const obterProva = useCallback(
    (renovar = false): Promise<Prova> => {
      if (renovar || !promessaRef.current) {
        promessaRef.current = resolver();
      }
      return promessaRef.current;
    },
    [resolver],
  );

  /* Depois de um envio bem-sucedido o desafio já foi consumido. */
  const descartar = useCallback(() => {
    promessaRef.current = null;
    setEstado("ocioso");
  }, []);

  return { estado, iniciar, obterProva, descartar };
}
