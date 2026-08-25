/*
 * Worker da prova de trabalho (anti-robô sem captcha de terceiro).
 * Recebe { salt, dificuldade } e devolve o primeiro nonce cujo
 * sha256("salt:nonce") em hexadecimal minúsculo começa com N zeros.
 * sha256 síncrono (js-sha256): dezenas de milhares de chamadas assíncronas
 * a crypto.subtle travariam o celular.
 */
import { sha256 } from "js-sha256";

/* Teto de segurança: com dificuldade 4 esperam-se ~65 mil tentativas. */
const LIMITE = 50_000_000;

self.onmessage = (
  evento: MessageEvent<{ salt: string; dificuldade: number }>,
) => {
  const { salt, dificuldade } = evento.data;
  const alvo = "0".repeat(dificuldade);

  for (let nonce = 0; nonce < LIMITE; nonce++) {
    if (sha256(`${salt}:${nonce}`).startsWith(alvo)) {
      self.postMessage({ nonce: String(nonce) });
      return;
    }
  }

  self.postMessage({ erro: "Não foi possível concluir a verificação." });
};
