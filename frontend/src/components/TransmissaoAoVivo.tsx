import { useEffect, useId, useRef, useState } from "react";

/*
 * Card de transmissão ao vivo da NASA — só no desktop (≥1050px).
 *
 * Duas decisões que não são estéticas:
 *
 * 1. FACHADA (lite embed). O <iframe> do YouTube só entra no DOM depois do
 *    clique. Antes disso não sai nenhuma requisição para domínio do Google —
 *    nem JS, nem cookie, nem rastreador na tela de quem monitora crime
 *    ambiental. O orçamento de payload do painel é 700 KB; o player sozinho
 *    passa de 1 MB.
 *
 * 2. Canal OFICIAL da NASA, por URL de live contínua (channel=...), não por ID
 *    de vídeo — ID fixo morre quando a transmissão acaba, e retransmissões de
 *    terceiros que se anunciam como "NASA" quebrariam a regra de atribuição
 *    que sustenta o projeto inteiro. Domínio youtube-nocookie de propósito.
 */
const CANAL_NASA = "UCLA_DiR1FfKNvjuUpBHmylQ";
const URL_LIVE = `https://www.youtube-nocookie.com/embed/live_stream?channel=${CANAL_NASA}`;

const TEXTO_TOOLTIP =
  "Transmissão do canal oficial da NASA. O player do YouTube só é carregado quando você toca em assistir — antes disso, nenhuma conexão com o Google é feita. Imagem ilustrativa: não é fonte dos alertas deste painel.";

export function TransmissaoAoVivo() {
  const [desktop, setDesktop] = useState(false);
  const [tocando, setTocando] = useState(false);
  const [dica, setDica] = useState(false);
  const dicaId = useId();
  const avisoId = useId();
  const fecharRef = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1050px)");
    const aplicar = () => setDesktop(mq.matches);
    aplicar();
    mq.addEventListener("change", aplicar);
    return () => mq.removeEventListener("change", aplicar);
  }, []);

  /* WCAG 2.2 §1.4.13: conteúdo em hover/foco tem de ser dispensável por Esc. */
  useEffect(() => {
    if (!dica) return;
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setDica(false);
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [dica]);

  useEffect(
    () => () => {
      if (fecharRef.current) window.clearTimeout(fecharRef.current);
    },
    [],
  );

  if (!desktop) return null;

  /* Fechamento adiado: dá tempo de o ponteiro atravessar até o tooltip,
     que precisa ser hoverável pelo mesmo critério 1.4.13. */
  const agendarFechar = () => {
    if (fecharRef.current) window.clearTimeout(fecharRef.current);
    fecharRef.current = window.setTimeout(() => setDica(false), 180);
  };
  const manterAberto = () => {
    if (fecharRef.current) window.clearTimeout(fecharRef.current);
    setDica(true);
  };

  return (
    <section className="glass tv-card" aria-labelledby={`${dicaId}-titulo`}>
      <div className="tv-card-cabecalho">
        <button
          type="button"
          id={`${dicaId}-titulo`}
          className="tv-card-titulo"
          aria-describedby={dicaId}
          onMouseEnter={manterAberto}
          onMouseLeave={agendarFechar}
          onFocus={manterAberto}
          onBlur={agendarFechar}
          onClick={() => setDica((v) => !v)}
        >
          NASA TV — Terra ao vivo
        </button>
        <span className="tv-card-selo">ilustrativo</span>

        <div
          id={dicaId}
          role="tooltip"
          className={`tv-card-dica${dica ? " tv-card-dica--visivel" : ""}`}
          onMouseEnter={manterAberto}
          onMouseLeave={agendarFechar}
        >
          {TEXTO_TOOLTIP}
        </div>
      </div>

      <div className="tv-card-palco">
        {tocando ? (
          <iframe
            className="tv-card-iframe"
            src={URL_LIVE}
            title="Transmissão ao vivo do canal oficial da NASA no YouTube"
            loading="lazy"
            allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            className="tv-card-play"
            aria-describedby={avisoId}
            onClick={() => setTocando(true)}
          >
            <span className="tv-card-play-icone" aria-hidden="true">
              ▶
            </span>
            Assistir à transmissão da NASA
            <span className="tv-card-play-nota" id={avisoId}>
              carrega o player do YouTube ao tocar
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
