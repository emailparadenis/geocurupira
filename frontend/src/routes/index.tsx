import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";

import {
  alertasQueryOptions,
  municipiosQueryOptions,
  tisQueryOptions,
  ufsQueryOptions,
  ultimoFocoQueryOptions,
} from "../lib/api";
import type { Alerta, CamadaBase } from "../lib/alertas";
import { aplicarCamada, lerCamada } from "../lib/camada";
import { usePainel } from "../lib/painel-context";
import { MapView } from "../components/MapView";
import { HeaderGlass } from "../components/HeaderGlass";
import { AlertsPanel } from "../components/AlertsPanel";
import { BasemapToggle } from "../components/BasemapToggle";
import { SeriePainel } from "../components/SerieCards";
import { EstatisticasPanel } from "../components/EstatisticasPanel";
import { Sobrevoo } from "../components/Sobrevoo";
import { SobrevooBannerInicial } from "../components/SobrevooBannerInicial";
import type { Map as MaplibreMap } from "maplibre-gl";


/*
 * Estado da lista na URL: UF, prioridade, regra (tipo) e período em dias.
 * Sem limites no schema — valores fora do esperado caem no padrão.
 */
const buscaSchema = z.object({
  uf: fallback(z.string(), "").default(""),
  prioridade: fallback(z.string(), "").default(""),
  tipo: fallback(z.string(), "").default(""),
  dias: fallback(z.number().int(), 30).default(30),
  /* tour=1 apenas DISPARA o sobrevoo; o estado dele vive fora da URL. */
  tour: fallback(z.number().int(), 0).default(0),
});

export const Route = createFileRoute("/")({
  validateSearch: zodValidator(buscaSchema),
  head: () => ({
    meta: [
      { title: "GeoCurupira — alertas de fogo sobre terras indígenas" },
      {
        name: "description",
        content:
          "Painel público de alertas de fogo sobre terras indígenas no Brasil, construído sobre dados abertos federais. Mapa vivo, transparente e acessível.",
      },
      {
        property: "og:title",
        content: "GeoCurupira — alertas de fogo sobre terras indígenas",
      },
      {
        property: "og:description",
        content:
          "Painel público de alertas de fogo sobre terras indígenas no Brasil, construído sobre dados abertos federais.",
      },
      { property: "og:type", content: "website" },
    ],
  }),
  component: MapPage,
});

function MapPage() {
  const busca = Route.useSearch();
  const [selecionado, setSelecionado] = useState<Alerta | null>(null);
  /* O sobrevoo nasce do tour=1 e depois vive só em estado local: um F5 no
   * meio devolve o painel normal, com o tour reiniciável. */
  const [sobrevooAtivo, setSobrevooAtivo] = useState(busca.tour === 1);
  const [sobrevooFoco, setSobrevooFoco] = useState<string | null>(null);
  const [mapa, setMapa] = useState<MaplibreMap | null>(null);
  /* Satélite é a camada padrão do painel. */
  const [camada, setCamada] = useState<CamadaBase>("satelite");
  const {
    alertasAberto,
    estatisticasAberto,
    abrirAlertas,
    abrirEstatisticas,
    fecharAlertas,
    fecharEstatisticas,
  } = usePainel();

  /* No desktop a barra lateral de alertas é permanente — não há como ocultá-la
   * e ela não depende de nenhum clique. */
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1050px)");
    const aplicar = () => setDesktop(mq.matches);
    aplicar();
    mq.addEventListener("change", aplicar);
    return () => mq.removeEventListener("change", aplicar);
  }, []);

  /* A escolha da pessoa persiste entre rotas: marcamos a raiz do documento. */
  useEffect(() => {
    setCamada(lerCamada());
  }, []);

  useEffect(() => {
    aplicarCamada(camada);
  }, [camada]);

  /* O painel de alertas só aparece quando acionado no menu lateral —
   * clicar num marcador do mapa não o abre sozinho. */

  /* Links de âncora (#alertas, #estatisticas) abrem os painéis mesmo quando
   * eles estão ocultos por padrão na tela inicial. */
  useEffect(() => {
    const aplicarHash = () => {
      const hash = window.location.hash;
      if (hash === "#alertas") {
        abrirAlertas();
        fecharEstatisticas();
      } else if (hash === "#estatisticas") {
        abrirEstatisticas();
        fecharAlertas();
      }
    };
    aplicarHash();
    window.addEventListener("hashchange", aplicarHash);
    return () => window.removeEventListener("hashchange", aplicarHash);
  }, [abrirAlertas, abrirEstatisticas, fecharAlertas, fecharEstatisticas]);

  // Filtros válidos aplicados no servidor (querystring PostgREST).
  const filtros = useMemo(() => {
    const dias = [1, 7, 30].includes(busca.dias) ? busca.dias : 30;
    const prioridade = ["CRITICA", "ALTA", "MEDIA", "BAIXA"].includes(
      busca.prioridade,
    )
      ? busca.prioridade
      : "";
    const tipo = ["FOCO_PROXIMO_TI", "REINCIDENCIA_H3"].includes(busca.tipo)
      ? busca.tipo
      : "";
    const uf = /^[A-Z]{2}$/.test(busca.uf) ? busca.uf : "";
    return { uf, prioridade, tipo, dias };
  }, [busca]);

  const alertasQuery = useQuery(alertasQueryOptions(filtros));
  const ufsQuery = useQuery(ufsQueryOptions);
  const tisQuery = useQuery(tisQueryOptions);
  const ultimoFocoQuery = useQuery(ultimoFocoQueryOptions);

  // Lookup de nomes de municípios: uma chamada com os códigos visíveis.
  const codigosMunicipios = useMemo(
    () => [
      ...new Set(
        (alertasQuery.data?.alertas ?? [])
          .map((a) => a.municipio_ibge)
          .filter(Boolean),
      ),
    ],
    [alertasQuery.data],
  );
  const municipiosQuery = useQuery(municipiosQueryOptions(codigosMunicipios));
  const municipios = useMemo(
    () =>
      new Map(
        (municipiosQuery.data ?? []).map((m) => [m.codigo_ibge, m.nome]),
      ),
    [municipiosQuery.data],
  );

  const alertas = alertasQuery.data?.alertas ?? [];

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-bg-black">
      <MapView
        alertas={alertas}
        tis={tisQuery.data ?? null}
        camada={camada}
        selecionado={selecionado}
        onSelecionar={setSelecionado}
        sobrevooId={sobrevooFoco}
        onMapaPronto={setMapa}
      />
      {sobrevooAtivo && (
        <Sobrevoo
          map={mapa}
          alertas={alertas}
          carregando={alertasQuery.isPending}
          onAbrirAlerta={setSelecionado}
          onFoco={setSobrevooFoco}
          onEncerrar={() => {
            setSobrevooAtivo(false);
            setSobrevooFoco(null);
          }}
        />
      )}

      <div className="top-left-stack">
        <HeaderGlass dias={filtros.dias} />
        <BasemapToggle camada={camada} onTrocar={setCamada} />
        {/* No desktop as estatísticas moram na coluna direita; aqui só no celular. */}
        {!desktop && estatisticasAberto && <SeriePainel visivel />}
      </div>

      {alertasAberto && (
        <AlertsPanel
          visivel
          alertas={alertas}
          totalAlertas={alertasQuery.data?.total ?? null}
          carregando={alertasQuery.isPending}
          erro={alertasQuery.isError}
          onTentarDeNovo={() => void alertasQuery.refetch()}
          municipios={municipios}
          ufsDisponiveis={ufsQuery.data ?? []}
          dias={filtros.dias}
          ultimoFoco={ultimoFocoQuery.data ?? null}
          carregandoUltimoFoco={ultimoFocoQuery.isPending}
          selecionado={selecionado}
          onSelecionar={setSelecionado}
        />
      )}

      {desktop && estatisticasAberto && <EstatisticasPanel />}

      <SobrevooBannerInicial
        onIniciar={() => setSobrevooAtivo(true)}
        bloqueado={sobrevooAtivo || busca.tour === 1}
      />


    </main>
  );
}
