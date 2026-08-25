# Fontes de dados

Catálogo completo das bases federais consumidas pelo projeto. Toda URL foi verificada em agosto de 2026. Endpoints podem sofrer alteração sem aviso, especialmente em portais menos maduros (FUNAI, TerraBrasilis).

## 1. INPE, Programa Queimadas (BDQUEIMADAS)

Origem oficial dos focos de calor detectados por satélite.

| Item | Detalhe |
| --- | --- |
| Portal | https://terrabrasilis.dpi.inpe.br/queimadas/portal/ |
| Documentação | https://data.inpe.br/queimadas/bdqueimadas/ |
| Licença | Livre, sem cadastro |
| Atualização | A cada três horas |
| Cobertura temporal | Desde 1998 |
| Satélite de referência | AQUA (MODIS) |

Downloads:

- Mensal: `https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/mensal/Brasil/focos_mensal_br_YYYYMM.csv`
- Anual: `https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/anual/Brasil/focos_br_ref_YYYY.zip`
- KML tempo quase real: consultar portal para link atual

Volumes de referência:

| Ano | Focos (satélite referência) |
| --- | --- |
| 2025 | 136.393 |
| 2024 | 278.299 |
| 2023 | 189.901 |
| 2022 | 200.763 |
| 2021 | 184.081 |
| 2020 | 222.797 |
| 2019 | 197.632 |

Colunas relevantes: `data_hora_gmt`, `satelite`, `pais`, `estado`, `municipio`, `bioma`, `latitude`, `longitude`, `frp`.

## 2. IBAMA, autos de infração ambiental

Base SIFISC (Sistema de Fiscalização), publicada no portal de dados abertos.

| Item | Detalhe |
| --- | --- |
| Portal | https://dadosabertos.ibama.gov.br/dataset/fiscalizacao-auto-de-infracao |
| Licença | Dados Abertos (aberta) |
| Atualização | Semanal |
| Tutorial | https://www.gov.br/ibama/pt-br/servicos/consultas/autuacoes-e-embargos |

Recursos:

- Autos: `https://stibamadadosabertosprd.blob.core.windows.net/dados-abertos/dados/SIFISC/auto_infracao/auto_infracao/auto_infracao_csv.zip`
- Anexos: `https://dadosabertos.ibama.gov.br/dados/SIFISC/auto_infracao/anexo/anexo_csv.zip`
- Enquadramento legal: `https://dadosabertos.ibama.gov.br/dados/SIFISC/auto_infracao/enquadramento/enquadramento_csv.zip`
- Espécimes: `https://dadosabertos.ibama.gov.br/dados/SIFISC/auto_infracao/especime/especime_csv.zip`
- Biomas: `https://dadosabertos.ibama.gov.br/dados/SIFISC/auto_infracao/bioma/bioma_csv.zip`

Observação do próprio IBAMA: autos lavrados a partir de outubro de 2019 podem aparecer duplicados por conta da associação com múltiplos polígonos de autuação. Deduplicar pela chave `SEQ_AUTO_INFRACAO`.

Colunas relevantes: `SEQ_AUTO_INFRACAO`, `CD_AUTO_INFRACAO`, `DT_HORA_AUTO_INFRACAO`, `VAL_AUTO_INFRACAO`, `TIPO_AUTO`, `NOME_INFRATOR`, `CPF_CNPJ_INFRATOR`, `NUM_LATITUDE_AUTO`, `NUM_LONGITUDE_AUTO`, `MUNICIPIO`, `UF`, `DES_STATUS_FORMULARIO`.

## 3. FUNAI, Terras Indígenas

Polígonos oficiais de TIs em suas várias fases administrativas.

| Item | Detalhe |
| --- | --- |
| Portal metadados | https://www.gov.br/funai/pt-br/atuacao/terras-indigenas/geoprocessamento-e-mapas |
| GeoServer | https://geoserver.funai.gov.br/geoserver/web/ |
| Painel | https://www.gov.br/funai/pt-br/atuacao/terras-indigenas/geoprocessamento-e-mapas/painel-terras-indigenas |
| Licença | Reprodução mediante citação da fonte |
| Atualização | Mensal |

Fases administrativas: Em Estudo, Delimitada, Declarada, Homologada, Regularizada, Reservada, Dominial Indígena. O motor de alertas prioriza Homologada e Regularizada, que são as fases com maior proteção jurídica.

Endpoint WFS típico (validar typename no GeoServer):

```
https://geoserver.funai.gov.br/geoserver/wfs?service=WFS&version=2.0.0&request=GetFeature&typeName=Funai:tis_poligonais&outputFormat=application/json&srsName=EPSG:4674
```

Formatos alternativos disponíveis: Shapefile, KML, XLSX, CSV, ODS.

## 4. INPE, TerraBrasilis (DETER e PRODES)

Alertas semanais de desmatamento (DETER) e polígonos consolidados anuais (PRODES).

| Item | Detalhe |
| --- | --- |
| Portal | https://terrabrasilis.dpi.inpe.br |
| Cobertura | Amazônia Legal (DETER, PRODES) e Cerrado (PRODES) |
| Licença | Livre |

Rotina de ingestão marcada como pendente. Ver `CLAUDE.md` seção 8.

## 5. IBGE, malha municipal

Base cartográfica para agregações e enriquecimento.

| Item | Detalhe |
| --- | --- |
| Portal | https://www.ibge.gov.br/geociencias/downloads-geociencias.html |
| Recorte usado | Malha municipal 2022 |
| SRID nativo | SIRGAS 2000 (EPSG:4674) |

Denis já opera essa base no projeto `AmazonasDashboard`. Recomenda-se reaproveitar o mesmo GeoJSON.

## 6. Fontes complementares para expansão futura

- ICMBio, Unidades de Conservação Federais (https://dados.gov.br)
- INCRA, Territórios Quilombolas
- CAR, Cadastro Ambiental Rural (https://www.car.gov.br) — licenciamento restritivo, exige avaliação jurídica antes de reúso
- MPF, Sistema de Informação de Áreas de Litígio Fundiário
- Coiab, dados de defensores ameaçados (base restrita, mediante parceria formal)
