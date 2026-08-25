-- 0020 — Rate-limit devolve 429, nao 500
--
-- Achado da suite A13/A18: o errcode 53400 (configuration_limit_exceeded) e
-- mapeado pelo PostgREST para HTTP 500. Consequencias:
--   (a) o frontend cai no ramo "erro do servidor" e engole a mensagem util,
--       que esta em portugues e e para o usuario final ler;
--   (b) 500 e mentira semantica — nao houve falha do servidor, houve limite
--       atingido, e monitoramento de erro passaria a apitar sem motivo.
-- O PostgREST mapeia qualquer SQLSTATE no formato PTnnn para o HTTP nnn.
-- Trocado para PT429 (Too Many Requests).

create or replace function guardiao.novo_desafio()
returns json
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $fn$
declare
  v_id   uuid;
  v_salt text;
  v_dif  smallint := 5;
  v_ip   text;
  v_n    int;
begin
  v_ip := guardiao.fn_ip_hash();

  insert into guardiao.tentativa_cadastro (ip_hash, tipo) values (v_ip, 'desafio');

  select count(*) into v_n from guardiao.tentativa_cadastro
   where ip_hash = v_ip and tipo = 'desafio' and criado_em > now() - interval '1 hour';
  if v_n > 30 then
    raise exception 'Muitas solicitacoes. Tente novamente mais tarde.'
      using errcode = 'PT429';
  end if;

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

create or replace function guardiao.fn_guarda_inscricao()
returns trigger
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $fn$
declare
  v_ip_hash  text;
  v_n        int;
  v_desafio  guardiao.desafio_pow%rowtype;
  v_hash     text;
  v_validos  int;
  v_dominio  text;
begin
  -- (a) IP confiavel e REGISTRO DA TENTATIVA, antes de qualquer bifurcacao.
  --     B1: e isto que impede a cota de virar oraculo de pertencimento.
  v_ip_hash := guardiao.fn_ip_hash();
  new.ip_hash := v_ip_hash;
  insert into guardiao.tentativa_cadastro (ip_hash, tipo) values (v_ip_hash, 'cadastro');

  -- (b) Rate-limit em tres faixas, contado sobre TENTATIVAS, nao sobre linhas.
  select count(*) into v_n from guardiao.tentativa_cadastro
   where ip_hash = v_ip_hash and tipo = 'cadastro' and criado_em > now() - interval '1 hour';
  if v_n > 3 then
    raise exception 'Muitas tentativas a partir desta conexao. Tente novamente em uma hora.'
      using errcode = 'PT429';
  end if;

  select count(*) into v_n from guardiao.tentativa_cadastro
   where ip_hash = v_ip_hash and tipo = 'cadastro' and criado_em > now() - interval '1 day';
  if v_n > 20 then
    raise exception 'Limite diario de cadastros desta conexao atingido.'
      using errcode = 'PT429';
  end if;

  select count(*) into v_n from guardiao.tentativa_cadastro
   where tipo = 'cadastro' and criado_em > now() - interval '1 hour';
  if v_n > 200 then
    raise exception 'Cadastro temporariamente indisponivel por excesso de solicitacoes.'
      using errcode = 'PT429';
  end if;

  -- (c) Campo-isca. Descarta em silencio; a tentativa JA foi contada.
  if coalesce(new.honeypot, '') <> '' then
    return null;
  end if;
  new.honeypot := null;

  -- (d) Normalizacao e hash do email.
  new.email := nullif(btrim(new.email), '');
  if new.email is null then
    raise exception 'Email obrigatorio.' using errcode = '22023';
  end if;
  new.email_hash := encode(
    digest(lower(new.email) || '|guardiao-inscricao-v1', 'sha256'), 'hex');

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

  -- (h) B2: serializa por email antes de checar duplicidade, para que a
  --     corrida nao produza 409/23505 — resposta que so apareceria para
  --     email inexistente, ou seja, um oraculo.
  perform pg_advisory_xact_lock(hashtextextended(new.email_hash, 42));

  if exists (
    select 1 from guardiao.inscricao_alerta
     where email_hash = new.email_hash and status in ('pendente','confirmado')
  ) then
    return null;
  end if;

  -- (i) Campos de controle sao do servidor, sempre.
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

revoke execute on function guardiao.fn_guarda_inscricao() from public;
