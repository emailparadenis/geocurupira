import { useEffect, useState } from "react";
import { X } from "lucide-react";

/*
 * Convite discreto ao sobrevoo, só na primeira visita ao mapa. Não é modal:
 * não rouba foco, não bloqueia nada e some para sempre depois do primeiro
 * clique (em qualquer um dos dois botões).
 */
const CHAVE = "gc-sobrevoo-convite-visto";

interface Props {
  onIniciar: () => void;
  bloqueado: boolean;
}

export function SobrevooBannerInicial({ onIniciar, bloqueado }: Props) {
  const [visivel, setVisivel] = useState(false);
  const [aparecendo, setAparecendo] = useState(false);

  useEffect(() => {
    if (bloqueado) return;
    let jaViu = false;
    try {
      jaViu = window.localStorage.getItem(CHAVE) === "1";
    } catch {
      /* localStorage bloqueado: o convite vale só nesta visita. */
    }
    if (jaViu) return;

    const semMovimento = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const t = window.setTimeout(() => {
      setVisivel(true);
      if (semMovimento) setAparecendo(true);
      else requestAnimationFrame(() => setAparecendo(true));
    }, 1200);

    return () => window.clearTimeout(t);
  }, [bloqueado]);

  const marcarVisto = () => {
    try {
      window.localStorage.setItem(CHAVE, "1");
    } catch {
      /* sem persistência: o convite pode reaparecer numa próxima visita. */
    }
    setVisivel(false);
  };

  if (bloqueado || !visivel) return null;

  return (
    <div
      role="status"
      className={`glass sobrevoo-banner${aparecendo ? " sobrevoo-banner--visivel" : ""}`}
    >
      <p className="sobrevoo-banner-texto">
        Um sobrevoo guiado pelos alertas mais graves de agora.
      </p>
      <div className="sobrevoo-banner-acoes">
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            marcarVisto();
            onIniciar();
          }}
        >
          Ver na prática, com os alertas de agora
        </button>
        <button
          type="button"
          className="sobrevoo-banner-fechar"
          aria-label="Fechar convite"
          onClick={marcarVisto}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
