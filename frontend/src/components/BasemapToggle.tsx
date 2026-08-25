import type { CamadaBase } from "../lib/alertas";

interface BasemapToggleProps {
  camada: CamadaBase;
  onTrocar: (camada: CamadaBase) => void;
}

/*
 * Alternância de camada base — controle em vidro no canto superior esquerdo
 * do mapa (abaixo do cabeçalho), alvos de toque ≥ 44px.
 */
const OPCOES: Array<{ id: CamadaBase; rotulo: string; descricao: string }> = [
  {
    id: "satelite",
    rotulo: "Satélite",
    descricao: "Imagens de satélite (NASA EOSDIS GIBS)",
  },
  { id: "mapa", rotulo: "Mapa", descricao: "Mapa cartográfico escuro (CARTO)" },
];

export function BasemapToggle({ camada, onTrocar }: BasemapToggleProps) {
  return (
    <div
      className="glass basemap-toggle"
      role="group"
      aria-label="Camada base do mapa"
    >
      {OPCOES.map((opcao) => (
        <button
          key={opcao.id}
          type="button"
          className="basemap-toggle-btn"
          aria-pressed={camada === opcao.id}
          aria-label={opcao.descricao}
          onClick={() => onTrocar(opcao.id)}
        >
          {opcao.rotulo}
        </button>
      ))}
    </div>
  );
}
