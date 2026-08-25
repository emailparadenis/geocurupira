-- 0016 — Cadastro público "Seja um Guardião"
--
-- Bloco A dos ajustes de produto. Tabela de inscrição para receber alertas
-- por email, escrita EXCLUSIVAMENTE pela anon key sob política RLS de INSERT
-- com `with check` explícito, jamais aberta.
--
-- Decisões registradas (ver docs/BLOCO_A_CADASTRO.md):
--  1. Três perfis (cidadao / lideranca / instituicao), não um. O perfil
--     `instituicao` recebe detalhe adicional do alerta; a verificação é por
--     domínio de email institucional, com fallback "pendente de verificação
--     manual" — nunca auto-elevação por autodeclaração.
--  2. Granularidade geográfica NUNCA é coordenada. Só código IBGE de
--     município (até 10) ou UF inteira. O projeto existe porque defensores
--     ambientais correm risco físico; a própria base não pode recriar esse
--     risco. Não há coluna de geometria nesta tabela, por desenho.
--  3. Double opt-in obrigatório: nasce `pendente`, só `confirmado` recebe
--     notificação. Pendentes expiram em 72h e são apagadas por rotina.
--  4. Anti-enumeração: email duplicado NÃO devolve 409. O gatilho devolve
--     NULL e a resposta é idêntica à de um cadastro novo.
--  5. Anti-abuso em duas camadas: rate-limit por IP (hash) e global, e
--     prova de trabalho (PoW sha256) emitida pelo servidor. PoW foi escolhida
--     em vez de captcha de terceiro para não introduzir dependência externa
--     nem secret novo — o edital pontua replicabilidade.
--  6. LGPD: consentimento versionado obrigatório; no descadastro os dados de
--     contato são apagados na hora e sobra apenas o hash, para auditoria.

-- ---------------------------------------------------------------------------
-- 1. Desafio de prova de trabalho (captcha sem terceiros)
-- ---------------------------------------------------------------------------

create table if not exists guardiao.desafio_pow (
  id          uuid primary key default gen_random_uuid(),
  salt        text        not null,
  dificuldade smallint    not null check (dificuldade between 3 and 6),
  criado_em   timestamptz not null default now(),
  expira_em   timestamptz not null default now() + interval '15 minutes',
  usado_em    timestamptz
);

comment on table guardiao.desafio_pow is
  'Desafios de prova de trabalho de uso unico para o formulario de cadastro. O cliente precisa achar um nonce cujo sha256(salt + ":" + nonce) comece com N zeros hexadecimais. Custo real para bot, imperceptivel para pessoa.';

create index if not exists idx_desafio_pow_expira on guardiao.desafio_pow (expira_em);

-- ---------------------------------------------------------------------------
-- 2. Inscrição
-- ---------------------------------------------------------------------------

create table if not exists guardiao.inscricao_alerta (
  id                  uuid        primary key default gen_random_uuid(),

  perfil              text        not null
                                  check (perfil in ('cidadao','lideranca','instituicao')),

  -- PII: apagado no descadastro. email_hash sobrevive para deduplicação.
  email               text        check (email is null or email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$'),
  email_hash          text        not null,

  -- Abrangência: OU uma UF inteira, OU até 10 municípios. Nunca coordenada.
  uf                  char(2),
  municipios_ibge     text[]      not null default '{}',

  organizacao         text        check (organizacao is null or length(organizacao) <= 160),
  orgao               text        check (orgao is null or length(orgao) <= 160),
  area_atuacao        text        check (area_atuacao is null or length(area_atuacao) <= 240),

  verificacao         text        not null default 'nao_aplicavel'
                                  check (verificacao in ('nao_aplicavel','dominio_institucional','pendente_manual')),

  status              text        not null default 'pendente'
                                  check (status in ('pendente','confirmado','descadastrado')),

  token_confirmacao   uuid        not null default gen_random_uuid(),
  token_gestao        uuid        not null default gen_random_uuid(),
  confirmado_em       timestamptz,
  descadastrado_em    timestamptz,

  consentimento_lgpd  boolean     not null check (consentimento_lgpd),
  consentimento_versao text       not null,
  consentimento_em    timestamptz not null default now(),

  ip_hash             text,
  honeypot            text,
  desafio_id          uuid,
  desafio_nonce       text,

  criado_em           timestamptz not null default now(),
  expira_em           timestamptz not null default now() + interval '72 hours',

  constraint ck_abrangencia check (
    (uf is not null and cardinality(municipios_ibge) = 0)
    or (uf is null and cardinality(municipios_ibge) between 1 and 10)
  ),
  constraint ck_status_coerente check (
    (status <> 'confirmado' or confirmado_em is not null)
    and (status <> 'descadastrado' or (descadastrado_em is not null and email is null))
    and (status = 'descadastrado' or email is not null)
  )
);

comment on table guardiao.inscricao_alerta is
  'Cadastro publico para recebimento de alertas. Escrita so por anon sob RLS com with check; leitura por anon e impossivel (sem policy de select e sem grant). Nenhuma coordenada de residencia e armazenada, por desenho.';
comment on column guardiao.inscricao_alerta.municipios_ibge is
  'Codigos IBGE de 7 digitos. Menor granularidade geografica aceita: municipio.';

create unique index if not exists uq_inscricao_email_ativo
  on guardiao.inscricao_alerta (email_hash)
  where status in ('pendente','confirmado');

create unique index if not exists uq_inscricao_token_confirmacao
  on guardiao.inscricao_alerta (token_confirmacao);
create unique index if not exists uq_inscricao_token_gestao
  on guardiao.inscricao_alerta (token_gestao);
create index if not exists idx_inscricao_ip_hash
  on guardiao.inscricao_alerta (ip_hash, criado_em desc);
create index if not exists idx_inscricao_status
  on guardiao.inscricao_alerta (status, criado_em desc);
create index if not exists idx_inscricao_uf on guardiao.inscricao_alerta (uf)
  where status = 'confirmado';
create index if not exists idx_inscricao_municipios
  on guardiao.inscricao_alerta using gin (municipios_ibge);

-- ---------------------------------------------------------------------------
-- 3. Emissão de desafio PoW (anon pode chamar)
-- ---------------------------------------------------------------------------

create or replace function guardiao.novo_desafio()
returns json
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $fn$
declare
  v_id uuid;
  v_salt text;
  v_dif smallint := 4;
begin
  delete from guardiao.desafio_pow where expira_em < now() - interval '1 hour';

  v_salt := encode(gen_random_bytes(16), 'hex');
  insert into guardiao.desafio_pow (salt, dificuldade)
  values (v_salt, v_dif)
  returning id into v_id;

  return json_build_object('id', v_id, 'salt', v_salt, 'dificuldade', v_dif);
end;
$fn$;

revoke execute on function guardiao.novo_desafio() from public;
grant execute on function guardiao.novo_desafio() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Gatilho de guarda do cadastro
-- ---------------------------------------------------------------------------

create or replace function guardiao.fn_guarda_inscricao()
returns trigger
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $fn$
declare
  v_ip       text;
  v_ip_hash  text;
  v_n        int;
  v_desafio  guardiao.desafio_pow%rowtype;
  v_hash     text;
  v_validos  int;
  v_dominio  text;
begin
  -- (a) Campo-isca. Bot preencheu: descarta em silencio, resposta identica
  --     a de sucesso para nao ensinar o atacante.
  if coalesce(new.honeypot, '') <> '' then
    return null;
  end if;
  new.honeypot := null;

  -- (b) Normalizacao. O hash usa um sal fixo, nunca o email cru.
  new.email := nullif(btrim(new.email), '');
  if new.email is null then
    raise exception 'Email obrigatorio.' using errcode = '22023';
  end if;
  new.email_hash := encode(
    digest(lower(new.email) || '|guardiao-inscricao-v1', 'sha256'), 'hex');

  -- (c) IP do PostgREST (nao existe fora de requisicao HTTP).
  v_ip := coalesce(
    nullif(btrim(split_part(
      current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1)), ''),
    'sem-ip');
  v_ip_hash := encode(digest(v_ip || '|guardiao-ip-v1', 'sha256'), 'hex');
  new.ip_hash := v_ip_hash;

  -- (d) Rate-limit em tres faixas. Erros explicitos: o usuario legitimo
  --     precisa entender por que foi barrado (nada de sucesso simulado).
  select count(*) into v_n from guardiao.inscricao_alerta
   where ip_hash = v_ip_hash and criado_em > now() - interval '1 hour';
  if v_n >= 3 then
    raise exception 'Muitas tentativas a partir desta conexao. Tente novamente em uma hora.'
      using errcode = '53400';
  end if;

  select count(*) into v_n from guardiao.inscricao_alerta
   where ip_hash = v_ip_hash and criado_em > now() - interval '1 day';
  if v_n >= 20 then
    raise exception 'Limite diario de cadastros desta conexao atingido.'
      using errcode = '53400';
  end if;

  select count(*) into v_n from guardiao.inscricao_alerta
   where criado_em > now() - interval '1 hour';
  if v_n >= 200 then
    raise exception 'Cadastro temporariamente indisponivel por excesso de solicitacoes.'
      using errcode = '53400';
  end if;

  -- (e) Abrangencia precisa existir de verdade na malha do IBGE.
  if new.uf is not null then
    new.uf := upper(new.uf);
    if not exists (select 1 from guardiao.municipio_ibge where uf = new.uf) then
      raise exception 'UF inexistente na malha do IBGE.' using errcode = '22023';
    end if;
    new.municipios_ibge := '{}';
  else
    select count(*) into v_validos
      from guardiao.municipio_ibge
     where codigo_ibge = any (new.municipios_ibge);
    if v_validos <> cardinality(new.municipios_ibge) then
      raise exception 'Municipio inexistente na malha do IBGE.' using errcode = '22023';
    end if;
  end if;

  -- (f) Prova de trabalho: existe, nao expirou, nao foi usada e bate.
  if new.desafio_id is null then
    raise exception 'Desafio de verificacao ausente.' using errcode = '22023';
  end if;
  select * into v_desafio from guardiao.desafio_pow where id = new.desafio_id for update;
  if not found or v_desafio.usado_em is not null or v_desafio.expira_em < now() then
    raise exception 'Verificacao expirada. Recarregue o formulario e tente de novo.'
      using errcode = '22023';
  end if;
  v_hash := encode(
    digest(v_desafio.salt || ':' || coalesce(new.desafio_nonce, ''), 'sha256'), 'hex');
  if left(v_hash, v_desafio.dificuldade) <> repeat('0', v_desafio.dificuldade) then
    raise exception 'Verificacao invalida.' using errcode = '22023';
  end if;
  update guardiao.desafio_pow set usado_em = now() where id = v_desafio.id;
  new.desafio_nonce := null;

  -- (g) Perfil institucional: dominio conhecido eleva; o resto fica pendente
  --     de verificacao MANUAL. Nunca auto-elevacao por autodeclaracao.
  if new.perfil = 'instituicao' then
    v_dominio := split_part(lower(new.email), '@', 2);
    if v_dominio ~ '(^|\.)(gov|mp|jus|leg|mil|edu)\.br$' then
      new.verificacao := 'dominio_institucional';
    else
      new.verificacao := 'pendente_manual';
    end if;
  else
    new.verificacao := 'nao_aplicavel';
  end if;

  -- (h) Ja existe cadastro ativo: devolve NULL. O cliente recebe o mesmo 201
  --     de um cadastro novo — e isso que impede enumerar emails.
  if exists (
    select 1 from guardiao.inscricao_alerta
     where email_hash = new.email_hash and status in ('pendente','confirmado')
  ) then
    return null;
  end if;

  -- (i) Campos de controle sao do servidor, sempre. O grant por coluna ja
  --     impede o cliente de tentar; isto e a segunda tranca.
  new.status            := 'pendente';
  new.token_confirmacao := gen_random_uuid();
  new.token_gestao      := gen_random_uuid();
  new.confirmado_em     := null;
  new.descadastrado_em  := null;
  new.consentimento_em  := now();
  new.criado_em         := now();
  new.expira_em         := now() + interval '72 hours';

  return new;
end;
$fn$;

drop trigger if exists trg_guarda_inscricao on guardiao.inscricao_alerta;
create trigger trg_guarda_inscricao
  before insert on guardiao.inscricao_alerta
  for each row execute function guardiao.fn_guarda_inscricao();

-- ---------------------------------------------------------------------------
-- 5. Confirmação (double opt-in) e descadastro
-- ---------------------------------------------------------------------------

create or replace function guardiao.confirmar_inscricao(p_token uuid)
returns json
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $fn$
declare
  v_status text;
begin
  update guardiao.inscricao_alerta
     set status = 'confirmado', confirmado_em = now()
   where token_confirmacao = p_token
     and status = 'pendente'
     and expira_em > now()
  returning status into v_status;

  if v_status is not null then
    return json_build_object('ok', true, 'mensagem', 'Cadastro confirmado.');
  end if;

  if exists (select 1 from guardiao.inscricao_alerta
              where token_confirmacao = p_token and status = 'confirmado') then
    return json_build_object('ok', true, 'mensagem', 'Cadastro ja estava confirmado.');
  end if;

  return json_build_object('ok', false,
    'mensagem', 'Link invalido ou expirado. Faca o cadastro novamente.');
end;
$fn$;

create or replace function guardiao.descadastrar_inscricao(p_token uuid)
returns json
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $fn$
declare
  v_id uuid;
begin
  update guardiao.inscricao_alerta
     set status = 'descadastrado',
         descadastrado_em = now(),
         email = null,
         organizacao = null,
         orgao = null,
         area_atuacao = null
   where token_gestao = p_token
     and status <> 'descadastrado'
  returning id into v_id;

  return json_build_object('ok', true,
    'mensagem', 'Cadastro removido. Voce nao recebera mais alertas.');
end;
$fn$;

revoke execute on function guardiao.confirmar_inscricao(uuid) from public;
revoke execute on function guardiao.descadastrar_inscricao(uuid) from public;
grant execute on function guardiao.confirmar_inscricao(uuid) to anon, authenticated, service_role;
grant execute on function guardiao.descadastrar_inscricao(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. Retenção (LGPD)
-- ---------------------------------------------------------------------------

create or replace function guardiao.expurgar_inscricoes()
returns int
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $fn$
declare
  v_n int;
begin
  delete from guardiao.inscricao_alerta
   where status = 'pendente' and expira_em < now();
  get diagnostics v_n = row_count;
  delete from guardiao.desafio_pow where expira_em < now() - interval '1 hour';
  return v_n;
end;
$fn$;

revoke execute on function guardiao.expurgar_inscricoes() from public;
grant execute on function guardiao.expurgar_inscricoes() to service_role;

-- ---------------------------------------------------------------------------
-- 7. RLS e grants
-- ---------------------------------------------------------------------------

alter table guardiao.inscricao_alerta enable row level security;
alter table guardiao.inscricao_alerta force row level security;
alter table guardiao.desafio_pow      enable row level security;
alter table guardiao.desafio_pow      force row level security;

revoke all on guardiao.desafio_pow from anon, authenticated;

drop policy if exists "anon inscreve com consentimento" on guardiao.inscricao_alerta;
create policy "anon inscreve com consentimento"
  on guardiao.inscricao_alerta
  for insert to anon, authenticated
  with check (
    consentimento_lgpd is true
    and consentimento_versao = 'v1-2026-08'
    and perfil in ('cidadao','lideranca','instituicao')
    and status = 'pendente'
    and confirmado_em is null
    and descadastrado_em is null
    and email is not null
    and length(email) between 6 and 254
    and (
      (uf is not null and cardinality(municipios_ibge) = 0)
      or (uf is null and cardinality(municipios_ibge) between 1 and 10)
    )
    and coalesce(length(organizacao), 0) <= 160
    and coalesce(length(orgao), 0) <= 160
    and coalesce(length(area_atuacao), 0) <= 240
  );

revoke all on guardiao.inscricao_alerta from anon, authenticated;

grant insert (
  perfil, email, uf, municipios_ibge, organizacao, orgao, area_atuacao,
  consentimento_lgpd, consentimento_versao, honeypot, desafio_id, desafio_nonce
) on guardiao.inscricao_alerta to anon, authenticated;
