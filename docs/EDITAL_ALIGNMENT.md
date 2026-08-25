# Alinhamento com o Edital CGU nº 46/2026

Documento de referência para preenchimento do formulário de inscrição no dados.gov.br e para o pitch da iniciativa junto à Comissão Julgadora.

## Requisitos de admissibilidade (item 4.1)

| Requisito | Como o projeto atende |
| --- | --- |
| 4.1.1 formulário submetido no prazo | Ação manual no encerramento do desenvolvimento |
| 4.1.2 cadastro como caso de reúso no Portal Brasileiro de Dados Abertos | Ver `DEPLOYMENT.md` seção 10 |
| 4.1.3 promoção de acesso a direitos, transparência, controle social, políticas públicas | Motor de alertas dirigido a MPF, FUNAI e associações comunitárias |
| 4.1.4 utilização e identificação de dados públicos em formato aberto | Em uso: INPE (CSV), FUNAI (GeoJSON/WFS), IBGE (GeoJSON/API de Malhas), IBAMA (CSV/ZIP, camada de apoio). Planejadas com regra pronta: DETER/PRODES, ICMBio |

## Vedações (item 4.2 e 4.3)

O projeto não promove preconceito, discriminação ou desinformação. Não foi premiado no 1º Concurso de Reúso de Dados. Está apto.

## Critérios de julgamento (item 8.2)

### Apresentação e usabilidade (peso 1)

Painel público em React + MapLibre GL JS (construído via Lovable, código exportável), dark glassmorphism sobre a especificação de `docs/DESIGN_TOKENS.md`. Mapa com clustering, alternância satélite (NASA GIBS) / cartográfico (CARTO), overlay das 664 TIs, filtros por UF, período, regra e prioridade resolvidos no servidor, e ficha de alerta com ação institucional embutida que PREPARA o encaminhamento — texto pronto para copiar + canal oficial (Sala de Atendimento ao Cidadão do MPF, Fala.BR/FUNAI, Linha Verde e Fala.BR do IBAMA). Acessibilidade WCAG 2.1 AA. Suíte de testes com evidência em `docs/SPRINT4_LOG.md`.

### Inovação e originalidade (peso 1)

Motor de regras espaciais executado no próprio banco cruzando, hoje, três bases federais ativas (INPE, FUNAI, IBGE), com IBAMA como camada de apoio e duas camadas adicionais de regra pronta (DETER/PRODES, ICMBio) aguardando ingestão — arquitetura desenhada para cinco, estado de cada uma declarado no painel. Portais oficiais existentes (TerraBrasilis, painel do IBAMA, painel FUNAI) são estritamente visualização passiva. A novidade é o cruzamento operacional, a geração de alertas com destinatário definido e a exposição de API GeoJSON pública que permite reúso de reúso.

### Relevância e impacto (peso 2)

A pauta de proteção de defensores ambientais e comunidades tradicionais tem massa crítica internacional após o caso Bruno Pereira e Dom Phillips. O recorte do projeto são as terras indígenas de todo o país — e os dados mostram que o problema não se resume à Amazônia: no período monitorado, o Cerrado concentra mais focos de calor que o bioma amazônico. A taxa histórica de queimadas em áreas protegidas do Amazonas justifica intervenção sistêmica: os dados públicos existem, mas ninguém os cruzou operacionalmente antes.

Métricas verificadas (25/08/2026, queries em `docs/SPRINT4_LOG.md`):
- 246 alertas ativos em 25/08/2026: 109 de convergência foco×TI — 81 críticos com fogo detectado DENTRO de terra indígena, em 21 TIs distintas — e 137 de reincidência por célula H3. Janelas distintas e declaradas: a regra de proximidade opera em 24 horas, a de reincidência em 30 dias
- Cobertura: 664 terras indígenas da camada nacional da FUNAI (511 Regularizadas/Homologadas elegíveis para a regra de proximidade), 5.570 municípios
- 143.978 focos do satélite de referência AQUA_M-T ingeridos, cobrindo 13 meses
  (01/08/2025 a 24/08/2026) — série contínua, sem mês ausente, com a curva sazonal
  completa: pico de 28.294 em outubro/2025, vale de 1.757 em abril/2026
- 8.319 focos caíram DENTRO de terra indígena nos últimos 12 meses de calendário,
  6,6% do total do período. A proporção mensal subiu de 1,8% em novembro/2025 para
  18,3% em julho/2026
- Cobertura nacional, todos os biomas: Cerrado 39,7%, Amazônia 34,2%, Caatinga 16,6%,
  Mata Atlântica 8,6%, Pantanal 0,6%, Pampa 0,3%
- 13.692 autos de infração do IBAMA dos últimos 12 meses, 99,1% georreferenciados

### Benefício para a sociedade ou economia (peso 2)

Encurta o ciclo entre detecção satelital e resposta institucional. O sistema já produz o insumo da proteção: em agosto/2026 gerou 109 alertas de convergência foco×TI — 81 críticos com fogo detectado DENTRO de terra indígena, em 21 TIs distintas — publicados em API aberta consumível por MPF, FUNAI e sociedade civil hoje, com o painel gerando o texto de encaminhamento pronto para os canais oficiais de cada órgão. O despacho automático de notificações por email a comunidades cadastradas é o estágio seguinte, com canal técnico (Edge Function + provedor SMTP) projetado e RLS de proteção de dados de contato já ativa e testada.

Externalidades positivas mensuráveis:
- Redução do tempo de resposta a incêndios em áreas protegidas
- Maior efetividade da fiscalização do IBAMA por foco em reincidentes (regra REINCIDENCIA_H3)
- Fortalecimento do controle social sobre política ambiental

### Replicabilidade e escalabilidade (peso 1)

Código licenciado MIT. Dados derivados sob CC-BY-SA 4.0. README com passo a passo completo. Documentação técnica em `docs/`. Infraestrutura sobre camadas gratuitas ou de baixo custo (Supabase, GitHub Actions, MapLibre GL JS livre; basemaps NASA GIBS — domínio público — e CARTO com atribuição, com alternativa auto-hospedável OpenFreeMap/Protomaps registrada como plano B). Pendência declarada de replicabilidade: versionar o código do frontend neste repositório com build standalone (`npm run build`) fora da plataforma Lovable.

Um estado ou município interessado em replicar o modelo com seus próprios dados abertos precisa apenas:
1. Substituir as fontes federais por equivalentes locais quando aplicável
2. Ajustar as regras de alerta ao contexto
3. Redeployar

## Ordem de desempate (item 8.6)

O rubric define ordem de desempate: benefício social > relevância > inovação > apresentação > replicabilidade. O projeto foi otimizado para os dois primeiros critérios, que também são os de maior peso, coincidência não casual.

## Prêmios (item 11)

As três iniciativas mais bem colocadas recebem certificado, selo Vencedor no 2º Concurso de Reúso de Dados Abertos e divulgação no Portal Brasileiro de Dados Abertos. Integrantes da equipe podem ser convidados por até um ano após a premiação para eventos, cursos e missões técnicas da CGU.

Menções honrosas podem ser concedidas a iniciativas de destaque em critérios específicos, sem colocação no pódio.

## Vedação a servidores da CGU (item 3.4)

Denis é servidor da SEFAZ-AM, não da CGU. Está apto a participar.

## Múltiplas inscrições (item 6.6)

O mesmo participante ou equipe pode inscrever mais de uma iniciativa, desde que os reúsos sejam suficientemente distintos. Recomenda-se inscrever Guardião da Floresta e, em paralelo, AlertaGolpe.BR como segunda submissão. As duas iniciativas usam bases federais completamente diferentes e atendem causas distintas (ambiental e segurança digital).
