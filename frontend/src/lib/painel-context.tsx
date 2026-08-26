import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

interface PainelContextValue {
  alertasAberto: boolean;
  estatisticasAberto: boolean;
  abrirAlertas: () => void;
  fecharAlertas: () => void;
  alternarAlertas: () => void;
  abrirEstatisticas: () => void;
  fecharEstatisticas: () => void;
  alternarEstatisticas: () => void;
}

const PainelContext = createContext<PainelContextValue | null>(null);

export function PainelProvider({ children }: { children: ReactNode }) {
  /*
   * A lista de alertas é o conteúdo principal do painel: nasce VISÍVEL.
   * No desktop ela é permanente (barra lateral direita); no celular nasce
   * recolhida em 30dvh no bottom sheet, mas presente na tela.
   * As estatísticas são genuinamente opcionais e nascem ocultas.
   */
  const [alertasAberto, setAlertasAberto] = useState(true);
  const [estatisticasAberto, setEstatisticasAberto] = useState(false);

  const abrirAlertas = useCallback(() => setAlertasAberto(true), []);
  const fecharAlertas = useCallback(() => setAlertasAberto(false), []);
  const alternarAlertas = useCallback(
    () => setAlertasAberto((v) => !v),
    [],
  );

  const abrirEstatisticas = useCallback(() => setEstatisticasAberto(true), []);
  const fecharEstatisticas = useCallback(() => setEstatisticasAberto(false), []);
  const alternarEstatisticas = useCallback(
    () => setEstatisticasAberto((v) => !v),
    [],
  );

  const value = useMemo(
    () => ({
      alertasAberto,
      estatisticasAberto,
      abrirAlertas,
      fecharAlertas,
      alternarAlertas,
      abrirEstatisticas,
      fecharEstatisticas,
      alternarEstatisticas,
    }),
    [
      alertasAberto,
      estatisticasAberto,
      abrirAlertas,
      fecharAlertas,
      alternarAlertas,
      abrirEstatisticas,
      fecharEstatisticas,
      alternarEstatisticas,
    ],
  );

  return (
    <PainelContext.Provider value={value}>{children}</PainelContext.Provider>
  );
}

export function usePainel(): PainelContextValue {
  const ctx = useContext(PainelContext);
  if (!ctx) {
    throw new Error("usePainel deve ser usado dentro de <PainelProvider>");
  }
  return ctx;
}
