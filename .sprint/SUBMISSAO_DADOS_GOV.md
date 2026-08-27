# Cadastro do caso de reúso no dados.gov.br — texto pronto para colar

Item 6.3 do Edital CGU nº 46/2026 (admissibilidade 4.1.2 — **eliminatório**).
Fluxo: https://dados.gov.br → entrar com gov.br → "Reúsos" → "Cadastrar reúso".
Os campos abaixo seguem o formulário do portal; ajuste rótulos se o portal
tiver mudado.

---

**Título:** GeoCurupira, o guardião da floresta

**URL do reúso:** https://geocurupira.org

**Tipo de reúso:** Aplicação web (painel público com API aberta)

**Descrição:**

O GeoCurupira cruza, de forma automática e contínua, quatro bases federais
abertas — focos de calor do INPE/Programa Queimadas (satélite de referência
AQUA-MODIS), polígonos de terras indígenas da FUNAI (layer nacional
tis_poligonais), malha municipal do IBGE e autos de infração ambiental do
IBAMA — para gerar alertas classificados de fogo sobre terras indígenas de
todo o país.

O que o painel entrega além dos portais oficiais: (1) juízo de severidade —
fogo dentro do limite da TI é CRÍTICO, a até 5 km é ALTO; (2) detecção de
reincidência — 3 ou mais focos na mesma célula H3 de 0,74 km² em 30 dias
viram alerta próprio, leitura que nenhum painel federal produz; (3) peça de
encaminhamento pronta para os canais oficiais de MPF, FUNAI e IBAMA, com
identificador do alerta, datum e a ressalva de que foco de calor não prova
autoria; (4) os dados derivados publicados em API GeoJSON aberta, para que o
alerta classificado seja insumo de terceiros.

Cadastro público com double opt-in e proteção de dados de defensores
ambientais por Row Level Security; texto de consentimento LGPD público no
painel. Código aberto sob MIT; dados derivados sob CC-BY-SA.

**Dados utilizados (vincular os datasets no portal):**

- Focos de calor — INPE / Programa Queimadas
  (https://terrabrasilis.dpi.inpe.br/queimadas/portal/)
- Terras indígenas — FUNAI / GeoServer, layer tis_poligonais
  (https://www.gov.br/funai/pt-br/atuacao/terras-indigenas/geoprocessamento-e-mapas)
- Malha municipal — IBGE, API de Malhas v3
- Auto de infração ambiental — IBAMA / dados abertos
  (https://dadosabertos.ibama.gov.br/dataset/fiscalizacao-auto-de-infracao)

**Autor:** Denis Moura de Oliveira Rocha

**Contato:** contato@geocurupira.org

---

Depois de publicar, anote a URL do reúso cadastrado — ela entra no formulário
de inscrição do concurso e no README.
