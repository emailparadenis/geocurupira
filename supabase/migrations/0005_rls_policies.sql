-- APLICADA em 2026-08-24 no projeto Supabase `ordemcronologica`
-- (akrpeobnleeearqfgwew), schema dedicado `guardiao`, via MCP
-- (migrations guardiao_000N_*). Este arquivo espelha o que está no banco.
--
-- Migração 0005: Row Level Security e grants (em `guardiao`)
--
-- Dados públicos (focos, autos, TIs, alertas gerados, municípios) ficam
-- acessíveis via anon key para viabilizar o painel público e a API GeoJSON.
--
-- Dados sensíveis (comunidade, notificacao) exigem autenticação e restrição
-- de escopo. Um usuário só vê os cadastros que ele mesmo criou.

set search_path = guardiao, extensions, public;

-- =========================================================================
-- Dados públicos — leitura anônima liberada
-- =========================================================================
alter table foco_calor enable row level security;
drop policy if exists "leitura publica de focos" on foco_calor;
create policy "leitura publica de focos"
  on foco_calor for select
  using (true);

alter table alerta_desmatamento enable row level security;
drop policy if exists "leitura publica de desmatamento" on alerta_desmatamento;
create policy "leitura publica de desmatamento"
  on alerta_desmatamento for select
  using (true);

alter table auto_infracao_ibama enable row level security;
drop policy if exists "leitura publica de autos" on auto_infracao_ibama;
create policy "leitura publica de autos"
  on auto_infracao_ibama for select
  using (true);

alter table auto_infracao_enquadramento enable row level security;
drop policy if exists "leitura publica de enquadramentos" on auto_infracao_enquadramento;
create policy "leitura publica de enquadramentos"
  on auto_infracao_enquadramento for select
  using (true);

alter table area_protegida enable row level security;
drop policy if exists "leitura publica de areas protegidas" on area_protegida;
create policy "leitura publica de areas protegidas"
  on area_protegida for select
  using (true);

alter table alerta_gerado enable row level security;
drop policy if exists "leitura publica de alertas" on alerta_gerado;
create policy "leitura publica de alertas"
  on alerta_gerado for select
  using (true);

alter table municipio_ibge enable row level security;
drop policy if exists "leitura publica de municipios" on municipio_ibge;
create policy "leitura publica de municipios"
  on municipio_ibge for select
  using (true);

-- =========================================================================
-- Dados sensíveis — apenas o próprio usuário autenticado
-- =========================================================================
alter table comunidade enable row level security;

drop policy if exists "usuario ve suas comunidades" on comunidade;
create policy "usuario ve suas comunidades"
  on comunidade for select
  using (auth.uid() = criado_por);

drop policy if exists "usuario cria sua comunidade" on comunidade;
create policy "usuario cria sua comunidade"
  on comunidade for insert
  with check (auth.uid() = criado_por);

drop policy if exists "usuario edita suas comunidades" on comunidade;
create policy "usuario edita suas comunidades"
  on comunidade for update
  using (auth.uid() = criado_por)
  with check (auth.uid() = criado_por);

drop policy if exists "usuario apaga suas comunidades" on comunidade;
create policy "usuario apaga suas comunidades"
  on comunidade for delete
  using (auth.uid() = criado_por);

alter table notificacao enable row level security;

drop policy if exists "usuario ve notificacoes de suas comunidades" on notificacao;
create policy "usuario ve notificacoes de suas comunidades"
  on notificacao for select
  using (
    exists (
      select 1 from comunidade c
      where c.id = notificacao.comunidade_id
        and c.criado_por = auth.uid()
    )
  );

-- =========================================================================
-- Escrita nas tabelas de ingestão — apenas service_role
-- =========================================================================
-- O service_role bypassa RLS automaticamente, então não precisamos criar
-- policies de INSERT/UPDATE nas tabelas de dados públicos. Os scripts de
-- ingestão em Python usam SUPABASE_SERVICE_ROLE_KEY, que NÃO passa por RLS
-- — é exatamente por isso que ela nunca pode chegar ao frontend. O painel
-- público usa SUPABASE_ANON_KEY, que só tem SELECT e é filtrada pelas
-- policies acima.

-- =========================================================================
-- Grants explícitos do schema guardiao
-- =========================================================================
-- Num schema custom, os roles do Supabase NÃO ganham privilégios
-- automaticamente (diferente de `public`): tudo aqui é explícito.
-- service_role bypassa RLS mas ainda precisa de privilégios de tabela.
grant usage on schema guardiao to anon, authenticated, service_role;

grant select on all tables in schema guardiao to anon, authenticated;

grant all on all tables in schema guardiao to service_role;
grant usage, select on all sequences in schema guardiao to service_role;

-- Objetos futuros: só service_role nasce com acesso; anon recebe grant
-- manual. Deliberadamente NÃO há default privileges para anon — tabela
-- futura nasce fechada ao público (e sequences não são legíveis por anon:
-- SELECT em sequence exporia last_value, vazando contagem de linhas).
alter default privileges in schema guardiao grant all on tables to service_role;
alter default privileges in schema guardiao grant usage, select on sequences to service_role;
