-- 0018 — Correcoes do parecer de seguranca do Bloco A (Agente B, 2026-08-25)
--
-- O parecer aprovou o desenho de leitura: nao ha caminho de anon para ler
-- inscricao_alerta nem desafio_pow (sete vetores testados, todos fechados).
-- Derrubou a anti-enumeracao, que tinha DOIS bypasses funcionais sem precisar
-- ler uma linha sequer. Base ainda zerada — custo de correcao agora e zero.
--
-- B1 ALTA  — cota de rate-limit consumida DIFERENCIALMENTE: email novo gravava
--            linha e consumia cota; email duplicado nao gravava e nao
--            consumia. Isso responde "este email esta inscrito?" em 4
--            requisicoes. Corrigido contando TODA tentativa numa tabela
--            propria, antes de qualquer bifurcacao do gatilho.
-- B2 ALTA  — corrida deliberada de duas requisicoes com o mesmo email NOVO:
--            ambas passavam pelo `exists` e a segunda estourava no indice
--            unico com 409/23505 — resposta que so aparece para email
--            inexistente. Oraculo sem falso positivo, repetivel ate obter o
--            sinal. Corrigido com pg_advisory_xact_lock por email.
-- B3 MEDIA — x-forwarded-for: o codigo pegava o elemento MAIS A ESQUERDA.
--            VERIFICADO EM PRODUCAO em 2026-08-25: forjando
--            `X-Forwarded-For: 10.0.0.7`, o header que chega ao Postgres e
--            `10.0.0.7,191.203.3.159` — a Cloudflare ACRESCENTA o IP real ao
--            final, e o primeiro elemento e escrito pelo atacante, o que dava
--            cota infinita sem botnet. Verificado tambem que
--            `cf-connecting-ip` forjado recebe 403 da propria borda e que
--            `x-real-ip` forjado e descartado. Logo cf-connecting-ip e
--            confiavel e vira a fonte primaria.
-- B4 MEDIA — PoW na dificuldade 4 custa ~6 ms de CPU. Elevada para 5 (~16x).
-- B5 MEDIA — novo_desafio() era primitiva de escrita ilimitada para anon num
--            banco COMPARTILHADO com outra aplicacao. Agora tem cota.
-- B6 MEDIA — descadastro nao eliminava: sobrava email_hash (com pepper
--            literal num repositorio MIT publico, portanto reversivel por
--            forca bruta contra qualquer email candidato), alem de perfil,
--            municipios e ip_hash, que juntos reidentificam. E a retencao
--            alegada nao tinha implementacao por tras: nao existe nenhuma
--            chave estrangeira entrando ou saindo desta tabela.
-- B8 BAIXA — fn_guarda_inscricao() ficara com EXECUTE para PUBLIC.
-- B10 BAIXA— guardiao.comunidade e a UNICA tabela do schema com geometria de
--            PESSOA, mais email e telefone, e tinha GRANT SELECT para anon
--            apoiada so em RLS. Recebe o padrao de 0016 antes da 1a linha.

-- ---------------------------------------------------------------------------
-- 1. Fonte de IP confiavel (B3)
-- ---------------------------------------------------------------------------

create or replace function guardiao.fn_ip_hash()
returns text
language plpgsql
stable
security definer
set search_path = guardiao, extensions, pg_temp
as $fn$
declare
  v_headers json;
  v_xff     text[];
  v_ip      text;
begin
  v_headers := current_setting('request.headers', true)::json;

  -- 1a opcao: header escrito pela borda da Cloudflare. Cliente que tenta
  -- forjar leva 403 antes de chegar aqui (verificado em producao).
  v_ip := nullif(btrim(coalesce(v_headers ->> 'cf-connecting-ip', '')), '');

  -- 2a opcao: ULTIMO elemento do x-forwarded-for. O proxy sempre acrescenta o
  -- IP real ao final; tudo o que vem antes pode ter sido escrito pelo cliente.
  if v_ip is null then
    v_xff := string_to_array(coalesce(v_headers ->> 'x-forwarded-for', ''), ',');
    if v_xff is not null and cardinality(v_xff) > 0 then
      v_ip := nullif(btrim(v_xff[cardinality(v_xff)]), '');
    end if;
  end if;

  return encode(digest(coalesce(v_ip, 'sem-ip') || '|guardiao-ip-v2', 'sha256'), 'hex');
end;
$fn$;

revoke execute on function guardiao.fn_ip_hash() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Contabilidade de tentativas, separada do armazenamento (B1, B5)
-- ---------------------------------------------------------------------------

create table if not exists guardiao.tentativa_cadastro (
  id        bigint generated always as identity primary key,
  ip_hash   text        not null,
  tipo      text        not null check (tipo in ('cadastro','desafio')),
  criado_em timestamptz not null default now()
);

comment on table guardiao.tentativa_cadastro is
  'Conta TODA tentativa de cadastro e de emissao de desafio, antes de qualquer bifurcacao do gatilho. Existe para que a cota de rate-limit nao seja consumida de forma diferente por email novo e por email ja inscrito — o que transformava a propria cota num oraculo de pertencimento (parecer B1).';

create index if not exists idx_tentativa_ip
  on guardiao.tentativa_cadastro (ip_hash, tipo, criado_em desc);

alter table guardiao.tentativa_cadastro enable row level security;
alter table guardiao.tentativa_cadastro force row level security;
revoke all on guardiao.tentativa_cadastro from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Emissao de desafio: dificuldade 5 e cota propria (B4, B5)
-- ---------------------------------------------------------------------------

create or replace function guardiao.novo_desafio()
returns json
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $fn$
declare
  v_id   uuid;
  v_salt text;
  v_dif  smallint := 5;   -- ~1 milhao de hashes: decimos de segundo para uma
                          -- pessoa, 16x mais caro que a dificuldade anterior
  v_ip   text;
  v_n    int;
begin
  v_ip := guardiao.fn_ip_hash();

  insert into guardiao.tentativa_cadastro (ip_hash, tipo) values (v_ip, 'desafio');

  select count(*) into v_n from guardiao.tentativa_cadastro
   where ip_hash = v_ip and tipo = 'desafio' and criado_em > now() - interval '1 hour';
  if v_n > 30 then
    raise exception 'Muitas solicitacoes. Tente novamente mais tarde.'
      using errcode = '53400';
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

-- ---------------------------------------------------------------------------
-- 4. Gatilho de guarda, corrigido (B1, B2, B3)
-- ---------------------------------------------------------------------------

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
  --     B1: e isto que impede a cota de virar oraculo. Toda tentativa conta,
  --     inclusive campo-isca, duplicata e prova de trabalho invalida.
  v_ip_hash := guardiao.fn_ip_hash();
  new.ip_hash := v_ip_hash;
  insert into guardiao.tentativa_cadastro (ip_hash, tipo) values (v_ip_hash, 'cadastro');

  -- (b) Rate-limit em tres faixas, contado sobre TENTATIVAS, nao sobre linhas.
  select count(*) into v_n from guardiao.tentativa_cadastro
   where ip_hash = v_ip_hash and tipo = 'cadastro' and criado_em > now() - interval '1 hour';
  if v_n > 3 then
    raise exception 'Muitas tentativas a partir desta conexao. Tente novamente em uma hora.'
      using errcode = '53400';
  end if;

  select count(*) into v_n from guardiao.tentativa_cadastro
   where ip_hash = v_ip_hash and tipo = 'cadastro' and criado_em > now() - interval '1 day';
  if v_n > 20 then
    raise exception 'Limite diario de cadastros desta conexao atingido.'
      using errcode = '53400';
  end if;

  select count(*) into v_n from guardiao.tentativa_cadastro
   where tipo = 'cadastro' and criado_em > now() - interval '1 hour';
  if v_n > 200 then
    raise exception 'Cadastro temporariamente indisponivel por excesso de solicitacoes.'
      using errcode = '53400';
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

  -- (h) B2: SERIALIZA por email antes de checar duplicidade. Sem este lock,
  --     duas requisicoes simultaneas com o mesmo email NOVO passavam as duas
  --     pelo `exists` e a segunda estourava no indice unico com 409/23505 —
  --     resposta que so aparece para email inexistente, ou seja, um oraculo.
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

-- B8: era a unica funcao que ficara com EXECUTE para PUBLIC.
revoke execute on function guardiao.fn_guarda_inscricao() from public;

-- ---------------------------------------------------------------------------
-- 5. Descadastro que realmente elimina (B6)
-- ---------------------------------------------------------------------------

alter table guardiao.inscricao_alerta drop constraint if exists ck_abrangencia;
alter table guardiao.inscricao_alerta add constraint ck_abrangencia check (
  status = 'descadastrado'
  or (uf is not null and cardinality(municipios_ibge) = 0)
  or (uf is null and cardinality(municipios_ibge) between 1 and 10)
);

create or replace function guardiao.descadastrar_inscricao(p_token uuid)
returns json
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $fn$
begin
  -- LGPD art. 18, VI. O parecer B6 mostrou que apagar so o email nao eliminava.
  update guardiao.inscricao_alerta
     set status           = 'descadastrado',
         descadastrado_em = now(),
         email            = null,
         organizacao      = null,
         orgao            = null,
         area_atuacao     = null,
         email_hash       = 'removido:' || id::text,
         ip_hash          = null,
         uf               = null,
         municipios_ibge  = '{}',
         desafio_id       = null,
         verificacao      = 'nao_aplicavel'
   where token_gestao = p_token
     and status <> 'descadastrado';

  return json_build_object('ok', true,
    'mensagem', 'Cadastro removido. Voce nao recebera mais alertas.');
end;
$fn$;

revoke execute on function guardiao.descadastrar_inscricao(uuid) from public;
grant execute on function guardiao.descadastrar_inscricao(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. Retencao (B1, B6)
-- ---------------------------------------------------------------------------

drop function if exists guardiao.expurgar_inscricoes();

create function guardiao.expurgar_inscricoes()
returns json
language plpgsql
security definer
set search_path = guardiao, extensions, pg_temp
as $fn$
declare
  v_pendentes int; v_descad int; v_tent int; v_des int;
begin
  delete from guardiao.inscricao_alerta
   where status = 'pendente' and expira_em < now();
  get diagnostics v_pendentes = row_count;

  -- O registro de auditoria do descadastro nao e eterno.
  delete from guardiao.inscricao_alerta
   where status = 'descadastrado' and descadastrado_em < now() - interval '90 days';
  get diagnostics v_descad = row_count;

  delete from guardiao.tentativa_cadastro where criado_em < now() - interval '2 days';
  get diagnostics v_tent = row_count;

  delete from guardiao.desafio_pow where expira_em < now() - interval '1 hour';
  get diagnostics v_des = row_count;

  return json_build_object('pendentes_expirados', v_pendentes,
    'descadastros_expurgados', v_descad, 'tentativas_expurgadas', v_tent,
    'desafios_expurgados', v_des);
end;
$fn$;

revoke execute on function guardiao.expurgar_inscricoes() from public;
grant execute on function guardiao.expurgar_inscricoes() to service_role;

-- ---------------------------------------------------------------------------
-- 7. guardiao.comunidade e guardiao.notificacao recebem o padrao de 0016 (B10)
-- ---------------------------------------------------------------------------

alter table guardiao.comunidade  force row level security;
alter table guardiao.notificacao force row level security;
revoke all on guardiao.comunidade  from anon, authenticated;
revoke all on guardiao.notificacao from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8. Faxina da sonda de headers usada para provar o B3
-- ---------------------------------------------------------------------------

drop function if exists guardiao.__probe_headers();
