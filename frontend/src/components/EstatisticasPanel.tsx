import { SerieCards } from "./SerieCards";

/*
 * Coluna direita do desktop (≥1050px) quando "Estatísticas" está ativo.
 * Reaproveita a casca do painel de alertas (mesma largura, mesmo vidro,
 * mesmo scroll) — aqui os dois conteúdos são mutuamente exclusivos, então
 * nunca disputam espaço. Sem <details>: o espaço já é dedicado.
 */
export function EstatisticasPanel() {
  return (
    <aside
      id="estatisticas"
      className="glass alerts-panel estatisticas-panel"
      aria-label="Estatísticas de focos de calor"
    >
      <div className="alerts-panel-head">
        <h2>Estatísticas</h2>
      </div>
      <div className="alerts-panel-body">
        <SerieCards />
      </div>
    </aside>
  );
}
