import { useEffect, useRef, useState } from "react";
import { createLazyFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { SobrevooConvite } from "../components/SobrevooConvite";

/*
 * Página documental carregada sob demanda (code-splitting): o bundle inicial
 * do mapa não paga o custo deste conteúdo.
 */
export const Route = createLazyFileRoute("/como-funciona")({
  component: ComoFuncionaPage,
});

/* Link externo padronizado: nova aba, rel seguro e aviso a leitores de tela. */
function LinkExterno({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="sr-only"> (abre site externo)</span>
    </a>
  );
}

const PASSOS = [
  {
    titulo: "Satélite detecta",
    texto:
      "O INPE publica focos de calor do satélite de referência AQUA_M-T, atualizados várias vezes ao dia.",
  },
  {
    titulo: "Cruzamento espacial",
    texto:
      "Cada foco é comparado com os limites das 664 terras indígenas da FUNAI e com a malha dos 5.570 municípios do IBGE, no próprio banco de dados, com índice espacial.",
  },
  {
    titulo: "Regra gera alerta",
    texto:
      "Fogo dentro ou a menos de 5 km de terra indígena vira alerta; três ou mais focos na mesma célula de 0,74 km² em 30 dias viram alerta de reincidência.",
  },
  {
    titulo: "Encaminhamento",
    texto:
      "O painel monta o texto pronto com os dados do alerta e aponta o canal oficial de cada órgão. O envio é feito por uma pessoa, não automaticamente.",
  },
];

/*
 * Entrada escalonada conforme a pessoa rola (80/160/240/320 ms), com um
 * conector em SVG ligando os quatro passos: o desenho segue o caminho que o
 * dado percorre. Sob prefers-reduced-motion o conteúdo já nasce visível, o
 * conector nasce desenhado e nada corre.
 */
function PassosDoDado() {
  const fluxoRef = useRef<HTMLDivElement>(null);
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const alvo = fluxoRef.current;
    if (!alvo) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisivel(true);
      return;
    }
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) {
          setVisivel(true);
          observador.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observador.observe(alvo);
    return () => observador.disconnect();
  }, []);

  return (
    <div
      ref={fluxoRef}
      className={`doc-fluxo${visivel ? " doc-fluxo--visivel" : ""}`}
    >
      {/*
       * Conector do fluxo. Esta é a ÚNICA animação contínua do painel
       * (edge-flow): aqui o movimento É o conteúdo — o dado atravessa as
       * etapas, do satélite ao encaminhamento. Animação contínua sobre
       * alerta de fogo continua proibida: ali o movimento só chamaria
       * atenção para um dado que já é grave por si.
       */}
      <svg
        className="doc-conector"
        viewBox="0 0 2 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path className="doc-conector-traco" d="M1 0 V100" pathLength={1} />
        <path className="doc-conector-fluxo" d="M1 0 V100" pathLength={1} />
      </svg>

      <ol className="doc-passos">
        {PASSOS.map((passo, i) => (
          <li className="glass doc-passo" key={passo.titulo}>
            <svg
              className="doc-passo-no"
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
            >
              <circle cx="12" cy="12" r="5.5" />
            </svg>
            <span className="doc-passo-num" aria-hidden="true">
              {i + 1}
            </span>
            <div>
              <h3>{passo.titulo}</h3>
              <p>{passo.texto}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function ComoFuncionaPage() {
  return (
    <main className="doc-page">
      <div className="doc-container">
        <Link to="/" className="doc-back">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Voltar ao mapa
        </Link>

        <header className="doc-header">
          <h1>Como funciona</h1>
          <p className="doc-lead">
            O GeoCurupira cruza dados abertos federais para apontar
            fogo sobre terras indígenas e preparar o encaminhamento
            institucional de cada alerta. O mapa abre na Amazônia; os dados
            cobrem todo o Brasil.
          </p>
          <SobrevooConvite />
        </header>

        <section className="doc-section-plain" aria-labelledby="doc-caminho">
          <h2 id="doc-caminho">O caminho do dado</h2>
          <PassosDoDado />
        </section>

        <section className="glass doc-section" aria-labelledby="doc-diferenca">
          <h2 id="doc-diferenca">Por que não é só mais um painel</h2>
          <p>
            O BDQueimadas, do próprio INPE, já mostra focos de calor e já
            permite filtrar por terra indígena. O que ele não faz, e este painel
            faz:
          </p>
          <ul className="doc-lista">
            <li>
              <p>
                <strong>Classifica por gravidade.</strong> Fogo dentro do limite
                da terra indígena é crítico; fogo a até 5 km é alta. O portal
                entrega o ponto no mapa, não o juízo de gravidade.
              </p>
            </li>
            <li>
              <p>
                <strong>Detecta repetição.</strong> Três ou mais focos na mesma
                área de 0,74 km² em 30 dias viram um alerta próprio. Nenhum
                painel federal produz essa leitura — e ela é a maioria dos
                alertas deste painel.
              </p>
            </li>
            <li>
              <p>
                <strong>Prepara a mensagem.</strong> Texto pronto, com
                identificador, coordenadas com sistema de referência, o critério
                da regra e a ressalva de que foco de calor não prova autoria.
                Você copia e envia pelo canal oficial.
              </p>
            </li>
            <li>
              <p>
                <strong>Publica o resultado em API aberta.</strong> O alerta
                classificado vira dado para quem quiser reusar, não só imagem
                para olhar.
              </p>
            </li>
          </ul>
        </section>



        <section className="glass doc-section" aria-labelledby="doc-nao-faz">
          <h2 id="doc-nao-faz">O que este painel NÃO faz</h2>
          <ul className="doc-lista">
            <li>
              <p>
                <strong>Não envia denúncia automaticamente.</strong> O painel
                prepara o texto com os dados do alerta; quem envia, pelo canal
                oficial do órgão, é você.
              </p>
            </li>
            <li>
              <p>
                <strong>Não cobre desmatamento.</strong> A regra existe no
                motor, mas os dados do DETER ainda não foram ingeridos.
              </p>
            </li>
            <li>
              <p>
                <strong>Não cobre unidades de conservação.</strong> Mesma
                situação: a regra está pronta, faltam os dados do ICMBio.
              </p>
            </li>
            <li>
              <p>
                <strong>
                  O envio de alertas por email ainda está sendo ativado.
                </strong>{" "}
                O cadastro já é gravado, mas a entrega automática depende da
                chave do provedor de email.
              </p>
            </li>
          </ul>
        </section>

        <section className="glass doc-section" aria-labelledby="doc-fontes">
          <h2 id="doc-fontes">Fontes de dados</h2>
          <p>
            Todas as informações do painel vêm de bases públicas federais,
            atualizadas pelos órgãos responsáveis. Nenhum dado é estimado ou
            criado pelo projeto. A base de focos é nacional — não é um recorte
            amazônico.
          </p>
          <ul className="doc-lista">
            <li>
              <h3>INPE — Programa Queimadas</h3>
              <p>
                Focos de calor detectados por satélite em todo o Brasil. O
                painel usa o satélite de referência AQUA (sensor MODIS,
                identificado como AQUA_M-T), padrão de comparabilidade
                histórica do INPE. Licença: uso livre, mediante citação da
                fonte. Disponível no{" "}
                <LinkExterno href="https://queimadas.dgi.inpe.br/queimadas/bdqueimadas">
                  Banco de Dados de Queimadas
                </LinkExterno>{" "}
                e na plataforma{" "}
                <LinkExterno href="https://terrabrasilis.dpi.inpe.br/">
                  TerraBrasilis
                </LinkExterno>
                .
              </p>
            </li>
            <li>
              <h3>FUNAI — GeoServer</h3>
              <p>
                Limites oficiais das terras indígenas publicadas na camada
                nacional tis_poligonais da FUNAI, com fase de regularização e
                etnia. Licença: reprodução autorizada, mediante citação da
                fonte. Disponível no{" "}
                <LinkExterno href="https://geoserver.funai.gov.br/">
                  GeoServer da FUNAI
                </LinkExterno>
                .
              </p>
            </li>
            <li>
              <h3>IBGE — Malha municipal 2022</h3>
              <p>
                Limites e nomes dos municípios brasileiros, usados para
                localizar cada alerta. Licença: uso livre. Disponível no{" "}
                <LinkExterno href="https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais/15774-malhas.html">
                  portal de malhas territoriais do IBGE
                </LinkExterno>
                .
              </p>
            </li>
            <li>
              <h3>IBAMA — Dados abertos (SIFISC)</h3>
              <p>
                Autos de infração ambiental ingeridos na base do projeto como
                camada de apoio à análise; ainda sem exibição no painel e sem
                regra de alerta própria. Licença: dados abertos. Disponível
                no{" "}
                <LinkExterno href="https://dadosabertos.ibama.gov.br/">
                  portal de dados abertos do IBAMA
                </LinkExterno>
                .
              </p>
            </li>
          </ul>
        </section>

        <section className="glass doc-section" aria-labelledby="doc-regras">
          <h2 id="doc-regras">Como cada regra funciona</h2>
          <p>
            Cada alerta nasce de uma regra pública de cruzamento entre as
            camadas oficiais. As regras ativas hoje são duas:
          </p>
          <ul className="doc-lista">
            <li>
              <h3>Fogo próximo a terra indígena</h3>
              <p>
                Quando o satélite de referência AQUA registra um foco de calor
                a menos de 5 km de uma terra indígena em fase Regularizada ou
                Homologada, o painel gera um alerta. Se o foco cai dentro do
                limite da terra indígena, o alerta é classificado como
                crítico.
              </p>
            </li>
            <li>
              <h3>Reincidência de focos</h3>
              <p>
                O território é dividido em células hexagonais de cerca de
                0,74 km² (gradeado H3). Quando uma mesma célula acumula 3 ou
                mais focos de calor em 30 dias, o painel sinaliza reincidência
                — um padrão que indica fogo repetido na mesma área.
              </p>
            </li>
          </ul>
        </section>

        <section className="glass doc-section" aria-labelledby="doc-limites">
          <h2 id="doc-limites">Limites do monitoramento</h2>
          <p>
            O monitoramento usa ~2 passagens diárias do satélite de referência:
            não é tempo real. Os autos de infração do IBAMA estão carregados
            como camada de consulta, sem regra de alerta própria.
          </p>
        </section>

        <section className="glass doc-section" aria-labelledby="doc-licencas">
          <h2 id="doc-licencas">Licenças</h2>
          <ul className="doc-lista">
            <li>
              <p>
                <strong>Código-fonte:</strong> licença MIT — qualquer pessoa
                pode copiar, adaptar e redistribuir.
              </p>
            </li>
            <li>
              <p>
                <strong>Dados derivados</strong> (alertas e cruzamentos
                gerados pelo painel): licença CC-BY-SA 4.0.
              </p>
            </li>
            <li>
              <p>
                <strong>Bases originais</strong> (INPE, FUNAI, IBGE, IBAMA)
                mantêm as licenças dos órgãos de origem, citadas na seção de
                fontes.
              </p>
            </li>
            <li>
              <p>
                <strong>Mapas de base:</strong> OpenFreeMap (dados ©
                OpenStreetMap contributors, tiles vetoriais sem chave) no modo
                cartográfico e imagens de satélite NASA EOSDIS GIBS (domínio
                público).
              </p>
            </li>
          </ul>
        </section>
      </div>
    </main>
  );
}
