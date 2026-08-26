# Alinhamento com o Edital CGU nº 46/2026

Documento de referência para preenchimento do formulário de inscrição no dados.gov.br e para o pitch da iniciativa junto à Comissão Julgadora.

## AVISO — pendência eliminatória em aberto

> **O item 6.3 do edital exige cadastro do projeto no Portal Brasileiro de Dados
> Abertos (dados.gov.br) como caso de reúso. Isso NÃO está feito.**
>
> É requisito de **admissibilidade**, não de mérito: sem ele, nada do que este
> documento descreve chega a ser avaliado. É a única tarefa do projeto cujo
> custo é uma tarde e cuja omissão anula todo o resto — e era, até esta data, o
> único item do backlog sem prazo marcado.
>
> Deve ser feito **com semanas de antecedência**, não na semana da inscrição: a
> homologação depende de terceiro e o link permanente precisa existir antes de
> o formulário ser preenchido. Dono: Denis.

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
- 510 alertas ativos em 26/08/2026: 358 de convergência foco×TI — 269 críticos com fogo detectado DENTRO de terra indígena, em 50 TIs distintas — e 152 de reincidência por célula H3. Janelas distintas e declaradas: a regra de proximidade opera em 24 horas, a de reincidência em 30 dias
- Cobertura: 664 terras indígenas da camada nacional da FUNAI (511 Regularizadas/Homologadas elegíveis para a regra de proximidade), 5.570 municípios
- 146.060 focos do satélite de referência AQUA_M-T ingeridos, cobrindo 13 meses
  (01/08/2025 a 24/08/2026) — série contínua, sem mês ausente, com a curva sazonal
  completa: pico de 28.294 em outubro/2025, vale de 1.757 em abril/2026
- 8.319 focos caíram DENTRO de terra indígena nos últimos 12 meses de calendário,
  6,6% do total do período. A proporção mensal subiu de 1,8% em novembro/2025 para
  18,3% em julho/2026
- Cobertura nacional, todos os biomas: Cerrado 39,7%, Amazônia 34,2%, Caatinga 16,6%,
  Mata Atlântica 8,6%, Pantanal 0,6%, Pampa 0,3%
- 13.692 autos de infração do IBAMA dos últimos 12 meses, 99,1% georreferenciados

### Benefício para a sociedade ou economia (peso 2)

Encurta o ciclo entre detecção satelital e resposta institucional. O sistema já produz o insumo da proteção: em agosto/2026 gerou 358 alertas de convergência foco×TI — 269 críticos com fogo detectado DENTRO de terra indígena, em 50 TIs distintas — publicados em API aberta consumível por MPF, FUNAI e sociedade civil hoje, com o painel gerando o texto de encaminhamento pronto para os canais oficiais de cada órgão. O despacho automático de notificações por email a comunidades cadastradas é o estágio seguinte, com canal técnico (Edge Function + provedor SMTP) projetado e RLS de proteção de dados de contato já ativa e testada.

Externalidades positivas mensuráveis:
- Redução do tempo de resposta a incêndios em áreas protegidas
- Maior efetividade da fiscalização do IBAMA por foco em reincidentes (regra REINCIDENCIA_H3)
- Fortalecimento do controle social sobre política ambiental

### Replicabilidade e escalabilidade (peso 1)

Código licenciado MIT. Dados derivados sob CC-BY-SA 4.0. README com passo a passo completo. Documentação técnica em `docs/`. Infraestrutura sobre camadas gratuitas ou de baixo custo (Supabase, GitHub Actions, MapLibre GL JS livre; basemaps NASA GIBS — domínio público — e CARTO com atribuição, com alternativa auto-hospedável OpenFreeMap/Protomaps registrada como plano B). Replicabilidade do frontend **verificada de fato em 25/08/2026**, não mais inferida: com Node 24 LTS recém-instalado numa máquina que nunca tinha tido Node, `npm install` resolveu 321 pacotes a partir do `package.json` (sem nenhum lockfile presente) e `npm run build` concluiu com código de saída 0, gerando cliente e SSR completos em `.output/`. A única dependência com cara de plataforma, `@lovable.dev/vite-tanstack-config`, está no registro público do npm sob licença MIT. Ou seja: qualquer pessoa clona, roda dois comandos e tem o painel — sem conta na Lovable, sem chave proprietária.

Um estado ou município interessado em replicar o modelo com seus próprios dados abertos precisa apenas:
1. Substituir as fontes federais por equivalentes locais quando aplicável
2. Ajustar as regras de alerta ao contexto
3. Redeployar

## A pergunta que derruba o projeto na banca, e a resposta

Registrada aqui porque o parecer do jurado simulado apontou esta omissão como o
buraco mais grave dos dez documentos: a documentação se comparava a
"TerraBrasilis, painéis do IBAMA e da FUNAI" de forma genérica, chamava todos de
"visualização passiva" e **nunca nomeava o concorrente mais próximo**.

### "O INPE já deixa filtrar foco por terra indígena e já oferece assinatura de alertas no BDQueimadas. O que exatamente este projeto faz que ele não faz?"

O BDQueimadas faz, de fato, as duas coisas. A resposta não é negar isso — é
dizer onde o trabalho começa depois dele:

| | BDQueimadas (INPE) | Guardião da Floresta |
| --- | --- | --- |
| Mostra focos no mapa | Sim | Sim |
| Filtra por terra indígena | Sim | Sim |
| **Classifica por gravidade** | Não — entrega o ponto | Sim: fogo DENTRO do limite é CRÍTICA, até 5 km é ALTA |
| **Detecta reincidência** | Não | Sim: 3+ focos na mesma célula H3 de 0,74 km² em 30 dias. **152 dos 510 alertas** |
| **Prepara a peça de encaminhamento** | Não | Sim: identificador, coordenada com datum, critério da regra, ressalva de que foco não prova autoria, canal oficial de cada órgão |
| **Publica o resultado derivado em API aberta** | Publica o dado bruto | Publica o **alerta classificado**, reusável por terceiros |
| Declara o que NÃO cobre | Não | Sim, em seção própria do painel |

A diferença de fundo: o portal oficial entrega **detecção**. Este projeto
entrega **juízo sobre a detecção** — gravidade, recorrência e destinatário —
que é a etapa em que hoje se gasta trabalho humano em cada órgão.

### "Quem usa isso, e como você sabe?"

**A documentação não responde, e é honesto reconhecer:** `inscricao_alerta`,
`comunidade` e `notificacao` estão em zero. Não há carta de interesse, não há
órgão parceiro, não há conversa registrada com associação indígena, MPF ou
defensor. Para um edital com 40% do peso em benefício social, esta é a lacuna
mais cara do projeto — e a mais barata de fechar: um único email de uma
coordenação regional do MPF ou de uma associação dizendo "temos interesse"
valeria mais, na banca, que as 21 migrações.

**Pendência aberta, dono Denis, sem data.** Critério de desbloqueio: pelo menos
uma manifestação escrita de interesse, de qualquer das três frentes.

### "O alerta chega em alguém?"

**Não, e o projeto diz isso em quatro lugares diferentes** — nesta página, no
README, na seção "O que este painel NÃO faz" do painel, e em
`docs/BLOCO_A_CADASTRO.md` §9, com dono e critério de desbloqueio. O canal
técnico está construído e testado; falta a chave do provedor de email.

Até 25/08/2026 o painel violava a própria regra num ponto: a tela de sucesso do
cadastro dizia "Enviamos um email para você", e uma rotina apagava o cadastro
72 horas depois. Corrigido na migração 0021 — enquanto não houver remetente, a
inscrição vive 90 dias e o texto declara que nada foi enviado. Fica registrado
porque a correção vale menos do que o hábito de procurar por esse tipo de erro.

## Ordem de desempate (item 8.6)

O rubric define ordem de desempate: benefício social > relevância > inovação > apresentação > replicabilidade. O projeto foi otimizado para os dois primeiros critérios, que também são os de maior peso, coincidência não casual.

## Prêmios (item 11)

As três iniciativas mais bem colocadas recebem certificado, selo Vencedor no 2º Concurso de Reúso de Dados Abertos e divulgação no Portal Brasileiro de Dados Abertos. Integrantes da equipe podem ser convidados por até um ano após a premiação para eventos, cursos e missões técnicas da CGU.

Menções honrosas podem ser concedidas a iniciativas de destaque em critérios específicos, sem colocação no pódio.

## Vedação a servidores da CGU (item 3.4)

Denis é servidor da SEFAZ-AM, não da CGU. Está apto a participar.

## Múltiplas inscrições (item 6.6)

O mesmo participante ou equipe pode inscrever mais de uma iniciativa, desde que os reúsos sejam suficientemente distintos. Recomenda-se inscrever Guardião da Floresta e, em paralelo, AlertaGolpe.BR como segunda submissão. As duas iniciativas usam bases federais completamente diferentes e atendem causas distintas (ambiental e segurança digital).
