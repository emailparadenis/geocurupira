import { useEffect, useRef } from "react";
import type {
  GeoJSONSource,
  Map as MaplibreMap,
  MapLayerMouseEvent,
  Popup,
  StyleSpecification,
} from "maplibre-gl";
import type { FeatureCollection, MultiPolygon, Point } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";

import type { Alerta, CamadaBase, TerraIndigenaMapa } from "../lib/alertas";

/**
 * Camadas base (nenhuma exige token proprietário):
 * - "mapa": raster escuro CARTO Dark Matter — "© OpenStreetMap contributors © CARTO"
 * - "claro": OpenFreeMap Positron (vetorial, MIT/ODbL) — leitura ao ar livre
 * - "satelite": mosaico diário NASA EOSDIS GIBS (domínio público)
 */
const BASE_STYLE: StyleSpecification = {
  version: 8,
  name: "guardioes-dark-base",
  /*
   * Glifos servidos localmente (public/fonts/glyphs): os rótulos vetoriais do
   * painel são só as contagens dos clusters (dígitos), cobertas pelo range
   * 0-255. Nada de depender do endpoint de demonstração do MapLibre.
   */
  glyphs: "/fonts/glyphs/{fontstack}/{range}.pbf",
  sources: {
    "carto-dark": {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
        "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
        "https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
        "https://d.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
      ],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors © CARTO",
    },
  },
  layers: [{ id: "carto-dark", type: "raster", source: "carto-dark" }],
};

/**
 * Enquadramento inicial na Amazônia (maior concentração de alertas). Os dados
 * cobrem todo o Brasil — isto é enquadramento, não escopo.
 */
const CENTER: [number, number] = [-60.0, -4.5];
const ZOOM = 4.5;

/*
 * Paletas por camada base. No modo claro as cores escurecem para manter
 * contraste AA sobre fundo claro, e o contorno dos marcadores fica claro.
 */
const PALETA = {
  escuro: {
    CRITICA: "#C25062",
    ALTA: "#E7D3B0",
    MEDIA: "#83D3CF",
    BAIXA: "#88C9A4",
    contorno: "rgba(2, 2, 2, 0.55)",
    cluster: "rgba(131, 211, 207, 0.85)",
    clusterTexto: "#06211F",
    ti: "#C8ADF3",
    selecionado: "#E7D3B0",
  },
  claro: {
    CRITICA: "#A32B3D",
    ALTA: "#8A6D3B",
    MEDIA: "#17706C",
    BAIXA: "#2F7D4F",
    contorno: "rgba(255, 255, 255, 0.85)",
    cluster: "rgba(23, 112, 108, 0.9)",
    clusterTexto: "#FFFFFF",
    ti: "#7B4FBF",
    selecionado: "#8A6D3B",
  },
} as const;

function paletaDe(camada: CamadaBase) {
  return camada === "claro" ? PALETA.claro : PALETA.escuro;
}

const VAZIO: FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

/*
 * Mosaico diário NASA EOSDIS GIBS (domínio público). A data é a de ONTEM em
 * UTC: o mosaico de hoje ainda está sendo processado e falharia em 404.
 */
function dataGibsOntem(): string {
  const agora = new Date();
  const ontem = new Date(
    Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() - 1),
  );
  return ontem.toISOString().slice(0, 10); // YYYY-MM-DD
}

function estiloSatelite(): StyleSpecification {
  return {
    version: 8,
    name: "guardioes-satelite",
    glyphs: "/fonts/glyphs/{fontstack}/{range}.pbf",
    sources: {
      "gibs-sat": {
        type: "raster",
        tiles: [
          `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${dataGibsOntem()}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
        ],
        tileSize: 256,
        maxzoom: 9, // acima disso o MapLibre faz overzoom natural
        attribution: "Imagens © NASA EOSDIS GIBS",
      },
    },
    layers: [{ id: "gibs-sat", type: "raster", source: "gibs-sat" }],
  };
}

/*
 * OpenFreeMap Positron: estilo vetorial sem chave, código MIT e dados ODbL.
 * Baixado uma única vez e cacheado; a atribuição obrigatória é injetada nas
 * fontes do estilo para aparecer no controle de atribuição do mapa.
 */
const ATRIBUICAO_OFM =
  "OpenFreeMap © OpenMapTiles Data from OpenStreetMap";
let estiloClaroCache: StyleSpecification | null = null;

async function estiloClaro(): Promise<StyleSpecification> {
  if (estiloClaroCache) return estiloClaroCache;
  const resposta = await fetch("https://tiles.openfreemap.org/styles/positron");
  const estilo = (await resposta.json()) as StyleSpecification;
  for (const fonte of Object.values(estilo.sources)) {
    (fonte as { attribution?: string }).attribution = ATRIBUICAO_OFM;
  }
  estiloClaroCache = estilo;
  return estilo;
}

async function estiloDe(camada: CamadaBase): Promise<StyleSpecification> {
  if (camada === "claro") return estiloClaro();
  if (camada === "satelite") return estiloSatelite();
  return BASE_STYLE;
}

/* A fonte disponível muda com o estilo: local nos nossos, Noto no Positron. */
function fonteDe(camada: CamadaBase): string[] {
  return camada === "claro" ? ["Noto Sans Regular"] : ["Open Sans Regular"];
}

function reduzMovimento(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/* Aproximação de cubic-bezier(0.2, 0.8, 0.2, 1) para o easing do flyTo. */
function easeOutMapa(t: number): number {
  // Newton simplificado sobre a curva de Bézier cúbica (x1=.2, x2=.2).
  let u = t;
  for (let i = 0; i < 5; i += 1) {
    const x =
      3 * (1 - u) * (1 - u) * u * 0.2 + 3 * (1 - u) * u * u * 0.2 + u * u * u;
    const dx =
      3 * (1 - u) * (1 - u) * 0.2 +
      6 * (1 - u) * u * (0.2 - 0.2) +
      3 * u * u * (1 - 0.2);
    if (Math.abs(dx) < 1e-6) break;
    u -= (x - t) / dx;
  }
  return 3 * (1 - u) * (1 - u) * u * 0.8 + 3 * (1 - u) * u * u * 1 + u * u * u;
}

function alertasParaGeoJSON(alertas: Alerta[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: alertas
      .filter((a) => a.geom)
      .map((a) => ({
        type: "Feature" as const,
        geometry: a.geom as Point,
        properties: { id: a.id, prioridade: a.prioridade },
      })),
  };
}

function tisParaGeoJSON(tis: TerraIndigenaMapa[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: tis
      .filter((ti) => ti.geojson)
      .map((ti) => ({
        type: "Feature" as const,
        geometry: ti.geojson as MultiPolygon,
        properties: {
          nome: ti.nome,
          fase: ti.fase,
          etnia: ti.etnia ?? "",
        },
      })),
  };
}

interface DadosCamadas {
  alertas: Alerta[];
  tis: TerraIndigenaMapa[] | null;
  selecionadoId: string;
}

/*
 * (Re)cria as camadas de dados sobre o estilo base atual. Chamada no primeiro
 * "load" e sempre que o estilo base é trocado (o setStyle descarta as camadas).
 */
function montarCamadasDeDados(
  map: MaplibreMap,
  camada: CamadaBase,
  dados: DadosCamadas,
): void {
  if (map.getSource("tis")) return;
  const cor = paletaDe(camada);
  const satelite = camada === "satelite";

  map.addSource("tis", {
    type: "geojson",
    data: dados.tis ? tisParaGeoJSON(dados.tis) : VAZIO,
  });
  map.addLayer({
    id: "tis-fill",
    type: "fill",
    source: "tis",
    paint: {
      "fill-color": cor.ti,
      "fill-opacity": satelite ? 0.08 : camada === "claro" ? 0.12 : 0.14,
    },
  });
  // Halo escuro sob o traço — só na camada de satélite (fundo variável).
  map.addLayer({
    id: "tis-halo",
    type: "line",
    source: "tis",
    layout: { visibility: satelite ? "visible" : "none" },
    paint: { "line-color": "#020202", "line-width": 3.5 },
  });
  map.addLayer({
    id: "tis-line",
    type: "line",
    source: "tis",
    paint: { "line-color": cor.ti, "line-width": satelite ? 2.5 : 2 },
  });

  map.addSource("alertas", {
    type: "geojson",
    data: alertasParaGeoJSON(dados.alertas),
    cluster: true,
    clusterRadius: 64,
    clusterMaxZoom: 12,
  });
  map.addLayer({
    id: "alertas-clusters",
    type: "circle",
    source: "alertas",
    filter: ["has", "point_count"],
    paint: {
      "circle-color": cor.cluster,
      "circle-radius": ["step", ["get", "point_count"], 16, 10, 20, 50, 26],
      "circle-stroke-width": 2,
      "circle-stroke-color": cor.contorno,
    },
  });
  map.addLayer({
    id: "alertas-cluster-count",
    type: "symbol",
    source: "alertas",
    filter: ["has", "point_count"],
    layout: {
      "text-field": ["get", "point_count_abbreviated"],
      "text-font": fonteDe(camada),
      "text-size": 12,
    },
    paint: { "text-color": cor.clusterTexto },
  });
  /* Severidade por COR + TAMANHO: CRÍTICA 10 · ALTA 8,5 · MÉDIA 7 · BAIXA 5,5. */
  map.addLayer({
    id: "alertas-pontos",
    type: "circle",
    source: "alertas",
    filter: ["!", ["has", "point_count"]],
    paint: {
      "circle-color": [
        "match",
        ["get", "prioridade"],
        "CRITICA",
        cor.CRITICA,
        "ALTA",
        cor.ALTA,
        "MEDIA",
        cor.MEDIA,
        cor.BAIXA,
      ],
      "circle-radius": [
        "match",
        ["get", "prioridade"],
        "CRITICA",
        10,
        "ALTA",
        8.5,
        "MEDIA",
        7,
        5.5,
      ],
      "circle-stroke-width": 2,
      "circle-stroke-color": cor.contorno,
    },
  });
  map.addLayer({
    id: "alerta-selecionado",
    type: "circle",
    source: "alertas",
    filter: ["==", ["get", "id"], dados.selecionadoId],
    paint: {
      "circle-color": "rgba(0, 0, 0, 0)",
      "circle-radius": [
        "match",
        ["get", "prioridade"],
        "CRITICA",
        13.5,
        "ALTA",
        12,
        "MEDIA",
        10.5,
        9,
      ],
      "circle-stroke-width": 3,
      "circle-stroke-color": cor.selecionado,
    },
  });
}

interface MapViewProps {
  alertas: Alerta[];
  tis: TerraIndigenaMapa[] | null;
  camada: CamadaBase;
  selecionado: Alerta | null;
  onSelecionar: (alerta: Alerta) => void;
}

export function MapView({
  alertas,
  tis,
  camada,
  selecionado,
  onSelecionar,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const veuRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  const prontoRef = useRef(false);
  const popupRef = useRef<Popup | null>(null);
  const camadaAtualRef = useRef<CamadaBase>(camada);

  /* Refs sempre atuais para os listeners registrados uma única vez. */
  const alertasRef = useRef(alertas);
  alertasRef.current = alertas;
  const tisRef = useRef(tis);
  tisRef.current = tis;
  const selecionadoRef = useRef(selecionado);
  selecionadoRef.current = selecionado;
  const onSelecionarRef = useRef(onSelecionar);
  onSelecionarRef.current = onSelecionar;

  useEffect(() => {
    let cancelled = false;
    let map: MaplibreMap | undefined;

    void (async () => {
      // Importação dinâmica: o MapLibre só roda no navegador.
      const maplibregl = await import("maplibre-gl");
      const estiloInicial = await estiloDe(camadaAtualRef.current);
      if (cancelled || !containerRef.current) return;

      map = new maplibregl.Map({
        container: containerRef.current,
        style: estiloInicial,
        center: CENTER,
        zoom: ZOOM,
        attributionControl: false,
        cooperativeGestures: false,
      });
      mapRef.current = map;
      // Handle de depuração (somente em dev) para testes automatizados.
      if (import.meta.env.DEV) {
        (window as unknown as Record<string, unknown>)["__mapaGuardiao"] = map;
      }

      map.addControl(
        new maplibregl.NavigationControl({ visualizePitch: false }),
        "top-right",
      );
      map.addControl(
        new maplibregl.ScaleControl({ unit: "metric" }),
        "bottom-left",
      );
      // Atribuição sempre visível, empilhada no canto inferior esquerdo.
      map.addControl(
        new maplibregl.AttributionControl({ compact: false }),
        "bottom-left",
      );

      // Rótulos acessíveis em pt-BR para os controles nativos do MapLibre.
      const rotular = (seletor: string, rotulo: string, titulo?: string) => {
        const botao =
          containerRef.current?.querySelector<HTMLButtonElement>(seletor);
        if (!botao) return;
        botao.setAttribute("aria-label", rotulo);
        if (titulo) botao.setAttribute("title", titulo);
      };
      rotular(".maplibregl-ctrl-zoom-in", "Aproximar o mapa", "Aproximar");
      rotular(".maplibregl-ctrl-zoom-out", "Afastar o mapa", "Afastar");
      rotular(".maplibregl-ctrl-compass", "Reorientar o mapa para o norte");
      rotular(
        ".maplibregl-ctrl-attrib-button",
        "Informações sobre as fontes do mapa",
      );

      map.on("load", () => {
        if (!map) return;
        montarCamadasDeDados(map, camadaAtualRef.current, {
          alertas: alertasRef.current,
          tis: tisRef.current,
          selecionadoId: selecionadoRef.current?.id ?? "",
        });
        prontoRef.current = true;
      });

      // Clique num ponto abre a ficha do alerta correspondente.
      map.on("click", "alertas-pontos", (evento: MapLayerMouseEvent) => {
        const id = evento.features?.[0]?.properties?.["id"];
        const alvo = alertasRef.current.find((a) => a.id === id);
        if (alvo) onSelecionarRef.current(alvo);
      });

      // Clique num cluster aproxima o zoom até expandir (transição suave).
      map.on("click", "alertas-clusters", (evento: MapLayerMouseEvent) => {
        void (async () => {
          if (!map) return;
          const feicao = evento.features?.[0];
          if (!feicao) return;
          const clusterId = feicao.properties?.["cluster_id"];
          if (clusterId == null) return;
          const fonte = map.getSource("alertas") as GeoJSONSource;
          const zoom = await fonte.getClusterExpansionZoom(clusterId);
          const centro = (feicao.geometry as Point)
            .coordinates as [number, number];
          if (reduzMovimento()) map.jumpTo({ center: centro, zoom });
          else map.easeTo({ center: centro, zoom, easing: easeOutMapa });
        })();
      });

      // Clique numa TI mostra tooltip em vidro com nome/fase/etnia.
      map.on("click", "tis-fill", (evento: MapLayerMouseEvent) => {
        if (!map || !evento.lngLat) return;
        const props = evento.features?.[0]?.properties;
        if (!props) return;
        const nomeTI = props["nome"] as string | undefined;
        if (!nomeTI) return;

        const conteudo = document.createElement("div");
        conteudo.className = "ti-popup-content";
        const nome = document.createElement("strong");
        nome.textContent = nomeTI;
        conteudo.appendChild(nome);
        const fase = document.createElement("p");
        fase.textContent = `Fase: ${props["fase"]}`;
        conteudo.appendChild(fase);
        const etniaTxt = props["etnia"] as string | undefined;
        if (etniaTxt) {
          const etnia = document.createElement("p");
          etnia.textContent = `Etnia: ${etniaTxt}`;
          conteudo.appendChild(etnia);
        }

        popupRef.current?.remove();
        const popup = new maplibregl.Popup({
          className: "ti-popup",
          maxWidth: "280px",
          closeButton: true,
        })
          .setLngLat(evento.lngLat)
          .setDOMContent(conteudo)
          .addTo(map);
        popupRef.current = popup;
        const botaoFechar = popup
          .getElement()
          .querySelector<HTMLButtonElement>(".maplibregl-popup-close-button");
        botaoFechar?.setAttribute("aria-label", "Fechar");
        botaoFechar?.setAttribute("title", "Fechar");
      });

      for (const camadaInterativa of [
        "alertas-pontos",
        "alertas-clusters",
        "tis-fill",
      ]) {
        map.on("mouseenter", camadaInterativa, () => {
          if (map) map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", camadaInterativa, () => {
          if (map) map.getCanvas().style.cursor = "";
        });
      }
    })();

    return () => {
      cancelled = true;
      prontoRef.current = false;
      popupRef.current?.remove();
      popupRef.current = null;
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  // Atualiza os pontos quando os alertas mudam (filtros aplicados).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !prontoRef.current) return;
    (map.getSource("alertas") as GeoJSONSource | undefined)?.setData(
      alertasParaGeoJSON(alertas),
    );
  }, [alertas]);

  // Atualiza o overlay de TIs quando a consulta conclui (uma única vez).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !prontoRef.current || !tis) return;
    (map.getSource("tis") as GeoJSONSource | undefined)?.setData(
      tisParaGeoJSON(tis),
    );
  }, [tis]);

  /*
   * Troca de camada base (CARTO escuro ↔ OpenFreeMap Positron ↔ NASA GIBS).
   * A nova camada sobe com opacidade 0 e é revelada por um crossfade de
   * --dur-ui; sob prefers-reduced-motion a troca é corte seco.
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || camadaAtualRef.current === camada) return;
    camadaAtualRef.current = camada;
    let cancelado = false;

    void (async () => {
      const estilo = await estiloDe(camada);
      if (cancelado || !mapRef.current) return;
      prontoRef.current = false;
      popupRef.current?.remove();

      const veu = veuRef.current;
      const animar = !reduzMovimento() && veu;
      if (animar) {
        veu.classList.remove("map-veu--ativo");
        void veu.offsetWidth; // reinicia a animação
        veu.classList.add("map-veu--ativo");
      }

      map.setStyle(estilo);
      map.once("styledata", () => {
        montarCamadasDeDados(map, camada, {
          alertas: alertasRef.current,
          tis: tisRef.current,
          selecionadoId: selecionadoRef.current?.id ?? "",
        });
        prontoRef.current = true;
      });
    })();

    return () => {
      cancelado = true;
    };
  }, [camada]);

  // Seleção: destaca o ponto no mapa e centraliza (flyTo; jumpTo se o
  // usuário prefere movimento reduzido).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !prontoRef.current) return;
    map.setFilter("alerta-selecionado", [
      "==",
      ["get", "id"],
      selecionado?.id ?? "",
    ]);
    if (selecionado?.geom) {
      const centro = selecionado.geom.coordinates as [number, number];
      const zoomAlvo = Math.max(map.getZoom(), 7);
      if (reduzMovimento()) map.jumpTo({ center: centro, zoom: zoomAlvo });
      else
        map.flyTo({
          center: centro,
          zoom: zoomAlvo,
          curve: 1.42,
          speed: 1.2,
          easing: easeOutMapa,
        });
    }
  }, [selecionado]);

  return (
    <div className="map-wrap">
      <div
        ref={containerRef}
        className="map-shell"
        role="application"
        aria-label={`Mapa do Brasil com alertas e terras indígenas. ${alertas.length} alertas visíveis.`}
      />
      {/* Véu do crossfade entre camadas base — puramente decorativo. */}
      <div ref={veuRef} className="map-veu" aria-hidden="true" />
    </div>
  );
}
