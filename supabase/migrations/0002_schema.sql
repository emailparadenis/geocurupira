-- APLICADA em 2026-08-24 no projeto Supabase `ordemcronologica`
-- (akrpeobnleeearqfgwew), schema dedicado `guardiao`, via MCP
-- (migrations guardiao_000N_*). Este arquivo espelha o que está no banco.
--
-- Migração 0002: schema principal (em `guardiao`)
--
-- Todas as geometrias usam SRID 4674 (SIRGAS 2000), padrão do IBGE e da FUNAI.
-- Cálculos de distância cast para geography, que faz projeção interna adequada.
--
-- h3_res8: text NOT NULL calculado pela ingestão (pacote Python `h3`, res 8),
-- porque as builds PG17 do Supabase não oferecem h3-pg.

set search_path = guardiao, extensions, public;

-- =========================================================================
-- Camada 1: focos de calor (INPE)
-- =========================================================================
create table if not exists foco_calor (
  id              bigserial primary key,
  data_hora       timestamptz not null,
  satelite        text not null,
  geom            geometry(Point, 4674) not null,
  h3_res8         text not null,   -- célula H3 res 8, calculada na ingestão
  municipio_ibge  char(7),
  uf              char(2),
  bioma           text,
  uso_solo        text,
  fonte_arquivo   text,
  ingest_at       timestamptz default now(),
  constraint foco_calor_dedup unique (satelite, data_hora, h3_res8)
);

comment on table foco_calor is
  'Focos de calor detectados por satélite, oriundos do BDQueimadas do INPE. Deduplicados por (satelite, data_hora, hexágono H3 res 8). h3_res8 é calculado na ingestão.';

-- =========================================================================
-- Camada 2: alertas de desmatamento (INPE TerraBrasilis)
-- =========================================================================
create table if not exists alerta_desmatamento (
  id              bigserial primary key,
  origem          text not null check (origem in ('DETER', 'PRODES')),
  identificador   text not null,
  data_alerta     date not null,
  area_ha         numeric(12,2),
  classe          text,
  municipio_ibge  char(7),
  uf              char(2),
  geom            geometry(MultiPolygon, 4674) not null,
  ingest_at       timestamptz default now(),
  constraint alerta_desmat_dedup unique (origem, identificador)
);

comment on table alerta_desmatamento is
  'Alertas de desmatamento do sistema DETER (semanal) e polígonos consolidados do PRODES (anual).';

-- =========================================================================
-- Camada 3: autos de infração ambiental (IBAMA)
-- =========================================================================
create table if not exists auto_infracao_ibama (
  seq_auto           bigint primary key,
  cd_auto            text,
  data_auto          date,
  valor_auto         numeric(14,2),
  tipo_auto          text,
  tipo_multa         text,
  municipio_ibge     char(7),
  municipio_nome     text,
  uf                 char(2),
  autuado_nome       text,
  autuado_cpfcnpj    text,
  situacao           text,
  bioma              text,
  geom               geometry(Point, 4674),
  ingest_at          timestamptz default now()
);

comment on table auto_infracao_ibama is
  'Autos de infração ambiental lavrados pelo IBAMA, base SIFISC. Coordenada é referência do local da infração.';

create table if not exists auto_infracao_enquadramento (
  seq_auto           bigint not null references auto_infracao_ibama(seq_auto) on delete cascade,
  seq_enquadramento  integer not null,
  artigo             text,
  paragrafo          text,
  inciso             text,
  norma              text,
  primary key (seq_auto, seq_enquadramento)
);

-- =========================================================================
-- Camada 4: áreas protegidas (TIs, UCs, quilombolas)
-- =========================================================================
create table if not exists area_protegida (
  id              bigserial primary key,
  tipo            text not null check (tipo in (
    'TI',                    -- Terra Indígena (FUNAI)
    'UC_INTEGRAL',           -- Unidade de Conservação de Proteção Integral
    'UC_USO_SUSTENTAVEL',    -- Unidade de Conservação de Uso Sustentável
    'QUILOMBOLA'             -- Território Quilombola (INCRA)
  )),
  nome            text not null,
  fase            text,      -- Regularizada, Homologada, Declarada, Delimitada, Em Estudo
  esfera          text,      -- federal, estadual, municipal
  categoria       text,      -- ex.: Parque Nacional, Reserva Extrativista
  etnia           text,      -- aplicável a TIs
  populacao_est   integer,
  area_km2        numeric(12,2),
  geom            geometry(MultiPolygon, 4674) not null,
  fonte           text,      -- FUNAI, ICMBio, INCRA
  atualizado_em   date,
  constraint area_protegida_dedup unique (tipo, nome, fase)
);

comment on table area_protegida is
  'Camada consolidada de áreas protegidas. Fontes: FUNAI (TIs), ICMBio (UCs federais), INCRA (quilombolas), órgãos estaduais para UCs estaduais.';

-- =========================================================================
-- Camada 5: comunidades e defensores cadastrados (dado sensível, RLS ativa)
-- =========================================================================
create table if not exists comunidade (
  id                uuid primary key default uuid_generate_v4(),
  nome              text not null,
  tipo              text check (tipo in ('indigena', 'quilombola', 'ribeirinha', 'extrativista', 'ong', 'defensor_individual')),
  geom              geometry(Point, 4674) not null,
  raio_alerta_km    integer default 25,
  responsavel_nome  text,
  email_contato     text,
  telefone_contato  text,
  associacao        text,
  aceita_alertas    boolean default true,
  criado_por        uuid,       -- auth.users.id
  criado_em         timestamptz default now(),
  atualizado_em     timestamptz default now()
);

comment on table comunidade is
  'Cadastro voluntário de comunidades e defensores que aceitam receber alertas dirigidos. Protegido por Row Level Security.';

-- =========================================================================
-- Camada 6: alertas gerados pelo motor de regras
-- =========================================================================
create table if not exists alerta_gerado (
  id                uuid primary key default uuid_generate_v4(),
  tipo              text not null,          -- FOCO_EM_UC_INTEGRAL, FOCO_PROXIMO_TI, REINCIDENCIA_H3, etc.
  prioridade        text not null check (prioridade in ('BAIXA', 'MEDIA', 'ALTA', 'CRITICA')),
  gatilho           jsonb not null,         -- payload com detalhes da regra que disparou
  foco_id           bigint references foco_calor(id),
  desmat_id         bigint references alerta_desmatamento(id),
  area_id           bigint references area_protegida(id),
  auto_id           bigint references auto_infracao_ibama(seq_auto),
  geom              geometry(Point, 4674),
  municipio_ibge    char(7),
  uf                char(2),
  encaminhado_mpf   boolean default false,
  encaminhado_em    timestamptz,
  criado_em         timestamptz default now()
);

comment on table alerta_gerado is
  'Alertas produzidos pelo motor de regras. Registro histórico permanente, jamais deletar.';

-- =========================================================================
-- Camada 7: notificações enviadas (dado sensível, RLS ativa)
-- =========================================================================
create table if not exists notificacao (
  id                uuid primary key default uuid_generate_v4(),
  alerta_id         uuid not null references alerta_gerado(id),
  comunidade_id     uuid references comunidade(id),
  canal             text not null check (canal in ('email', 'webhook', 'sms')),
  destinatario_hash text not null,          -- hash do email/telefone para auditoria sem expor PII
  status            text not null check (status in ('pendente', 'enviado', 'falha')),
  detalhe_erro      text,
  enviado_em        timestamptz,
  criado_em         timestamptz default now()
);

-- =========================================================================
-- Camada 8: cache de municípios IBGE
-- =========================================================================
create table if not exists municipio_ibge (
  codigo_ibge     char(7) primary key,
  nome            text not null,
  uf              char(2) not null,
  regiao          text,
  populacao       integer,
  area_km2        numeric(12,2),
  geom            geometry(MultiPolygon, 4674) not null
);

comment on table municipio_ibge is
  'Malha municipal 2022 do IBGE. Usado para agregações estatísticas e enriquecimento de dados brutos.';
