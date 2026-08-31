import { useEffect, useRef } from "react";
import type {
  AttributionControl,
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
 * - "mapa": estilo vetorial escuro do OpenFreeMap — sem chave, sem registro,
 *   sem cookie. Atribuição "© OpenStreetMap contributors © OpenFreeMap".
 *   O estilo é completo (glyphs e sprite próprios, relevo ne2_shaded embutido).
 * - "satelite": mosaico diário NASA EOSDIS GIBS (domínio público)
 */
const ESTILO_MAPA = "https://tiles.openfreemap.org/styles/dark";

/**
 * Enquadramento inicial na Amazônia (maior concentração de alertas). Os dados
 * cobrem todo o Brasil — isto é enquadramento, não escopo.
 */
const CENTER: [number, number] = [-60.0, -4.5];
const ZOOM = 4.5;

/* Paleta única do tema escuro (mapa e satélite). */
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
} as const;

function paletaDe(_camada: CamadaBase) {
  return PALETA.escuro;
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

function estiloDe(camada: CamadaBase): StyleSpecification | string {
  return camada === "satelite" ? estiloSatelite() : ESTILO_MAPA;
}

/*
 * O campo `glyphs` é global por estilo. No estilo do OpenFreeMap ele aponta
 * para os fontstacks Noto Sans do próprio serviço — "Open Sans Regular" não
 * existe lá e os rótulos sumiriam em silêncio. No satélite o estilo é nosso,
 * com os glifos auto-hospedados (public/fonts/glyphs).
 */
function fonteDe(camada: CamadaBase): string[] {
  return camada === "satelite" ? ["Open Sans Regular"] : ["Noto Sans Regular"];
}

/*
 * Marcadores por severidade: FORMA + COR + TAMANHO (§3 dos DESIGN_TOKENS).
 * Depender só de cor e tamanho reprova na regra anti-daltonismo, e sobre a
 * camada de satélite — padrão do painel — círculos de 7 px somem no ruído.
 * As formas repetem os ícones dos cards: ▲ crítica, ● alta, ◆ média, ■ baixa.
 */
const FORMAS = {
  CRITICA: { forma: "triangulo", tamanho: 18, cor: PALETA.escuro.CRITICA },
  ALTA: { forma: "circulo", tamanho: 16, cor: PALETA.escuro.ALTA },
  MEDIA: { forma: "losango", tamanho: 14, cor: PALETA.escuro.MEDIA },
  BAIXA: { forma: "quadrado", tamanho: 12, cor: PALETA.escuro.BAIXA },
} as const;

type ChaveForma = keyof typeof FORMAS;

const ICONE_PREFIXO = "alerta-forma-";

function desenharForma(ctx: CanvasRenderingContext2D, forma: string, c: number, r: number): void {
  ctx.beginPath();
  if (forma === "circulo") {
    ctx.arc(c, c, r, 0, Math.PI * 2);
  } else if (forma === "triangulo") {
    // Triângulo equilátero apontando para cima, centrado no pixel do foco.
    const h = r * 1.72;
    ctx.moveTo(c, c - h / 2);
    ctx.lineTo(c + r, c + h / 2);
    ctx.lineTo(c - r, c + h / 2);
  } else if (forma === "losango") {
    ctx.moveTo(c, c - r);
    ctx.lineTo(c + r, c);
    ctx.lineTo(c, c + r);
    ctx.lineTo(c - r, c);
  } else {
    const l = r * 0.86;
    ctx.rect(c - l, c - l, l * 2, l * 2);
  }
  ctx.closePath();
}

/*
 * Gera cada forma em canvas e registra com addImage (sdf: false — a cor da
 * severidade já vai desenhada). Halo duplo: traço escuro externo e traço claro
 * interno, mesmo princípio do halo de 3,5 px sob o contorno das TIs, para a
 * forma sobreviver a fundos claros e escuros do mosaico de satélite.
 */
function registrarIcones(map: MaplibreMap): void {
  const ratio = 2;
  for (const [chave, def] of Object.entries(FORMAS) as [
    ChaveForma,
    (typeof FORMAS)[ChaveForma],
  ][]) {
    const id = `${ICONE_PREFIXO}${chave}`;
    if (map.hasImage(id)) continue;
    const lado = (def.tamanho + 8) * ratio;
    const canvas = document.createElement("canvas");
    canvas.width = lado;
    canvas.height = lado;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    const c = lado / 2;
    const r = (def.tamanho / 2) * ratio;

    ctx.lineJoin = "round";
    desenharForma(ctx, def.forma, c, r);
    ctx.strokeStyle = "rgba(2, 2, 2, 0.82)";
    ctx.lineWidth = 5 * ratio;
    ctx.stroke();
    ctx.strokeStyle = "rgba(247, 244, 238, 0.92)";
    ctx.lineWidth = 2.4 * ratio;
    ctx.stroke();
    ctx.fillStyle = def.cor;
    ctx.fill();

    const dados = ctx.getImageData(0, 0, lado, lado);
    map.addImage(
      id,
      { width: lado, height: lado, data: new Uint8Array(dados.data.buffer) },
      { pixelRatio: ratio },
    );
  }
}

/* Expressão de ícone por severidade, com BAIXA como padrão. */
const EXPR_ICONE: unknown[] = [
  "match",
  ["get", "prioridade"],
  "CRITICA",
  `${ICONE_PREFIXO}CRITICA`,
  "ALTA",
  `${ICONE_PREFIXO}ALTA`,
  "MEDIA",
  `${ICONE_PREFIXO}MEDIA`,
  `${ICONE_PREFIXO}BAIXA`,
];

function reduzMovimento(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/* Aproximação de cubic-bezier(0.2, 0.8, 0.2, 1) para o easing do flyTo. */
function easeOutMapa(t: number): number {
  // Newton simplificado sobre a curva de Bézier cúbica (x1 = x2 = 0.2).
  // Como x1 e x2 são iguais por definição, a derivada se reduz a 3*(1-u)^2*0.2 + 3*u^2*0.8.
  let u = t;
  for (let i = 0; i < 5; i += 1) {
    const x = 3 * (1 - u) * (1 - u) * u * 0.2 + 3 * (1 - u) * u * u * 0.2 + u * u * u;
    const dx = 3 * (1 - u) * (1 - u) * 0.2 + 3 * u * u * (1 - 0.2);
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
  sobrevooId: string;
}

const IDS_CAMADAS = [
  "alerta-sobrevoo",
  "alerta-selecionado",
  "alertas-pontos",
  "alertas-cluster-count",
  "alertas-clusters",
  "tis-line",
  "tis-halo",
  "tis-fill",
];
const IDS_FONTES = ["alertas", "tis"];

/* Remove qualquer resto das nossas camadas/fontes — idempotente. */
function limparCamadasDeDados(map: MaplibreMap): void {
  for (const id of IDS_CAMADAS) if (map.getLayer(id)) map.removeLayer(id);
  for (const id of IDS_FONTES) if (map.getSource(id)) map.removeSource(id);
}

/*
 * Executa a ação só quando o estilo estiver de fato carregado. O evento
 * "styledata" dispara mais de uma vez e pode disparar antes de
 * isStyleLoaded() — nesse momento addSource lança "Style is not done loading".
 */
function aoEstiloPronto(map: MaplibreMap, acao: () => void): void {
  let feito = false;
  const tentar = () => {
    if (feito) return;
    if (!map.isStyleLoaded()) {
      /*
       * "idle" pode nunca chegar enquanto o estilo vetorial ainda busca
       * tiles; por isso a nova tentativa também é agendada por tempo.
       */
      map.once("idle", tentar);
      window.setTimeout(tentar, 120);
      return;
    }
    feito = true;
    acao();
  };
  tentar();
}



/*
 * (Re)cria as camadas de dados sobre o estilo base atual. Chamada no primeiro
 * "load" e sempre que o estilo base é trocado (o setStyle descarta as camadas).
 * É idempotente: limpa o que existir antes de montar, e limpa o estado parcial
 * se algo falhar no meio — assim uma falha nunca trava remontagens futuras.
 * Devolve true quando a montagem concluiu.
 */
function montarCamadasDeDados(map: MaplibreMap, camada: CamadaBase, dados: DadosCamadas): boolean {
  const cor = paletaDe(camada);
  const satelite = camada === "satelite";
  try {
    limparCamadasDeDados(map);
    montar(map, cor, satelite, camada, dados);
    return true;
  } catch (erro) {
    console.warn("Falha ao montar as camadas de dados do mapa:", erro);
    try {
      limparCamadasDeDados(map);
    } catch {
      /* nada mais a fazer: a próxima tentativa recomeça do zero. */
    }
    return false;
  }
}

function montar(
  map: MaplibreMap,
  cor: (typeof PALETA)["escuro"],
  satelite: boolean,
  camada: CamadaBase,
  dados: DadosCamadas,
): void {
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
      "fill-opacity": satelite ? 0.08 : 0.14,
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
  /*
   * Severidade por FORMA + COR + TAMANHO: ▲ crítica 18 · ● alta 16 ·
   * ◆ média 14 · ■ baixa 12, cada forma com halo escuro e traço claro.
   * icon-allow-overlap: sem isso o MapLibre esconde marcadores em aglomeração.
   */
  registrarIcones(map);
  map.addLayer({
    id: "alertas-pontos",
    type: "symbol",
    source: "alertas",
    filter: ["!", ["has", "point_count"]],
    layout: {
      "icon-image": EXPR_ICONE as never,
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
  });

  map.addLayer({
    id: "alerta-selecionado",
    type: "circle",
    source: "alertas",
    filter: ["==", ["get", "id"], dados.selecionadoId],
    paint: {
      "circle-color": "rgba(0, 0, 0, 0)",
      /* Anel maior que a nova forma, para circundá-la sem cobri-la. */
      "circle-radius": [
        "match",
        ["get", "prioridade"],
        "CRITICA",
        17,
        "ALTA",
        15.5,
        "MEDIA",
        14,
        12.5,
      ],

      "circle-stroke-width": 3,
      "circle-stroke-color": cor.selecionado,
    },
  });

  /* Halo ciano do alerta em foco durante o sobrevoo guiado. Estático: o
   * movimento do sobrevoo é a câmera, nada pulsa sobre dado de fogo. */
  map.addLayer({
    id: "alerta-sobrevoo",
    type: "circle",
    source: "alertas",
    filter: ["==", ["get", "id"], dados.sobrevooId],
    paint: {
      "circle-color": "rgba(0, 0, 0, 0)",
      "circle-radius": 24,
      "circle-stroke-width": 3,
      "circle-stroke-color": "#83D3CF",
      "circle-stroke-opacity": 0.9,
    },
  });
}

interface MapViewProps {
  alertas: Alerta[];
  tis: TerraIndigenaMapa[] | null;
  camada: CamadaBase;
  selecionado: Alerta | null;
  onSelecionar: (alerta: Alerta) => void;
  /* Alerta destacado pelo sobrevoo guiado (anel ciano), se houver. */
  sobrevooId?: string | null;
  /* Entrega a instância do mapa ao sobrevoo; null ao desmontar. */
  onMapaPronto?: (map: MaplibreMap | null) => void;
}

export function MapView({
  alertas,
  tis,
  camada,
  selecionado,
  onSelecionar,
  sobrevooId = null,
  onMapaPronto,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const veuRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  const prontoRef = useRef(false);
  const popupRef = useRef<Popup | null>(null);
  const camadaAtualRef = useRef<CamadaBase>(camada);
  const atribuicaoRef = useRef<AttributionControl | null>(null);
  const maplibreRef = useRef<typeof import("maplibre-gl") | null>(null);

  /* Refs sempre atuais para os listeners registrados uma única vez. */
  const alertasRef = useRef(alertas);
  alertasRef.current = alertas;
  const tisRef = useRef(tis);
  tisRef.current = tis;
  const selecionadoRef = useRef(selecionado);
  selecionadoRef.current = selecionado;
  const onSelecionarRef = useRef(onSelecionar);
  onSelecionarRef.current = onSelecionar;
  const sobrevooIdRef = useRef(sobrevooId);
  sobrevooIdRef.current = sobrevooId;
  const onMapaProntoRef = useRef(onMapaPronto);
  onMapaProntoRef.current = onMapaPronto;

  useEffect(() => {
    let cancelled = false;
    let map: MaplibreMap | undefined;

    void (async () => {
      // Importação dinâmica: o MapLibre só roda no navegador.
      const maplibregl = await import("maplibre-gl");
      maplibreRef.current = maplibregl;
      if (cancelled || !containerRef.current) return;

      map = new maplibregl.Map({
        container: containerRef.current,
        style: estiloDe(camadaAtualRef.current),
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

      map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "top-right");
      map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");
      // Atribuição sempre visível, empilhada no canto inferior esquerdo.
      // No modo "mapa" a atribuição do OpenFreeMap é declarada aqui; no
      // satélite ela vem da própria fonte GIBS.
      atribuicaoRef.current = new maplibregl.AttributionControl({
        compact: false,
        customAttribution:
          camadaAtualRef.current === "satelite"
            ? []
            : ["© OpenStreetMap contributors © OpenFreeMap"],
      });
      map.addControl(atribuicaoRef.current, "bottom-left");

      // Rótulos acessíveis em pt-BR para os controles nativos do MapLibre.
      const rotular = (seletor: string, rotulo: string, titulo?: string) => {
        const botao = containerRef.current?.querySelector<HTMLButtonElement>(seletor);
        if (!botao) return;
        botao.setAttribute("aria-label", rotulo);
        if (titulo) botao.setAttribute("title", titulo);
      };
      rotular(".maplibregl-ctrl-zoom-in", "Aproximar o mapa", "Aproximar");
      rotular(".maplibregl-ctrl-zoom-out", "Afastar o mapa", "Afastar");
      rotular(".maplibregl-ctrl-compass", "Reorientar o mapa para o norte");
      rotular(".maplibregl-ctrl-attrib-button", "Informações sobre as fontes do mapa");

      map.on("load", () => {
        if (!map) return;
        const alvo = map;
        aoEstiloPronto(alvo, () => {
          prontoRef.current = montarCamadasDeDados(alvo, camadaAtualRef.current, {
            alertas: alertasRef.current,
            tis: tisRef.current,
            selecionadoId: selecionadoRef.current?.id ?? "",
            sobrevooId: sobrevooIdRef.current ?? "",
          });
          onMapaProntoRef.current?.(alvo);
        });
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
          const centro = (feicao.geometry as Point).coordinates as [number, number];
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

      for (const camadaInterativa of ["alertas-pontos", "alertas-clusters", "tis-fill"]) {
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
      onMapaProntoRef.current?.(null);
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
    (map.getSource("alertas") as GeoJSONSource | undefined)?.setData(alertasParaGeoJSON(alertas));
  }, [alertas]);

  // Atualiza o overlay de TIs quando a consulta conclui (uma única vez).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !prontoRef.current || !tis) return;
    (map.getSource("tis") as GeoJSONSource | undefined)?.setData(tisParaGeoJSON(tis));
  }, [tis]);

  /*
   * Troca de camada base (OpenFreeMap escuro ↔ NASA GIBS).
   * A nova camada sobe com opacidade 0 e é revelada por um crossfade de
   * --dur-ui; sob prefers-reduced-motion a troca é corte seco.
   */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || camadaAtualRef.current === camada) return;
    camadaAtualRef.current = camada;
    prontoRef.current = false;
    popupRef.current?.remove();

    const veu = veuRef.current;
    if (!reduzMovimento() && veu) {
      veu.classList.remove("map-veu--ativo");
      void veu.offsetWidth; // reinicia a animação
      veu.classList.add("map-veu--ativo");
    }

    /* Atribuição correta por camada: o controle não aceita troca em voo. */
    const maplibregl = maplibreRef.current;
    if (maplibregl) {
      if (atribuicaoRef.current) map.removeControl(atribuicaoRef.current);
      atribuicaoRef.current = new maplibregl.AttributionControl({
        compact: false,
        customAttribution:
          camada === "satelite" ? [] : ["© OpenStreetMap contributors © OpenFreeMap"],
      });
      map.addControl(atribuicaoRef.current, "bottom-left");
    }

    map.setStyle(estiloDe(camada));

    /*
     * Esperar o "styledata" do NOVO estilo: logo após setStyle o
     * isStyleLoaded() ainda responde pelo estilo antigo, e montar naquele
     * instante faria as sobreposições serem descartadas pela troca.
     */
    map.once("styledata", () => {
      aoEstiloPronto(map, () => {
        prontoRef.current = montarCamadasDeDados(map, camada, {
          alertas: alertasRef.current,
          tis: tisRef.current,
          selecionadoId: selecionadoRef.current?.id ?? "",
          sobrevooId: sobrevooIdRef.current ?? "",
        });
      });
    });

  }, [camada]);

  /* Anel ciano do sobrevoo: só troca o filtro, sem remontar o mapa. */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !prontoRef.current) return;
    map.setFilter("alerta-sobrevoo", ["==", ["get", "id"], sobrevooId ?? ""]);
  }, [sobrevooId]);

  // Seleção: destaca o ponto no mapa e centraliza (flyTo; jumpTo se o
  // usuário prefere movimento reduzido).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !prontoRef.current) return;
    map.setFilter("alerta-selecionado", ["==", ["get", "id"], selecionado?.id ?? ""]);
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
        role="region"
        aria-label={`Mapa do Brasil com alertas e terras indígenas. ${alertas.length} alertas visíveis. Cada alerta é marcado por forma e cor: triângulo vinho para prioridade crítica, círculo dourado para alta, losango ciano para média e quadrado verde para baixa. A mesma informação está disponível na lista de alertas.`}
      />

      {/* Véu do crossfade entre camadas base — puramente decorativo. */}
      <div ref={veuRef} className="map-veu" aria-hidden="true" />
    </div>
  );
}
